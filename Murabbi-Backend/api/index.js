// Serverless entry point for Vercel. Every request is handled by the same
// Express app as `node server.js`, with one shared database connection per
// warm instance. Socket.IO and the scheduled reminder jobs need a long-running
// server, so they are not available in this mode.
const { app } = require("../server");
const connectDB = require("../config/db");

let connecting = null;

module.exports = async (req, res) => {
  if (!connecting) {
    connecting = connectDB().catch((error) => {
      connecting = null;
      throw error;
    });
  }
  try {
    await connecting;
  } catch {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ success: false, message: "Database is not connected" }));
    return;
  }
  return app(req, res);
};
