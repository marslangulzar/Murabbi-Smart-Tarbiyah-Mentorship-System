// Fills the database with a realistic demo set for a Pakistani university:
// staff, mentors and students with local names, goals, mentor sessions,
// counselling requests, community programs, events, volunteer records,
// notifications and wellbeing alerts. The portals then look lived-in.
//
//   npm run db:seed              create the demo data
//   npm run db:seed -- --dry-run build and validate every record, write nothing
//
// Safe to run more than once: accounts that already exist are kept, and the
// rest of the demo data is only created when it is not there yet.
//
// Every demo account uses the password from SEED_PASSWORD (default
// Murabbi@123) and an email ending in .demo@murabbi.com, so
// `npm run db:remove-demo` can delete all of it again. The names are common
// Pakistani names and do not belong to real people; phone numbers use the
// unassigned 0300-00xxxxx range.

const mongoose = require("mongoose");
require("dotenv").config();

const User = require("../models/User");
const Goal = require("../models/Goal");
const MentorSession = require("../models/MentorSession");
const CounselingRequest = require("../models/CounselingRequest");
const CommunityProgram = require("../models/CommunityProgram");
const Event = require("../models/Event");
const VolunteerRegistration = require("../models/VolunteerRegistration");
const Participation = require("../models/Participation");
const Notification = require("../models/Notification");
const NotificationPreference = require("../models/NotificationPreference");
const RiskSignal = require("../models/RiskSignal");

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/murabbi";
const PASSWORD = process.env.SEED_PASSWORD || "Murabbi@123";
const DRY_RUN = process.argv.includes("--dry-run");

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

// Small deterministic random generator so every run builds the same data.
let state = 20261202;
const rand = () => {
  state = (state * 1103515245 + 12345) % 2147483648;
  return state / 2147483648;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => min + Math.floor(rand() * (max - min + 1));

const dayAt = (offsetDays, hour, minute = 0) => {
  const date = new Date(NOW + offsetDays * DAY);
  date.setHours(hour, minute, 0, 0);
  return date;
};
const isoDay = (date) => date.toISOString().slice(0, 10);
const phone = (n) => `+92300${String(n).padStart(7, "0")}`;

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

const STAFF = [
  {
    key: "admin", fullName: "Imran Qureshi", email: "admin.demo@murabbi.com", role: "admin",
    department: "Administration", phone: phone(101),
    bio: "Director Student Affairs. Oversees mentorship, counselling and community programs across campus.",
  },
  {
    key: "coord1", fullName: "Saima Rehman", email: "coordinator.demo@murabbi.com", role: "coordinator",
    department: "Student Affairs", phone: phone(102),
    bio: "Mentorship coordinator. Matches students with mentors and follows up on wellbeing alerts.",
  },
  {
    key: "coord2", fullName: "Kashif Mehmood", email: "kashif.mehmood.demo@murabbi.com", role: "coordinator",
    department: "Community Service Office", phone: phone(103),
    bio: "Runs volunteering drives, blood donation camps and the Ramadan ration program.",
  },
];

const MENTORS = [
  {
    key: "m1", fullName: "Dr. Ayesha Siddiqui", email: "mentor.demo@murabbi.com", department: "Computer Science",
    bio: "Assistant Professor, PhD from NUST. Mentors students on study habits, research and balancing deen and dunya.",
    categories: ["career", "islamic", "emotional"], officeHours: "Mon and Wed, 2:00 to 4:00 PM",
    capacity: 8,
  },
  {
    key: "m2", fullName: "Engr. Bilal Ahmed Khan", email: "mentor2.demo@murabbi.com", department: "Software Engineering",
    bio: "Senior engineer at a Lahore software house and visiting faculty. Guides final year projects, internships and freelancing.",
    categories: ["career", "wellbeing"], officeHours: "Tue and Thu, 11:00 AM to 1:00 PM",
    capacity: 6,
  },
  {
    key: "m3", fullName: "Mufti Abdul Rehman Usmani", email: "abdulrehman.usmani.demo@murabbi.com", department: "Islamic Studies",
    bio: "Teaches Islamic Studies and Seerah. Leads the weekly Quran study circle and supports students with tarbiyah goals.",
    categories: ["islamic", "emotional"], officeHours: "Daily after Zuhr, 1:30 to 2:30 PM",
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], start: "13:30", end: "15:30", capacity: 10,
  },
  {
    key: "m4", fullName: "Dr. Sadia Batool", email: "sadia.batool.demo@murabbi.com", department: "Psychology",
    bio: "Clinical psychologist and counsellor. Helps with exam stress, homesickness and family pressure.",
    categories: ["emotional", "wellbeing"], officeHours: "Mon, Wed and Fri, 10:00 AM to 12:00 PM",
    days: ["Monday", "Wednesday", "Friday"], start: "10:00", end: "13:00", capacity: 8,
  },
  {
    key: "m5", fullName: "Dr. Usman Ghani", email: "usman.ghani.demo@murabbi.com", department: "Electrical Engineering",
    bio: "Associate Professor. Mentors students on lab work, competitive exams and higher studies abroad.",
    categories: ["career"], officeHours: "Tue and Fri, 3:00 to 5:00 PM",
    days: ["Tuesday", "Friday"], start: "15:00", end: "17:00", capacity: 6,
  },
  {
    key: "m6", fullName: "Ms. Mehwish Tariq", email: "mehwish.tariq.demo@murabbi.com", department: "Business Administration",
    bio: "Lecturer in Marketing with ten years in FMCG brands in Karachi. Coaches students on CVs, interviews and confidence.",
    categories: ["career", "wellbeing"], officeHours: "Wed and Thu, 12:00 to 2:00 PM",
    days: ["Wednesday", "Thursday"], start: "12:00", end: "14:00", capacity: 8,
  },
];

// [key, name, email prefix, department, semester, roll no, mentor, city, gpa]
const STUDENT_ROWS = [
  ["s1", "Fatima Zahra", "student", "Computer Science", "5th Semester", "BSCS-F22-014", "m1", "Lahore", "3.62"],
  ["s2", "Muhammad Hamza Raza", "student2", "Computer Science", "3rd Semester", "BSCS-F23-031", "m1", "Gujranwala", "2.71"],
  ["s3", "Zainab Noor", "student3", "Software Engineering", "7th Semester", "BSSE-F21-008", "m2", "Islamabad", "3.45"],
  ["s4", "Ali Hassan Shah", "ali.hassan.shah", "Computer Science", "7th Semester", "BSCS-F21-052", "m1", "Peshawar", "3.10"],
  ["s5", "Ayesha Malik", "ayesha.malik", "Software Engineering", "5th Semester", "BSSE-F22-019", "m2", "Rawalpindi", "3.78"],
  ["s6", "Abdullah Farooq", "abdullah.farooq", "Software Engineering", "3rd Semester", "BSSE-F23-044", "m2", "Faisalabad", "2.95"],
  ["s7", "Maryam Javed", "maryam.javed", "Psychology", "5th Semester", "BSPSY-F22-007", "m4", "Karachi", "3.55"],
  ["s8", "Usman Tariq", "usman.tariq", "Electrical Engineering", "7th Semester", "BSEE-F21-026", "m5", "Multan", "3.02"],
  ["s9", "Hira Aslam", "hira.aslam", "Business Administration", "3rd Semester", "BBA-F23-061", "m6", "Sialkot", "3.30"],
  ["s10", "Ahmed Raza Chaudhry", "ahmed.chaudhry", "Electrical Engineering", "5th Semester", "BSEE-F22-013", "m5", "Sargodha", "2.48"],
  ["s11", "Sana Iqbal", "sana.iqbal", "Computer Science", "1st Semester", "BSCS-F24-002", "m3", "Bahawalpur", "3.20"],
  ["s12", "Hassan Mahmood", "hassan.mahmood", "Business Administration", "7th Semester", "BBA-F21-038", "m6", "Lahore", "3.05"],
  ["s13", "Areeba Khan", "areeba.khan", "Psychology", "3rd Semester", "BSPSY-F23-015", "m4", "Abbottabad", "3.66"],
  ["s14", "Bilal Yousaf", "bilal.yousaf", "Computer Science", "5th Semester", "BSCS-F22-047", "m3", "Quetta", "2.88"],
  ["s15", "Mahnoor Fatima", "mahnoor.fatima", "Software Engineering", "1st Semester", "BSSE-F24-010", "m2", "Hyderabad", "3.40"],
  ["s16", "Talha Siddiqui", "talha.siddiqui", "Electrical Engineering", "3rd Semester", "BSEE-F23-021", "m5", "Karachi", "3.12"],
  ["s17", "Iqra Shahid", "iqra.shahid", "Business Administration", "5th Semester", "BBA-F22-029", "m6", "Gujrat", "3.48"],
  ["s18", "Saad Akhtar", "saad.akhtar", "Computer Science", "7th Semester", "BSCS-F21-063", "m1", "Mardan", "3.25"],
  ["s19", "Rabia Anwar", "rabia.anwar", "Psychology", "7th Semester", "BSPSY-F21-004", "m4", "Islamabad", "3.71"],
  ["s20", "Zeeshan Haider", "zeeshan.haider", "Software Engineering", "5th Semester", "BSSE-F22-036", "m3", "Jhelum", "2.79"],
  ["s21", "Kinza Butt", "kinza.butt", "Computer Science", "3rd Semester", "BSCS-F23-018", "m1", "Lahore", "3.58"],
  ["s22", "Faizan Ali", "faizan.ali", "Electrical Engineering", "1st Semester", "BSEE-F24-033", "m5", "Okara", "3.00"],
  ["s23", "Laiba Nadeem", "laiba.nadeem", "Business Administration", "1st Semester", "BBA-F24-012", "m6", "Rahim Yar Khan", "3.35"],
  ["s24", "Umar Farooq Awan", "umar.awan", "Computer Science", "5th Semester", "BSCS-F22-055", null, "Chakwal", "2.92"],
];

const STUDENT_BIOS = [
  (city) => `From ${city}. Enjoys cricket on weekends and wants to build software for local businesses.`,
  (city) => `Hostelite from ${city}. Trying to stay consistent with Fajr and studies.`,
  (city) => `Day scholar from ${city}. Interested in freelancing and helping with the family business.`,
  (city) => `From ${city}. Member of the debating society and the Quran study circle.`,
  (city) => `From ${city}. Volunteers with the blood donation society and loves reading Urdu poetry.`,
  (city) => `From ${city}. First in the family to attend university, aiming for a scholarship abroad.`,
];

const STUDENTS = STUDENT_ROWS.map(([key, fullName, prefix, department, semester, rollNo, mentor, city, gpa], i) => ({
  key, fullName, email: `${prefix}.demo@murabbi.com`, role: "mentee", department, semester, rollNo, mentor, gpa,
  phone: phone(201 + i),
  bio: STUDENT_BIOS[i % STUDENT_BIOS.length](city),
  // A few students have not signed in for weeks so the inactivity alerts make sense.
  lastLoginDaysAgo: ["s10", "s14", "s20"].includes(key) ? between(24, 35) : between(0, 6),
}));

// ---------------------------------------------------------------------------
// Content templates
// ---------------------------------------------------------------------------

const GOAL_TEMPLATES = [
  { title: "Pray all five prayers on time", type: "Tarbiyah", priority: "High",
    tasks: ["Set prayer reminders on phone", "Pray Fajr with jamaat in the hostel masjid", "Track prayers for one full week"] },
  { title: "Memorise Surah Al-Mulk", type: "Tarbiyah", priority: "Medium",
    tasks: ["Learn verses 1 to 10", "Learn verses 11 to 20", "Learn verses 21 to 30", "Recite to Mufti sahab"] },
  { title: "Read the Seerah (Ar-Raheeq Al-Makhtum)", type: "Tarbiyah", priority: "Low",
    tasks: ["Read 10 pages daily", "Discuss one chapter in the study circle"] },
  { title: "Raise CGPA above 3.3 this semester", type: "Academic", priority: "High",
    tasks: ["Make a weekly timetable", "Attend every lab", "Solve past papers before mids"] },
  { title: "Submit FYP proposal", type: "Academic", priority: "High",
    tasks: ["Finalise group and supervisor", "Write problem statement", "Prepare proposal slides"] },
  { title: "Finish Data Structures assignment 3", type: "Academic", priority: "Medium",
    tasks: ["Implement AVL tree", "Write test cases"] },
  { title: "Get a summer internship in Lahore or Islamabad", type: "Career", priority: "High",
    tasks: ["Update CV with projects", "Create LinkedIn profile", "Apply to 10 software houses", "Mock interview with mentor"] },
  { title: "Earn first freelancing income", type: "Career", priority: "Medium",
    tasks: ["Set up a profile", "Build two portfolio samples", "Send five proposals"] },
  { title: "Prepare for GRE / HEC scholarship", type: "Career", priority: "Medium",
    tasks: ["Take a diagnostic test", "Learn 20 words daily", "Shortlist universities"] },
  { title: "Reduce screen time to 2 hours a day", type: "Personal", priority: "Low",
    tasks: ["Turn on app limits", "No phone after Isha"] },
  { title: "Morning walk four days a week", type: "Personal", priority: "Low",
    tasks: ["Walk after Fajr", "Track steps"] },
  { title: "Call home every Sunday", type: "Personal", priority: "Low",
    tasks: ["Set a Sunday reminder"] },
];

const SESSION_TOPICS = [
  ["Semester planning", "Plan courses, credit hours and a study routine for the semester."],
  ["Exam stress before mids", "Feeling overwhelmed with quizzes and assignments piling up."],
  ["Internship preparation", "Review CV and practise common technical interview questions."],
  ["FYP idea discussion", "Shortlist final year project ideas that solve a local problem."],
  ["Consistency in salah", "Struggling with Fajr because of late-night studying."],
  ["Career after graduation", "Choosing between a job, MS abroad and CSS preparation."],
  ["Homesickness in the hostel", "First semester away from family, finding it hard to settle."],
  ["Freelancing guidance", "How to start freelancing without affecting studies."],
  ["Time management", "Balancing a part-time job, studies and family responsibilities."],
  ["Family expectations", "Parents want medicine or engineering, student prefers design."],
];

const MENTOR_NOTES = [
  "Good progress. Agreed on time blocking: two focused study blocks after Asr and Isha.",
  "Student is motivated. Shared past papers and asked them to attempt one per week.",
  "Discussed CV. Add the e-commerce project and the hackathon result. Follow up in two weeks.",
  "Talked about sleep schedule and Fajr. Suggested sleeping by 11:30 PM and keeping the phone away.",
  "Some stress due to family finances. Referred to the financial aid office for fee instalments.",
  "Recommended joining the Quran study circle on Thursdays for company and routine.",
];

const STUDENT_FEEDBACK = [
  "Very helpful session, JazakAllah.",
  "Clear advice. I now have a proper plan for the semester.",
  "Felt much lighter after talking. Thank you for listening.",
  "Practical tips on interviews, will apply them this week.",
  "Good session but it ended a bit quickly.",
];

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

function buildGoals(students) {
  const goals = [];
  for (const student of students) {
    const count = between(2, 4);
    const used = new Set();
    for (let i = 0; i < count; i += 1) {
      let template = pick(GOAL_TEMPLATES);
      while (used.has(template.title)) template = pick(GOAL_TEMPLATES);
      used.add(template.title);

      const roll = rand();
      const status = roll < 0.25 ? "done" : roll < 0.35 ? "missed" : "pending";
      const startOffset = -between(10, 45);
      const dueOffset = status === "pending" ? between(3, 40) : -between(1, 9);
      const tasks = template.tasks.map((title, t) => {
        const completed = status === "done" || (status === "pending" && t < Math.floor(template.tasks.length / 2));
        return { title, completed, completedAt: completed ? new Date(NOW - between(1, 10) * DAY) : null };
      });

      const reviewed = status === "done" && rand() < 0.7;
      goals.push({
        owner: student._id,
        title: template.title,
        type: template.type,
        priority: template.priority,
        startDate: new Date(NOW + startOffset * DAY),
        due: isoDay(new Date(NOW + dueOffset * DAY)),
        tasks,
        status,
        completedAt: status === "done" ? new Date(NOW - between(1, 9) * DAY) : null,
        approvalStatus: reviewed ? "approved" : "pending",
        mentorReview: reviewed ? "MashaAllah, well done. Keep it up and set the next step." : "",
        reviewedAt: reviewed ? new Date(NOW - between(0, 5) * DAY) : null,
        reminderAt: status === "pending" && rand() < 0.5 ? dayAt(between(1, 5), 20) : null,
        reminderFrequency: pick(["once", "daily", "weekly"]),
      });
    }
  }
  return goals;
}

function buildSessions(students, mentorsByKey) {
  const sessions = [];
  for (const student of students) {
    const mentor = student.assignedMentor && mentorsByKey.get(String(student.assignedMentor));
    if (!mentor) continue;

    const plan = [
      { offset: -between(15, 30), status: "completed" },
      { offset: -between(3, 12), status: rand() < 0.15 ? "cancelled" : "completed" },
      { offset: between(1, 10), status: rand() < 0.6 ? "confirmed" : "pending" },
    ];
    if (rand() < 0.4) plan.pop();

    for (const { offset, status } of plan) {
      const [topic, description] = pick(SESSION_TOPICS);
      const hour = Number(mentor.availability.startTime.slice(0, 2));
      const duration = pick([30, 30, 45, 60]);
      const startAt = dayAt(offset, hour, pick([0, 30]));
      const endAt = new Date(startAt.getTime() + duration * 60000);
      const online = rand() < 0.5;
      const session = {
        mentee: student._id,
        mentor: mentor._id,
        topic,
        description,
        startAt,
        endAt,
        durationMinutes: duration,
        mode: online ? "online" : "in-person",
        meetingLink: online ? "https://meet.google.com/demo-murabbi" : "",
        status,
      };
      if (status === "completed") {
        Object.assign(session, {
          completedAt: endAt,
          mentorNotes: pick(MENTOR_NOTES),
          mentorFeedback: "Attentive and honest about challenges. Needs to follow the plan consistently.",
          mentorRating: between(3, 5),
          mentorFeedbackAt: endAt,
          feedback: pick(STUDENT_FEEDBACK),
          rating: between(4, 5),
        });
      }
      if (status === "cancelled") {
        session.cancellationReason = pick([
          "Clash with a make-up quiz.",
          "Load shedding at home, could not join online.",
          "Mentor had a departmental meeting.",
        ]);
      }
      sessions.push(session);
    }
  }
  return sessions;
}

function buildCounseling(byKey) {
  const rows = [
    ["s2", "m1", "Feeling stressed about failing Calculus again", "Online", "Soon", "Accepted", "Let us talk on Wednesday at 3 PM. You are not alone in this."],
    ["s6", "m4", "Pressure from family about grades", "In person", "Normal", "Scheduled", "Booked for Monday 10:30 AM in the counselling room, Block B."],
    ["s11", "m3", "Homesick and finding it hard to settle in the hostel", "In person", "Normal", "Completed", "Met twice. Introduced to the Thursday study circle and a senior buddy."],
    ["s10", "m5", "Thinking of dropping the semester", "Phone", "Urgent", "Pending", ""],
    ["s14", null, "Sleep problems during exams", "Online", "Normal", "Pending", ""],
    ["s20", "m4", "Anxiety before presentations", "In person", "Soon", "Accepted", "Let us practise together. Bring your next slides on Friday."],
    ["s17", "m6", "Confused about career direction after BBA", "Online", "Normal", "Completed", "Shared a plan for internships in banking and FMCG. Follow up after mids."],
    ["s23", "m6", "Struggling with English presentations", "In person", "Normal", "Declined", "Please join the communication skills workshop first; I will check in after it."],
  ];
  return rows.map(([student, mentor, topic, preference, urgency, status, response]) => ({
    student: byKey[student]._id,
    mentor: mentor ? byKey[mentor]._id : null,
    topic,
    preference,
    urgency,
    status,
    scheduledFor: status === "Scheduled" ? isoDay(dayAt(4, 10)) + " 10:30" : "",
    response,
    respondedBy: response && mentor ? byKey[mentor]._id : null,
    respondedAt: response ? new Date(NOW - between(1, 6) * DAY) : null,
  }));
}

const PROGRAMS = [
  { title: "Monsoon Tree Plantation Drive", category: "Environment", offset: -40, days: 1, start: "08:00", end: "12:00",
    venue: "Campus green belt and nearby government school", location: "Lahore", capacity: 60, status: "completed",
    description: "Students planted 500 neem, sukhchain and jaman saplings with the horticulture team and a local school." },
  { title: "Blood Donation Camp", category: "Health", offset: -12, days: 1, start: "09:00", end: "15:00",
    venue: "Main auditorium foyer", location: "Lahore", capacity: 120, status: "completed",
    description: "Voluntary blood donation for thalassaemia children, organised with a hospital blood bank team." },
  { title: "Weekly Quran Study Circle", category: "Tarbiyah", offset: 2, days: 1, start: "13:30", end: "14:30",
    venue: "University masjid, upper hall", location: "Lahore", capacity: 50, status: "upcoming",
    description: "Tafseer of Surah Al-Kahf with reflection for student life. Separate sessions for brothers and sisters." },
  { title: "Career Readiness Bootcamp", category: "Career", offset: 9, days: 2, start: "10:00", end: "16:00",
    venue: "Seminar Hall, Block C", location: "Lahore", capacity: 80, status: "upcoming",
    description: "CV clinic, LinkedIn photos, mock interviews with alumni from software houses, banks and FMCG companies." },
  { title: "Ramadan Ration Drive", category: "Volunteering", offset: 75, days: 5, start: "16:00", end: "19:00",
    venue: "Student Affairs store room", location: "Lahore", capacity: 40, status: "upcoming",
    description: "Packing and delivering ration bags (atta, rice, daal, ghee, sugar) to 300 deserving families nearby." },
  { title: "Winter Clothes Collection", category: "Volunteering", offset: -3, days: 7, start: "09:00", end: "17:00",
    venue: "Cafeteria entrance stall", location: "Lahore", capacity: 30, status: "ongoing",
    description: "Collecting jackets, shawls and blankets for families in northern areas before peak winter." },
];

function buildPrograms(createdBy) {
  return PROGRAMS.map((p) => {
    const startDate = dayAt(p.offset, Number(p.start.slice(0, 2)));
    const endDate = dayAt(p.offset + p.days - 1, Number(p.end.slice(0, 2)));
    return {
      title: p.title, description: p.description, category: p.category, location: p.location, venue: p.venue,
      date: isoDay(startDate), startTime: p.start, endTime: p.end, startDate, endDate,
      capacity: p.capacity, status: p.status, createdBy,
    };
  });
}

function buildEvents(programs, createdBy) {
  const statusFor = { completed: "completed", upcoming: "published", ongoing: "ongoing" };
  return programs.map((program) => ({
    title: program.title,
    description: program.description,
    category: program.category,
    communityProgram: program._id,
    location: program.venue,
    startDate: program.startDate,
    endDate: program.endDate,
    registrationDeadline: new Date(program.startDate.getTime() - DAY),
    capacity: program.capacity,
    status: statusFor[program.status] || "published",
    createdBy,
  }));
}

function buildVolunteering(events, students, recorder) {
  const registrations = [];
  const participations = [];
  let certificateNo = 1;

  for (const event of events) {
    const volunteers = students.filter(() => rand() < 0.4);
    for (const student of volunteers) {
      const registrationStatus = event.status === "published" && rand() < 0.3 ? "pending" : "approved";
      const registration = {
        _id: new mongoose.Types.ObjectId(),
        event: event._id,
        student: student._id,
        registrationStatus,
        registeredAt: new Date(event.startDate.getTime() - between(2, 10) * DAY),
        approvedAt: registrationStatus === "approved" ? new Date(event.startDate.getTime() - DAY) : null,
        notes: pick(["", "Can bring a car for deliveries.", "Available after 2 PM only.", "First time volunteering."]),
      };
      registrations.push(registration);

      if (event.status !== "completed" || registrationStatus !== "approved") continue;

      const present = rand() < 0.85;
      const hours = present ? between(3, 6) : 0;
      const approved = present;
      const certified = approved && rand() < 0.7;
      participations.push({
        student: student._id,
        event: event._id,
        volunteerRegistration: registration._id,
        attendanceStatus: present ? "present" : pick(["absent", "excused"]),
        attendanceMarkedAt: event.endDate,
        volunteerHours: hours,
        hoursApproved: approved,
        leadershipRole: present && rand() < 0.15 ? pick(["Team lead", "Registration desk in-charge", "Logistics lead"]) : null,
        achievement: present && rand() < 0.1 ? "Recognised for outstanding coordination" : null,
        certificate: certified
          ? { issued: true, certificateId: `MRB-${new Date(event.startDate).getFullYear()}-${String(certificateNo++).padStart(4, "0")}`, issuedAt: new Date(event.endDate.getTime() + 2 * DAY) }
          : { issued: false },
        remarks: present ? "Punctual and cooperative." : "",
        recordedBy: recorder,
      });
    }
  }
  return { registrations, participations };
}

function buildNotifications(people, byKey) {
  const notes = [];
  const add = (user, title, message, type, daysAgo, link = "") => {
    notes.push({
      recipient: user._id, recipientEmail: user.email, recipientRole: user.role,
      title, message, type, link, channels: ["inapp"],
      isRead: daysAgo > 3, readAt: daysAgo > 3 ? new Date(NOW - (daysAgo - 1) * DAY) : null,
      createdAt: new Date(NOW - daysAgo * DAY),
    });
  };

  for (const student of people.students) {
    add(student, "Welcome to Murabbi", "Your mentor has been assigned. Book your first session from the Sessions page.", "info", between(20, 40));
    add(student, "Session reminder", "You have a mentor session coming up this week. Please be on time.", "session", between(0, 3));
    if (rand() < 0.5) add(student, "Goal approved", "Your mentor reviewed and approved one of your goals. MashaAllah!", "goal", between(1, 8));
    if (rand() < 0.4) add(student, "New community program", "Career Readiness Bootcamp registrations are open. Seats are limited.", "program", between(1, 5));
  }
  for (const mentor of people.mentors) {
    add(mentor, "New session request", "A mentee has requested a session. Please confirm or suggest another time.", "session", between(0, 2));
    add(mentor, "Weekly summary", "3 sessions completed, 2 goals waiting for your review this week.", "info", between(3, 7));
  }
  add(byKey.coord1, "Wellbeing alert", "A student shows signs of distress in recent check-ins. Please review the alerts page.", "risk", 1);
  add(byKey.admin, "Monthly report ready", "November mentorship and volunteering report is ready to download.", "info", 2);
  return notes;
}

function buildRiskSignals(byKey) {
  return [
    { student: byKey.s2._id, level: "stress", source: "chat", reason: "Exam stress",
      details: "Mentioned repeated anxiety about failing Calculus and not sleeping before quizzes.",
      acknowledged: true, acknowledgedBy: byKey.m1._id, acknowledgedAt: new Date(NOW - 2 * DAY),
      followUpNote: "Session booked. Shared study plan and referred to peer tutoring." },
    { student: byKey.s10._id, level: "inactivity", source: "login", reason: "No sign-in for over three weeks",
      details: "Has not signed in for 27 days and missed two booked sessions." },
    { student: byKey.s14._id, level: "inactivity", source: "attendance", reason: "Low attendance",
      details: "Attendance below 70% in three courses this month." },
    { student: byKey.s6._id, level: "distress", source: "concern", reason: "Mentor concern",
      details: "Mentor noticed withdrawal and family pressure during the last session.",
      escalated: true, escalatedBy: byKey.m2._id, escalatedAt: new Date(NOW - DAY),
      followUpNote: "Escalated to the counselling team. Appointment scheduled with Dr. Sadia." },
    { student: byKey.s20._id, level: "stress", source: "chat", reason: "Presentation anxiety",
      details: "Expressed fear of public speaking ahead of the FYP mid evaluation." },
  ];
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function validateAll(Model, docs, label) {
  for (const doc of docs) {
    await new Model(doc).validate();
  }
  console.log(`  valid    ${docs.length} ${label}`);
}

async function upsertAccount(account, mentorId) {
  const { key, mentor, lastLoginDaysAgo, days, start, end, ...fields } = account;
  const data = {
    ...fields,
    password: PASSWORD,
    isActive: true,
    isEmailVerified: true,
    assignedMentor: mentorId || null,
    lastLoginAt: new Date(NOW - (lastLoginDaysAgo ?? between(0, 3)) * DAY),
  };
  if (days) data.availability = { days, startTime: start, endTime: end };

  if (DRY_RUN) {
    const user = new User(data);
    await user.validate();
    return user;
  }

  const existing = await User.findOne({ email: account.email });
  if (existing) {
    console.log(`  exists   ${account.email}`);
    return existing;
  }
  const user = await User.create(data);
  console.log(`  created  ${account.email} (${account.role})`);
  return user;
}

async function seedDatabase() {
  // Demo accounts share a known password, so they never belong on a real server.
  if (!DRY_RUN && process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
    console.error("Refusing to seed demo accounts with NODE_ENV=production. Set ALLOW_DEMO_SEED=true only for a demo server.");
    process.exit(1);
  }

  try {
    if (!DRY_RUN) {
      await mongoose.connect(MONGO_URI);
      console.log("MongoDB connected. Seeding demo data...");
    } else {
      console.log("Dry run: building and validating demo data, nothing is written.");
    }

    const byKey = {};
    for (const account of STAFF) byKey[account.key] = await upsertAccount(account);
    for (const account of MENTORS) byKey[account.key] = await upsertAccount({ ...account, role: "mentor" });
    for (const account of STUDENTS) byKey[account.key] = await upsertAccount(account, account.mentor && byKey[account.mentor]._id);

    const students = STUDENTS.map((s) => byKey[s.key]);
    const mentors = MENTORS.map((m) => byKey[m.key]);
    const mentorsById = new Map(mentors.map((m) => [String(m._id), m]));
    const admin = byKey.admin;

    const goals = buildGoals(students);
    const sessions = buildSessions(students, mentorsById);
    const counseling = buildCounseling(byKey);
    const programs = buildPrograms(byKey.coord2._id).map((p) => ({ _id: new mongoose.Types.ObjectId(), ...p }));
    const events = buildEvents(programs, byKey.coord2._id).map((e) => ({ _id: new mongoose.Types.ObjectId(), ...e }));
    const { registrations, participations } = buildVolunteering(events, students, byKey.coord2._id);
    const notifications = buildNotifications({ students, mentors }, byKey);
    const risks = buildRiskSignals(byKey);
    const preferences = [...students, ...mentors].map((user, i) => ({
      user: user._id,
      emailEnabled: true,
      pushEnabled: i % 3 === 0,
      whatsappEnabled: i % 4 === 0,
      whatsappOptIn: i % 4 === 0,
      phoneE164: i % 4 === 0 ? user.phone : "",
    }));

    if (DRY_RUN) {
      await validateAll(Goal, goals, "goals");
      await validateAll(MentorSession, sessions, "mentor sessions");
      await validateAll(CounselingRequest, counseling, "counselling requests");
      await validateAll(CommunityProgram, programs, "community programs");
      await validateAll(Event, events, "events");
      await validateAll(VolunteerRegistration, registrations, "volunteer registrations");
      await validateAll(Participation, participations, "participation records");
      await validateAll(Notification, notifications, "notifications");
      await validateAll(RiskSignal, risks, "wellbeing alerts");
      await validateAll(NotificationPreference, preferences, "notification preferences");
      console.log("Dry run passed.");
      return;
    }

    // The rest of the demo set is created once, together, the first time.
    if (await Goal.exists({ owner: byKey.s1._id })) {
      console.log("  exists   demo records (goals, sessions, programs...). Nothing else to add.");
    } else {
      await Goal.create(goals);
      console.log(`  created  ${goals.length} goals`);
      await MentorSession.create(sessions);
      console.log(`  created  ${sessions.length} mentor sessions`);
      await CounselingRequest.create(counseling);
      console.log(`  created  ${counseling.length} counselling requests`);
      await CommunityProgram.create(programs);
      console.log(`  created  ${programs.length} community programs`);
      await Event.create(events);
      console.log(`  created  ${events.length} events`);
      await VolunteerRegistration.create(registrations);
      console.log(`  created  ${registrations.length} volunteer registrations`);
      await Participation.create(participations);
      console.log(`  created  ${participations.length} participation records`);
      await Notification.insertMany(notifications);
      console.log(`  created  ${notifications.length} notifications`);
      await RiskSignal.create(risks);
      console.log(`  created  ${risks.length} wellbeing alerts`);
      for (const { user, ...pref } of preferences) {
        await NotificationPreference.updateOne({ user }, { $setOnInsert: pref }, { upsert: true });
      }
      console.log(`  created  ${preferences.length} notification preferences`);
    }

    console.log(`\nDemo accounts (password: ${PASSWORD}):`);
    console.log(`  admin        ${admin.email}`);
    console.log(`  coordinator  ${byKey.coord1.email}`);
    console.log(`  mentor       ${byKey.m1.email}`);
    console.log(`  student      ${byKey.s1.email}`);
    console.log(`  ...and ${STAFF.length + MENTORS.length + STUDENTS.length - 4} more, all ending in .demo@murabbi.com`);
    console.log("Seed completed.");
  } catch (error) {
    console.error("Seed error:", error.message);
    process.exitCode = 1;
  } finally {
    if (!DRY_RUN) await mongoose.disconnect();
  }
}

seedDatabase();
