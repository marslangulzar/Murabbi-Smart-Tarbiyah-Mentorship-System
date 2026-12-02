require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const http = require("http");
const { Server } = require("socket.io");

const logger = require("./utils/logger");
const { checkEnv } = require("./config/env");
const connectDB = require("./config/db");
const { setIO } = require("./services/realtime");
const { userFromToken } = require("./services/tokens");
const {
  allowedOrigins,
  corsOptions,
  rejectOperatorInjection,
  requestLogger,
  apiLimiter,
} = require("./middleware/security");
const { notFound, errorHandler } = require("./middleware/errorHandler");

// ========================================
// CONFIGURATION CHECK
// ========================================

const { errors: configErrors, warnings: configWarnings } = checkEnv();
configWarnings.forEach((warning) => logger.warn(`config: ${warning}`));
if (configErrors.length) {
  configErrors.forEach((error) => logger.error(`config: ${error}`));
  logger.error("Fix the configuration above and start the server again.");
  process.exit(1);
}

const aiRoutes = require("./routes/airoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const mentorRoutes = require("./routes/mentorRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const goalRoutes = require("./routes/goalRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const startGoalReminderJob = require("./jobs/goalReminderJob");
const { startInactivityJob } = require("./jobs/inactivityJob");
const { startSessionReminderJob } = require("./jobs/sessionReminderJob");

const isProduction = process.env.NODE_ENV === "production";
const app = express();
const server = http.createServer(app);

// Behind a reverse proxy (nginx, a load balancer, a PaaS) set TRUST_PROXY to
// the number of proxies so rate limits see the real client IP.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set("trust proxy", Number.isFinite(hops) ? hops : process.env.TRUST_PROXY);
}
app.disable("x-powered-by");

// ========================================
// SOCKET.IO (real-time notifications)
// ========================================

const io = new Server(server, {
  cors: {
    origin: allowedOrigins(),
    methods: ["GET", "POST"],
  },
});

// Authenticate socket connections with the same rules as the REST API.
io.use(async (socket, next) => {
  try {
    const token =
      socket.handshake.auth?.token ||
      String(socket.handshake.headers?.authorization || "").replace(/^Bearer\s+/i, "");
    const user = await userFromToken(token);
    socket.data.user = { id: user._id.toString(), role: user.role };
    next();
  } catch (error) {
    next(new Error(error.message || "Invalid or expired authentication token."));
  }
});

io.on("connection", (socket) => {
  const userId = socket.data.user.id;
  socket.join(`user:${userId}`);
  logger.debug("socket connected", { userId, role: socket.data.user.role });
  socket.on("disconnect", (reason) => logger.debug("socket disconnected", { userId, reason }));
});

setIO(io);

// ========================================
// MIDDLEWARE
// ========================================

app.use(requestLogger);
app.use(
  helmet({
    // The API only returns JSON, so a strict policy is safe here.
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: "same-site" },
    hsts: isProduction ? { maxAge: 15552000, includeSubDomains: true } : false,
  })
);
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));
app.use(rejectOperatorInjection);
app.use("/api", apiLimiter);

// ========================================
// HEALTH CHECK
// ========================================

app.get("/api/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    success: connected,
    service: "Muraabi AI Smart Tarbiyah Mentor System",
    database: connected ? "connected" : "disconnected",
    socketIO: io.engine ? "enabled" : "disabled",
    message: connected ? "Backend is running successfully" : "Database is not connected",
  });
});

// ========================================
// API ROUTES
// ========================================

app.use("/api/auth", authRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/mentor", mentorRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/goals", goalRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/community", require("./routes/communityRoutes"));
app.use("/api/events", require("./routes/eventRoutes"));
app.use("/api/volunteers", require("./routes/volunteerRoutes"));
app.use("/api/participation", require("./routes/participationRoutes"));
app.use("/api/recordings", require("./routes/recordingRoutes"));
app.use("/api/counseling", require("./routes/counselingRoutes"));
app.use("/api/risk-alerts", require("./routes/riskRoutes"));
app.use("/api/settings", require("./routes/settingsRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));

app.use(notFound);
app.use(errorHandler);

// ========================================
// START AND STOP
// ========================================

const startServer = async () => {
  try {
    await connectDB();

    startGoalReminderJob();
    startInactivityJob();
    startSessionReminderJob();

    const PORT = Number(process.env.PORT || 5000);

    server.listen(PORT, () => {
      if (isProduction) {
        logger.info("server started", { port: PORT, origins: allowedOrigins() });
        return;
      }
      console.log("================================");
      console.log("MURAABI BACKEND STARTED");
      console.log(`Server: http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log(`Allowed origins: ${allowedOrigins().join(", ")}`);
      console.log("================================");
    });
  } catch (error) {
    logger.error("Backend startup failed", { error });
    process.exit(1);
  }
};

// Finish in-flight requests and close the database on shutdown signals.
let shuttingDown = false;
const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("shutting down", { signal });
  io.close();
  server.close(async () => {
    await mongoose.connection.close().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};

process.on("unhandledRejection", (reason) => logger.error("unhandled promise rejection", { error: reason }));

// `node server.js` starts the full server. Serverless hosts (see api/index.js)
// import the app instead and handle one request at a time.
if (require.main === module) {
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  startServer();
}

module.exports = { app };
