import { pathToFileURL } from "node:url";
import { createChatRouter } from "./routes/chatRoutes.js";
import { createIncidentRouter } from "./routes/incidentRoutes.js";
import { createAppointmentRouter } from "./routes/appointmentRoutes.js";
import { createKnowledgeBaseRouter } from "./routes/knowledgeBaseRoutes.js";
import { createServiceCatalogRouter } from "./routes/serviceCatalogRoutes.js";
import { createAnalyticsRouter } from "./analytics/analyticsRoutes.js";
import { createFeedbackRouter } from "./feedback/feedbackRoutes.js";
import { createAssetRouter } from "./assets/assetRoutes.js";
import { evaluateTicketForIncident } from "./incidentCorrelationService.js";
import { getNextSlaActionAt, runSlaSweep, slaSchedulerConfig } from "./slaSchedulerService.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
// Nodemailer sends one-time password recovery links via configured SMTP.
import nodemailer from "nodemailer";

import { dynamoDB, TABLE_NAME } from "./dynamodb.js";
import {
  findUserByEmail,
  findActiveStaff,
  findActiveSupportEngineer,
  findSupportEngineers,
  updateTechnicianProfile,
  updateTechnicianAvailability,
  VALID_AVAILABILITY_STATUSES,
  createUser,
  updateUserProfile,
  toPublicUser,
  storePasswordResetToken,
  consumePasswordResetToken,
  listUsers,
  findUserByUserId,
  findActiveAdmins,
  getUserLifecycleAudit,
  changeUserAccountStatus
} from "./userRepository.js";

import {
  createNotification,
  getNotificationsByUserId,
  markNotificationAsRead,
  markAllNotificationsAsRead
} from "./notificationRepository.js";


import {
  ScanCommand,
  GetCommand,
  PutCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Keep the local Vite origins available during development, while allowing
// additional exact origins to be configured for deployed frontend environments.
const defaultAllowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
  "http://localhost:4173",
  "https://resolveit-cloud-platform.vercel.app"
];

const allowedOrigins = [
  ...new Set([
    ...defaultAllowedOrigins,
    ...(process.env.FRONTEND_URL || "")
      .split(",")
      .map((origin) => origin.trim().replace(/\/$/, ""))
      .filter(Boolean)
  ])
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header, such as server-to-server calls.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true
  })
);

app.use(express.json());

const validPriorities = ["Low", "Medium", "High", "Critical"];
const validStatuses = ["Open", "In Progress", "Waiting for User", "Resolved"];

const SLA_POLICIES = {
  Critical: {
    responseMinutes: 15,
    resolutionMinutes: 240
  },
  High: {
    responseMinutes: 60,
    resolutionMinutes: 480
  },
  Medium: {
    responseMinutes: 240,
    resolutionMinutes: 1440
  },
  Low: {
    responseMinutes: 480,
    resolutionMinutes: 4320
  }
};

const calculateSlaDeadlines = (priority, createdAt) => {
  const policy = SLA_POLICIES[priority];

  if (!policy) {
    throw new Error("Invalid priority for SLA calculation");
  }

  const startTime = new Date(createdAt).getTime();

  if (!Number.isFinite(startTime)) {
    throw new Error("Invalid ticket creation timestamp");
  }

  return {
    slaResponseDueAt: new Date(
      startTime + policy.responseMinutes * 60 * 1000
    ).toISOString(),

    slaResolutionDueAt: new Date(
      startTime + policy.resolutionMinutes * 60 * 1000
    ).toISOString(),

    slaPolicy: { ...policy }
  };
};


// --------------------------------------------------
// CALCULATE CURRENT SLA STATUS
// --------------------------------------------------

const getSlaStatus = (ticket, currentTime = Date.now()) => {
  if (
    !ticket.slaResponseDueAt ||
    !ticket.slaResolutionDueAt ||
    !ticket.slaPolicy
  ) {
    return {
      overall: "NO_SLA",
      response: "NO_SLA",
      resolution: "NO_SLA"
    };
  }

  const calculateStatus = (completedAt, deadline, allowedMinutes, evaluationTime = currentTime) => {
    const deadlineTime = new Date(deadline).getTime();

    if (!Number.isFinite(deadlineTime)) {
      return "NO_SLA";
    }

    // An already completed action is evaluated against its deadline.
    if (completedAt) {
      const completedTime = new Date(completedAt).getTime();

      if (!Number.isFinite(completedTime)) {
        return "NO_SLA";
      }

      return completedTime <= deadlineTime ? "MET" : "BREACHED";
    }

    const remainingTime = deadlineTime - evaluationTime;

    if (remainingTime < 0) {
      return "BREACHED";
    }

    // Warn once 75% of the allowed SLA time has elapsed (25% remains).
    const atRiskThreshold = allowedMinutes * 60 * 1000 * 0.25;

    if (remainingTime <= atRiskThreshold) {
      return "AT_RISK";
    }

    return "ON_TRACK";
  };

  // While waiting for the requester, freeze SLA evaluation at the pause time.
  const effectiveTime = ticket.status === "Waiting for User" && ticket.slaPausedAt
    ? new Date(ticket.slaPausedAt).getTime()
    : currentTime;

  const responseStatus = calculateStatus(
    ticket.firstResponseAt,
    ticket.slaResponseDueAt,
    ticket.slaPolicy.responseMinutes,
    effectiveTime
  );

  // SLA resolution measures the first successful resolution. Reopening is
  // tracked separately in resolutionHistory and does not erase that historical
  // first-resolution result or restart the original SLA clock.
  const resolutionHistory = Array.isArray(ticket.resolutionHistory)
    ? ticket.resolutionHistory
    : [];

  const firstResolution = resolutionHistory.find(
    entry => entry.resolvedAt
  );

  const resolutionCompletedAt =
    firstResolution?.resolvedAt || ticket.resolvedAt || null;

  const resolutionStatus = calculateStatus(
    resolutionCompletedAt,
    ticket.slaResolutionDueAt,
    ticket.slaPolicy.resolutionMinutes,
    effectiveTime
  );

  let overall = ticket.status === "Waiting for User" ? "PAUSED" : "ON_TRACK";

  if (ticket.status === "Waiting for User") {
    overall = "PAUSED";
  } else if (
    responseStatus === "BREACHED" ||
    resolutionStatus === "BREACHED"
  ) {
    overall = "BREACHED";
  } else if (
    responseStatus === "AT_RISK" ||
    resolutionStatus === "AT_RISK"
  ) {
    overall = "AT_RISK";
  } else if (
    responseStatus === "NO_SLA" ||
    resolutionStatus === "NO_SLA"
  ) {
    overall = "NO_SLA";
  } else if (
    responseStatus === "MET" &&
    resolutionStatus === "MET"
  ) {
    overall = "MET";
  }

  return {
    overall,
    response: responseStatus,
    resolution: resolutionStatus
  };
};

// --------------------------------------------------
// NORMALIZE SLA DATA FOR LEGACY TICKETS
// --------------------------------------------------

// Older tickets were created before SLA tracking was introduced. Those
// records have a date field (YYYY-MM-DD), but may not have createdAt or
// stored SLA deadlines. Use the beginning of that recorded date as the
// best available timestamp; do not use the current time because that
// would incorrectly reset the ticket's SLA clock.
const getTicketWithSla = (ticket) => {
  const legacyCreatedAt = ticket.createdAt ||
    (typeof ticket.date === "string" && ticket.date.trim()
      ? `${ticket.date.trim()}T00:00:00.000Z`
      : null);

  if (
    ticket.slaResponseDueAt &&
    ticket.slaResolutionDueAt &&
    ticket.slaPolicy
  ) {
    return {
      ...ticket,
      slaStatus: getSlaStatus(ticket)
    };
  }

  if (legacyCreatedAt && SLA_POLICIES[ticket.priority]) {
    try {
      const slaDeadlines = calculateSlaDeadlines(
        ticket.priority,
        legacyCreatedAt
      );
      const normalizedTicket = {
        ...ticket,
        createdAt: ticket.createdAt || legacyCreatedAt,
        ...slaDeadlines
      };

      return {
        ...normalizedTicket,
        slaStatus: getSlaStatus(normalizedTicket)
      };
    } catch (error) {
      console.error(`Could not calculate SLA for ticket ${ticket.id}:`, error);
    }
  }

  return {
    ...ticket,
    slaStatus: getSlaStatus(ticket)
  };
};

// --------------------------------------------------
// ACTIVITY HISTORY HELPER
// --------------------------------------------------

const createActivity = ({
  action,
  description,
  oldValue = null,
  newValue = null,
  performedBy = "System"
}) => ({
  activityId: randomUUID(),
  action,
  description,
  performedBy,
  timestamp: new Date().toISOString(),
  oldValue,
  newValue
});

// --------------------------------------------------

const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const passwordResetRateBuckets = new Map();
const PASSWORD_RESET_RATE_WINDOW_MS = 15 * 60 * 1000;
const PASSWORD_RESET_RATE_LIMIT = 5;

function allowPasswordResetRequest(key) {
  const now = Date.now();
  const recent = (passwordResetRateBuckets.get(key) || []).filter(time => now - time < PASSWORD_RESET_RATE_WINDOW_MS);
  if (recent.length >= PASSWORD_RESET_RATE_LIMIT) {
    passwordResetRateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  passwordResetRateBuckets.set(key, recent);
  return true;
}

function createPasswordResetTransport() {
  const required = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_APP_PASSWORD"];
  if (required.some(name => !process.env[name])) throw new Error("SMTP configuration is incomplete.");
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_APP_PASSWORD }
  });
}

app.post("/api/auth/forgot-password", async (req, res) => {
  const generic = { success: true, message: "If an account exists for that email, a password reset link will be sent." };
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const fingerprint = createHash("sha256").update(email || "invalid").digest("hex");
  if (!allowPasswordResetRequest("ip:" + String(req.ip || "unknown")) ||
      !allowPasswordResetRequest("email:" + fingerprint)) return res.status(200).json(generic);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(200).json(generic);

  try {
    const user = await findUserByEmail(email);
    if (user && Number(user.is_active) === 1) {
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      await storePasswordResetToken(user.userId, tokenHash, Date.now() + PASSWORD_RESET_TTL_MS);
      const frontend = (process.env.FRONTEND_URL || "http://localhost:5174").split(",")[0].trim();
      const resetUrl = new URL("/reset-password", frontend);
      resetUrl.searchParams.set("token", rawToken);
      await createPasswordResetTransport().sendMail({
        from: process.env.SMTP_FROM || "ResolveIT <" + process.env.SMTP_USER + ">",
        to: user.email,
        subject: "Reset your ResolveIT password",
        text: "A password reset was requested for your ResolveIT account. Use this link within 15 minutes: " + resetUrl.toString(),
        html: '<p>A password reset was requested for your ResolveIT account.</p><p><a href="' + resetUrl.toString() + '">Reset your password</a></p><p>This link expires in 15 minutes. Ignore this email if you did not request it.</p>'
      });
    }
  } catch (error) {
    console.error("Password reset email delivery failed:", error.message);
  }
  return res.status(200).json(generic);
});

app.post("/api/auth/reset-password", async (req, res, next) => {
  try {
    const { token, password } = req.body ?? {};
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token) || typeof password !== "string") {
      return res.status(400).json({ success: false, message: "This reset link is invalid or has expired." });
    }
    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ success: false, message: "Password must be at least 8 characters and no more than 72 bytes." });
    }
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const passwordHash = await bcrypt.hash(password, 12);
    const consumed = await consumePasswordResetToken(tokenHash, passwordHash);
    if (!consumed) return res.status(400).json({ success: false, message: "This reset link is invalid or has expired." });
    return res.status(200).json({ success: true, message: "Password updated successfully. You can now sign in." });
  } catch (error) {
    next(error);
  }
});

// USER REGISTRATION
// --------------------------------------------------

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const { name, email, password } = req.body ?? {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required"
      });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (normalizedName.length > 80) {
      return res.status(400).json({
        success: false,
        message: "Name must not exceed 80 characters"
      });
    }

    if (
      normalizedEmail.length > 254 ||
      !emailPattern.test(normalizedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address"
      });
    }

    const passwordBytes = Buffer.byteLength(password, "utf8");

    if (password.length < 8 || passwordBytes > 72) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and no more than 72 bytes"
      });
    }

    // Public registration always creates an EMPLOYEE. Never accept a role
    // supplied by the client.
    const existingUser = await findUserByEmail(normalizedEmail);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists"
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const createdUser = await createUser({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
      role: "EMPLOYEE"
    });

    return res.status(201).json({
      success: true,
      message: "Account registered successfully",
      data: toPublicUser(createdUser)
    });
  } catch (error) {
    if (error.code === "USER_EMAIL_EXISTS") {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists"
      });
    }

    next(error);
  }
});

// --------------------------------------------------
// USER LOGIN WITH JWT
// --------------------------------------------------

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    if (Number(user.is_active) !== 1) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive. Contact the administrator."
      });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not configured.");

      return res.status(500).json({
        success: false,
        message: "Authentication service is not configured"
      });
    }

    const token = jwt.sign(
      {
        role: user.role,
        dbid: user.id,
        sessionVersion: Number(user.sessionVersion) || 0
      },
      process.env.JWT_SECRET,
      {
        // UUID remains the stable application identity.
        // dbid enables direct DynamoDB authentication lookups.
        subject: user.userId,
        expiresIn: process.env.JWT_EXPIRES_IN || "1d",
        algorithm: "HS256"
      }
    );

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        token,
        // Return the complete safe public user object so the frontend
        // receives account status, creation date and available profile fields.
        // toPublicUser excludes password hashes and internal credentials.
        user: toPublicUser(user)
      }
    });

  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// JWT AUTHENTICATION MIDDLEWARE
// --------------------------------------------------

const authenticateToken = async (req, res, next) => {
  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      success: false,
      message: "Authentication configuration error"
    });
  }

  const authHeader = req.headers.authorization;
  const token = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Access denied. Please provide an authentication token."
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"]
    });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Token expired. Please log in again."
      });
    }

    return res.status(401).json({
      success: false,
      message: "Invalid authentication token."
    });
  }

  if (!decoded.sub) {
    return res.status(401).json({
      success: false,
      message: "Invalid authentication token."
    });
  }

  try {
    const databaseId = Number(decoded.dbid);

    if (!Number.isSafeInteger(databaseId) || databaseId <= 0) {
      return res.status(401).json({
        success: false,
        message: "Please log in again."
      });
    }

    // Direct lookup using the DynamoDB partition key.
    const result = await dynamoDB.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { id: databaseId }
      })
    );

    const storedUser = result.Item;

    // Verify both record type and stable UUID; never trust JWT role alone.
    if (
      !storedUser ||
      storedUser.recordType !== "USER" ||
      storedUser.userId !== decoded.sub
    ) {
      return res.status(401).json({
        success: false,
        message: "User account not found."
      });
    }

    const tokenSessionVersion = decoded.sessionVersion === undefined
      ? 0
      : Number(decoded.sessionVersion);

    if (tokenSessionVersion !== (Number(storedUser.sessionVersion) || 0)) {
      return res.status(401).json({
        success: false,
        code: "SESSION_REVOKED",
        message: "Your session is no longer valid. Please log in again."
      });
    }

    if (Number(storedUser.is_active) !== 1) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive."
      });
    }

    req.user = toPublicUser(storedUser);
    return next();
  } catch (error) {
    console.error("Authentication error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal authentication error."
    });
  }
};

// --------------------------------------------------
// CURRENT AUTHENTICATED USER PROFILE
// --------------------------------------------------

app.get("/api/auth/me", authenticateToken, (req, res) => {
  return res.status(200).json({
    success: true,
    data: req.user
  });
});

// Return a short-lived signed upload payload. The Cloudinary secret never leaves the server.
app.post("/api/auth/profile/photo-signature", authenticateToken, (req, res) => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    return res.status(503).json({ success: false, message: "Profile photo uploads are not configured on the server." });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = process.env.CLOUDINARY_FOLDER || "resolveit/profile-images";
  const toSign = `folder=${folder}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`;
  const signature = createHash("sha1").update(toSign).digest("hex");
  return res.status(200).json({
    success: true,
    data: { cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, timestamp, folder, signature }
  });
});

// Update the authenticated user's name and Cloudinary profile image URL.
app.put("/api/auth/profile", authenticateToken, async (req, res, next) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const profileImageUrl = req.body?.profileImageUrl ?? req.user.profileImageUrl ?? null;
    if (!name || name.length > 80) {
      return res.status(400).json({ success: false, message: "Name is required and must not exceed 80 characters." });
    }
    if (profileImageUrl !== null) {
      let parsed;
      try { parsed = new URL(profileImageUrl); } catch {
        return res.status(400).json({ success: false, message: "Invalid profile image URL." });
      }
      if (parsed.protocol !== "https:" || !(parsed.hostname === "res.cloudinary.com" || parsed.hostname.endsWith(".cloudinary.com"))) {
        return res.status(400).json({ success: false, message: "Profile images must be hosted on Cloudinary." });
      }
    }
    const updated = await updateUserProfile(req.user.id, { name, profileImageUrl });
    if (!updated) return res.status(404).json({ success: false, message: "User account not found." });
    return res.status(200).json({ success: true, message: "Profile updated successfully.", data: toPublicUser(updated) });
  } catch (error) { next(error); }
});

// --------------------------------------------------
// ROLE-BASED AUTHORIZATION
// --------------------------------------------------

const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "You do not have permission to perform this action."
    });
  }

  next();
};


// -----------------------------------------------------------------------------
// USER LIFECYCLE MANAGEMENT
// -----------------------------------------------------------------------------

const ACTIVE_TICKET_STATUSES = new Set(["Open", "In Progress", "Waiting for User"]);
const ACTIVE_APPOINTMENT_STATUSES = new Set(["CONFIRMED", "IN_PROGRESS"]);

app.get(
  "/api/admin/users",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const users = await listUsers();
      const data = users.map(user => ({
        ...toPublicUser(user),
        status: Number(user.is_active) === 1 ? "ACTIVE" : "INACTIVE",
        updated_at: user.updated_at || null,
        status_changed_at: user.status_changed_at || null
      }));
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
      next(error);
    }
  }
);

app.get(
  "/api/admin/users/:userId",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const user = await findUserByUserId(req.params.userId);
      if (!user || user.recordType !== "USER") {
        return res.status(404).json({ success: false, message: "User not found." });
      }
      return res.status(200).json({
        success: true,
        data: {
          ...toPublicUser(user),
          status: Number(user.is_active) === 1 ? "ACTIVE" : "INACTIVE",
          updated_at: user.updated_at || null,
          status_changed_at: user.status_changed_at || null,
          status_changed_by: user.status_changed_by || null,
          status_change_reason: user.status_change_reason || null
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

app.get(
  "/api/admin/users/:userId/history",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const user = await findUserByUserId(req.params.userId);
      if (!user || user.recordType !== "USER") {
        return res.status(404).json({ success: false, message: "User not found." });
      }
      const history = await getUserLifecycleAudit(req.params.userId);
      return res.status(200).json({ success: true, count: history.length, data: history });
    } catch (error) {
      next(error);
    }
  }
);

app.patch(
  "/api/admin/users/:userId/status",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const { status, reason } = req.body || {};
      if (!["ACTIVE", "INACTIVE"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Status must be ACTIVE or INACTIVE."
        });
      }
      if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
        return res.status(400).json({
          success: false,
          message: "A reason between 1 and 500 characters is required."
        });
      }

      const target = await findUserByUserId(req.params.userId);
      if (!target || target.recordType !== "USER") {
        return res.status(404).json({ success: false, message: "User not found." });
      }
      if (target.userId === req.user.id) {
        return res.status(400).json({
          success: false,
          message: "You cannot change your own account status."
        });
      }

      const activating = status === "ACTIVE";
      const currentlyActive = Number(target.is_active) === 1;
      if (activating === currentlyActive) {
        return res.status(409).json({
          success: false,
          message: `User account is already ${status.toLowerCase()}.`
        });
      }

      if (!activating && target.role === "ADMIN") {
        const admins = await findActiveAdmins();
        if (admins.length <= 1) {
          return res.status(409).json({
            success: false,
            code: "LAST_ACTIVE_ADMIN",
            message: "The last active administrator cannot be deactivated."
          });
        }
      }

      if (!activating && target.role === "SUPPORT_ENGINEER") {
        const table = await dynamoDB.send(new ScanCommand({ TableName: TABLE_NAME }));
        const openTickets = (table.Items || []).filter(item =>
          isTicketRecord(item) &&
          ACTIVE_TICKET_STATUSES.has(item.status) &&
          String(item.assignedTo || "").trim().toLowerCase() === String(target.email).trim().toLowerCase()
        );
        const activeAppointments = (table.Items || []).filter(item =>
          item.recordType === "APPOINTMENT" &&
          String(item.engineerId) === String(target.userId) &&
          ACTIVE_APPOINTMENT_STATUSES.has(item.status) &&
          new Date(item.scheduledEnd).getTime() > Date.now()
        );
        if (openTickets.length || activeAppointments.length) {
          return res.status(409).json({
            success: false,
            code: "SUPPORT_WORK_REMAINS",
            message: "Reassign unresolved tickets and upcoming appointments before deactivating this support engineer.",
            data: { unresolvedTickets: openTickets.length, activeAppointments: activeAppointments.length }
          });
        }
      }

      const result = await changeUserAccountStatus({
        user: target,
        isActive: activating,
        performedBy: { userId: req.user.id, name: req.user.name },
        reason: reason.trim()
      });

      return res.status(200).json({
        success: true,
        message: `User account ${activating ? "activated" : "deactivated"} successfully.`,
        data: {
          ...toPublicUser(result.user),
          status: activating ? "ACTIVE" : "INACTIVE"
        }
      });
    } catch (error) {
      if (error?.name === "ConditionalCheckFailedException" ||
          error?.name === "TransactionCanceledException") {
        return res.status(409).json({
          success: false,
          message: "Account status changed concurrently. Refresh the user and try again."
        });
      }
      next(error);
    }
  }
);

// --------------------------------------------------
// TECHNICIAN PROFILE AND AVAILABILITY APIs
// --------------------------------------------------

const normalizeTechnicianSkills = (skills) => {
  if (!Array.isArray(skills) || skills.length > 30) return null;

  const normalized = skills
    .filter((skill) => typeof skill === "string")
    .map((skill) => skill.trim())
    .filter(Boolean);

  if (normalized.length !== skills.length || normalized.some((skill) => skill.length > 50)) {
    return null;
  }

  return [...new Set(normalized)];
};

// Admin: view all support engineers and their current active workload.
app.get(
  "/api/admin/technicians",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const [technicians, ticketScan] = await Promise.all([
        findSupportEngineers(),
        dynamoDB.send(new ScanCommand({ TableName: TABLE_NAME }))
      ]);

      const activeStatuses = new Set(["Open", "In Progress", "Waiting for User"]);
      const workloadByEmail = new Map();

      for (const item of ticketScan.Items || []) {
        if (!isTicketRecord(item) || !activeStatuses.has(item.status)) continue;
        const assignedEmail = String(item.assignedTo || "").trim().toLowerCase();
        if (!assignedEmail) continue;
        workloadByEmail.set(
          assignedEmail,
          (workloadByEmail.get(assignedEmail) || 0) + 1
        );
      }

      const data = technicians.map((technician) => ({
        ...toPublicUser(technician),
        activeAssignedTickets:
          workloadByEmail.get(String(technician.email).toLowerCase()) || 0
      }));

      return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
      next(error);
    }
  }
);

// Admin: update a technician's skills, department and workload capacity.
app.put(
  "/api/admin/technicians/:userId/profile",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const { skills, supportDepartment, maxActiveTickets } = req.body ?? {};
      const normalizedSkills = normalizeTechnicianSkills(skills);
      const normalizedDepartment =
        typeof supportDepartment === "string" ? supportDepartment.trim() : "";

      if (!normalizedSkills) {
        return res.status(400).json({
          success: false,
          message: "Skills must be an array of up to 30 strings, each no longer than 50 characters."
        });
      }

      if (!normalizedDepartment || normalizedDepartment.length > 80) {
        return res.status(400).json({
          success: false,
          message: "Support department is required and must not exceed 80 characters."
        });
      }

      if (!Number.isSafeInteger(maxActiveTickets) || maxActiveTickets < 1 || maxActiveTickets > 50) {
        return res.status(400).json({
          success: false,
          message: "Maximum active tickets must be a whole number between 1 and 50."
        });
      }

      const updated = await updateTechnicianProfile(req.params.userId, {
        skills: normalizedSkills,
        supportDepartment: normalizedDepartment,
        maxActiveTickets
      });

      return res.status(200).json({
        success: true,
        message: "Technician profile updated.",
        data: toPublicUser(updated)
      });
    } catch (error) {
      if (error.code === "TECHNICIAN_NOT_FOUND") {
        return res.status(404).json({ success: false, message: error.message });
      }
      next(error);
    }
  }
);

// Admin: set any technician's availability.
app.patch(
  "/api/admin/technicians/:userId/availability",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const { availabilityStatus } = req.body ?? {};
      if (!VALID_AVAILABILITY_STATUSES.includes(availabilityStatus)) {
        return res.status(400).json({
          success: false,
          message: `Availability must be one of: ${VALID_AVAILABILITY_STATUSES.join(", ")}.`
        });
      }

      const updated = await updateTechnicianAvailability(
        req.params.userId,
        availabilityStatus
      );
      return res.status(200).json({
        success: true,
        message: "Technician availability updated.",
        data: toPublicUser(updated)
      });
    } catch (error) {
      if (error.code === "TECHNICIAN_NOT_FOUND") {
        return res.status(404).json({ success: false, message: error.message });
      }
      next(error);
    }
  }
);

// Support engineer: read their own technician profile.
app.get(
  "/api/technicians/me",
  authenticateToken,
  authorizeRoles("SUPPORT_ENGINEER"),
  (req, res) => res.status(200).json({ success: true, data: req.user })
);

// Support engineer: update only their own availability.
// The user ID is taken from the authenticated JWT session, never from the request body.
app.patch(
  "/api/technicians/me/availability",
  authenticateToken,
  authorizeRoles("SUPPORT_ENGINEER"),
  async (req, res, next) => {
    try {
      const { availabilityStatus } = req.body ?? {};
      if (!VALID_AVAILABILITY_STATUSES.includes(availabilityStatus)) {
        return res.status(400).json({
          success: false,
          message: `Availability must be one of: ${VALID_AVAILABILITY_STATUSES.join(", ")}.`
        });
      }

      const updated = await updateTechnicianAvailability(req.user.id, availabilityStatus);
      return res.status(200).json({
        success: true,
        message: "Your availability has been updated.",
        data: toPublicUser(updated)
      });
    } catch (error) {
      if (error.code === "TECHNICIAN_NOT_FOUND") {
        return res.status(404).json({ success: false, message: error.message });
      }
      next(error);
    }
  }
);

// --------------------------------------------------
// TICKET ACCESS CONTROL
// --------------------------------------------------

// The table is shared by tickets, users, and notifications. Older tickets
// predate recordType, so identify them by their ticket-specific attributes.
// New tickets are explicitly stored with recordType: "TICKET".
const isTicketRecord = (item) => {
  if (!item || typeof item !== "object") return false;

  if (item.recordType === "TICKET") return true;
  if (item.recordType) return false;

  // Backward compatibility for the existing legacy ticket records.
  return (
    typeof item.title === "string" &&
    typeof item.description === "string" &&
    typeof item.department === "string" &&
    typeof item.status === "string" &&
    typeof item.priority === "string"
  );
};

const canAccessTicket = (user, ticket) => {
  if (!isTicketRecord(ticket)) return false;

  if (user.role === "ADMIN") {
    return true;
  }

  if (user.role === "EMPLOYEE") {
    // Legacy tickets do not contain a stable owner ID or email. Do not infer
    // ownership from the employee display name because names may not be unique.
    // Those tickets remain accessible to admins and their assigned engineers
    // until an explicit, verified owner mapping is added.
    return ticket.createdByUserId === user.id ||
      (ticket.createdByEmail &&
       ticket.createdByEmail.toLowerCase() === user.email.toLowerCase());
  }

  if (user.role === "SUPPORT_ENGINEER") {
    return (
      typeof ticket.assignedTo === "string" &&
      ticket.assignedTo.trim().toLowerCase() ===
        user.email.toLowerCase()
    );
  }

  return false;
};

const denyTicketAccess = (res) => {
  return res.status(403).json({
    success: false,
    message: "You do not have permission to access this ticket."
  });

};


// --------------------------------------------------
// DYNAMODB OPTIMISTIC CONCURRENCY CONTROL
// --------------------------------------------------

// Older tickets do not have a version attribute. Treat those records as
// version 0; the first successful update writes version 1.
const getTicketVersion = (ticket) => {
  if (ticket.version === undefined || ticket.version === null) {
    return 0;
  }

  if (!Number.isSafeInteger(ticket.version) || ticket.version < 0) {
    throw new Error(`Ticket ${ticket.id} has an invalid version value`);
  }

  return ticket.version;
};

// Every ticket mutation must use this condition together with a version
// increment. If another request updates the item after our GetCommand,
// DynamoDB rejects this write instead of silently overwriting that update.
const buildTicketWriteCondition = (ticket) => ({
  ConditionExpression:
    "attribute_exists(id) AND (attribute_not_exists(#version) OR #version = :expectedVersion)",
  ExpressionAttributeNames: {
    "#version": "version"
  },
  ExpressionAttributeValues: {
    ":expectedVersion": getTicketVersion(ticket)
  }
});


// --------------------------------------------------
// NOTIFICATION CREATION HELPERS
// --------------------------------------------------

const safeCreateNotification = async (payload) => {
  if (!payload?.userId || !payload?.ticketId) return null;

  try {
    return await createNotification(payload);
  } catch (error) {
    // A notification failure must not undo a ticket operation that has
    // already been successfully persisted.
    console.error("Notification creation failed:", error);
    return null;
  }
};

const notifyActiveStaff = async ({ ticket, type, title, message }) => {
  try {
    const staff = await findActiveStaff(ticket.createdByUserId || "");

    const results = await Promise.allSettled(
      staff.map((recipient) =>
        safeCreateNotification({
          userId: recipient.userId,
          ticketId: ticket.id,
          type,
          title,
          message
        })
      )
    );

    const failures = results.filter((result) => result.status === "rejected");
    if (failures.length) {
      console.error("Some staff notifications could not be created:", failures);
    }
  } catch (error) {
    console.error("Staff notification lookup failed:", error);
  }
};

// --------------------------------------------------
// INCIDENT COMMAND CENTER API
// --------------------------------------------------
app.use("/api/incidents", createIncidentRouter({ authenticateToken }));

// --------------------------------------------------
// IT SUPPORT APPOINTMENT BOOKING API
// --------------------------------------------------
app.use("/api/appointments", createAppointmentRouter({ authenticateToken }));
app.use("/api/knowledge-base", createKnowledgeBaseRouter({ authenticateToken }));
app.use("/api/service-catalog", createServiceCatalogRouter({ authenticateToken }));
app.use("/api/analytics", createAnalyticsRouter({ authenticateToken, authorizeRoles }));
app.use("/api/feedback", createFeedbackRouter({ authenticateToken, authorizeRoles }));
app.use("/api/assets", createAssetRouter({ authenticateToken }));

// --------------------------------------------------
// HEALTH CHECK (PUBLIC)
// --------------------------------------------------

// --------------------------------------------------
// INTERNAL SLA SCHEDULER (external cron / EventBridge only)
// --------------------------------------------------
let slaSweepInProgress = false;
let lastSlaSweepAt = 0;
app.post("/api/internal/sla/run", async (req, res) => {
  const expectedSecret = process.env.CRON_SECRET;
  const suppliedSecret = req.get("x-cron-secret");
  if (!expectedSecret || !suppliedSecret || suppliedSecret !== expectedSecret) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  if (slaSweepInProgress) {
    return res.status(409).json({ success: false, message: "SLA sweep already running" });
  }
  if (Date.now() - lastSlaSweepAt < 30_000) {
    return res.status(429).json({ success: false, message: "SLA sweep rate limit exceeded" });
  }

  slaSweepInProgress = true;
  lastSlaSweepAt = Date.now();
  try {
    const result = await runSlaSweep();
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    console.error("SLA scheduler run failed:", error);
    return res.status(500).json({ success: false, message: "SLA sweep failed" });
  } finally {
    slaSweepInProgress = false;
  }
});

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Helpdesk backend is running",
    timestamp: new Date().toISOString(),
    slaScheduler: {
      mode: slaSchedulerConfig.shadowMode ? "shadow" : "live",
      indexName: slaSchedulerConfig.indexName
    }
  });
});

// --------------------------------------------------
// GET TICKETS BASED ON USER ROLE
// --------------------------------------------------

app.get("/api/tickets", authenticateToken, async (req, res, next) => {
  try {
    const result = await dynamoDB.send(
      new ScanCommand({
        TableName: TABLE_NAME
      })
    );

    const allRecords = result.Items || [];

    // Never return USER or NOTIFICATION records from the ticket endpoint.
    // isTicketRecord also keeps compatibility with legacy tickets that have
    // no recordType attribute.
    const tickets = allRecords
      .filter(isTicketRecord)
      .filter(ticket => canAccessTicket(req.user, ticket))
      .map(ticket => getTicketWithSla(ticket));

    res.status(200).json({
      success: true,
      count: tickets.length,
      data: tickets
    });

  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// GET ACTIVITY HISTORY FOR A TICKET
// --------------------------------------------------

app.get(
  "/api/tickets/:id/activities",
  authenticateToken,
  async (req, res, next) => {
    try {
      const ticketId = Number(req.params.id);

      if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket ID"
        });
      }

      const result = await dynamoDB.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: ticketId }
        })
      );

      if (!result.Item || !isTicketRecord(result.Item)) {
        return res.status(404).json({
          success: false,
          message: "Ticket not found"
        });
      }

      if (!canAccessTicket(req.user, result.Item)) {
        return denyTicketAccess(res);
      }

      const activities = Array.isArray(result.Item.activityHistory)
        ? result.Item.activityHistory
        : [];

      res.status(200).json({
        success: true,
        ticketId,
        count: activities.length,
        data: activities
      });

    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// ADD A REPLY TO A TICKET
// --------------------------------------------------

app.post(
  "/api/tickets/:id/replies",
  authenticateToken,
  async (req, res, next) => {
    try {
      const ticketId = Number(req.params.id);
      const { message } = req.body ?? {};

      if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket ID"
        });
      }

      if (
        typeof message !== "string" ||
        !message.trim() ||
        message.trim().length > 2000
      ) {
        return res.status(400).json({
          success: false,
          message: "Reply must contain 1 to 2000 characters"
        });
      }

      const result = await dynamoDB.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: ticketId }
        })
      );

      if (!result.Item || !isTicketRecord(result.Item)) {
        return res.status(404).json({
          success: false,
          message: "Ticket not found"
        });
      }

      const currentTicket = result.Item;

      if (!canAccessTicket(req.user, currentTicket)) {
        return denyTicketAccess(res);
      }

      if (currentTicket.status === "Resolved") {
        return res.status(400).json({
          success: false,
          message: "Cannot reply to a resolved ticket"
        });
      }

      const now = new Date().toISOString();

      const reply = {
        replyId: randomUUID(),
        message: message.trim(),
        senderId: req.user.id,
        senderName: req.user.name,
        senderEmail: req.user.email,
        senderRole: req.user.role,
        createdAt: now
      };

      const replies = Array.isArray(currentTicket.replies)
        ? [...currentTicket.replies]
        : [];

      replies.push(reply);

      const activityHistory = Array.isArray(currentTicket.activityHistory)
        ? [...currentTicket.activityHistory]
        : [];

      activityHistory.push(
        createActivity({
          action: "TICKET_REPLY_ADDED",
          description: `Reply added by ${req.user.email}`,
          newValue: {
            replyId: reply.replyId
          },
          performedBy: req.user.email
        })
      );

      const updatedTicket = {
        ...currentTicket,
        version: getTicketVersion(currentTicket) + 1,
        replies,
        activityHistory
      };

      // Only the first staff reply counts as the first response.
      const isStaffReply =
        req.user.role === "ADMIN" ||
        req.user.role === "SUPPORT_ENGINEER";

      if (isStaffReply && !currentTicket.firstResponseAt) {
        updatedTicket.firstResponseAt = now;
        updatedTicket.firstResponseBy = req.user.email;
      }

      // The first response removes the response-warning event from the sparse index.
      const nextSlaActionAt = getNextSlaActionAt(updatedTicket);
      if (nextSlaActionAt) {
        updatedTicket.openSlaPk = "ACTIVE";
        updatedTicket.nextDeadlineAt = nextSlaActionAt;
      } else {
        delete updatedTicket.openSlaPk;
        delete updatedTicket.nextDeadlineAt;
      }

      await dynamoDB.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: updatedTicket,
          ...buildTicketWriteCondition(currentTicket)
        })
      );

      // Notify the other participant.
      if (isStaffReply) {
        if (currentTicket.createdByUserId !== req.user.id) {
          await safeCreateNotification({
            userId: currentTicket.createdByUserId,
            ticketId,
            type: "TICKET_REPLY",
            title: "New reply on your ticket",
            message: `A support representative replied to ticket #${ticketId}.`
          });
        }
      } else if (currentTicket.assignedTo) {
        const assignedEngineer = await findActiveSupportEngineer(
          currentTicket.assignedTo
        );

        if (assignedEngineer) {
          await safeCreateNotification({
            userId: assignedEngineer.userId,
            ticketId,
            type: "TICKET_REPLY",
            title: "New employee reply",
            message: `The requester replied to ticket #${ticketId}.`
          });
        }
      }

      res.status(201).json({
        success: true,
        message: "Reply added successfully",
        data: reply
      });

    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// GET TICKET BY ID
// --------------------------------------------------

app.get(
  "/api/tickets/:id",
  authenticateToken,
  async (req, res, next) => {
    try {
      const ticketId = Number(req.params.id);

      if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket ID"
        });
      }

      const result = await dynamoDB.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: ticketId }
        })
      );

      if (!result.Item || !isTicketRecord(result.Item)) {
        return res.status(404).json({
          success: false,
          message: "Ticket not found"
        });
      }

      if (!canAccessTicket(req.user, result.Item)) {
        return denyTicketAccess(res);
      }

      res.status(200).json({
        success: true,
        data: getTicketWithSla(result.Item)
      });

    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// CREATE A NEW TICKET
// --------------------------------------------------

app.post(
  "/api/tickets",
  authenticateToken,
  authorizeRoles("ADMIN", "SUPPORT_ENGINEER", "EMPLOYEE"),
  async (req, res, next) => {
    try {
      const {
        title,
        department,
        priority,
        description,
        requestedForEmail
      } = req.body ?? {};

      if (
        typeof title !== "string" || !title.trim() ||
        typeof department !== "string" || !department.trim() ||
        typeof description !== "string" || !description.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Title, department and description are required"
        });
      }

      if (
        title.length > 100 ||
        department.length > 50 ||
        description.length > 1000
      ) {
        return res.status(400).json({
          success: false,
          message: "One or more fields exceed the allowed length"
        });
      }

      const selectedPriority = priority ?? "Medium";

      if (!validPriorities.includes(selectedPriority)) {
        return res.status(400).json({
          success: false,
          message: "Invalid priority"
        });
      }

      const isStaffCreator = req.user.role === "ADMIN" || req.user.role === "SUPPORT_ENGINEER";
      let requester = req.user;
      if (isStaffCreator) {
        const normalizedRequesterEmail = typeof requestedForEmail === "string" ? requestedForEmail.trim().toLowerCase() : "";
        if (!normalizedRequesterEmail || !/^[^\s@]+@[^\s@]+\\.[^\s@]+$/.test(normalizedRequesterEmail)) {
          return res.status(400).json({ success: false, message: "A valid employee email is required when staff create a ticket on someone’s behalf." });
        }
        requester = await findUserByEmail(normalizedRequesterEmail);
        if (!requester || requester.role !== "EMPLOYEE" || Number(requester.is_active) !== 1) {
          return res.status(404).json({ success: false, message: "An active employee account with that email was not found." });
        }
      } else if (requestedForEmail !== undefined) {
        return res.status(403).json({ success: false, message: "Employees can only create tickets for their own account." });
      }

      const ticketId = Date.now();
      const createdAt = new Date().toISOString();
      const slaDeadlines = calculateSlaDeadlines(
        selectedPriority,
        createdAt
      );
      const creationActivity = createActivity({
        action: "TICKET_CREATED",
        description: isStaffCreator ? `Ticket created on behalf of ${requester.email}` : "Ticket was created",
        newValue: {
          title: title.trim(),
          priority: selectedPriority,
          status: "Open"
        },
        performedBy: req.user.email
      });

      const newTicket = {
        id: ticketId,
        recordType: "TICKET",
        version: 1,
        createdAt,
        ...slaDeadlines,
        openSlaPk: "ACTIVE",
        title: title.trim(),

        // Identity is derived from the authenticated user.
        // Never trust employee or owner values from the request.
        employee: requester.name,
        employeeEmail: requester.email,
        createdByUserId: req.user.id,
        createdByEmail: req.user.email,
        requestedForUserId: requester.userId,
        requestedForEmail: requester.email,
        creationSource: isStaffCreator ? "STAFF_ON_BEHALF" : "EMPLOYEE_PORTAL",

        department: department.trim(),
        priority: selectedPriority,
        status: "Open",
        description: description.trim(),
        date: new Date().toISOString().slice(0, 10),

        assignedTo: null,
        assignedAt: null,
        assignmentStatus: "Unassigned",

        activityHistory: [creationActivity]
      };
      newTicket.nextDeadlineAt = getNextSlaActionAt(newTicket);

      await dynamoDB.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: newTicket,
          ConditionExpression: "attribute_not_exists(id)"
        })
      );

      await notifyActiveStaff({
        ticket: newTicket,
        type: "TICKET_CREATED",
        title: "New ticket created",
        message: `${newTicket.employee} has a new ticket #${newTicket.id}: ${newTicket.title}`
      });

      // Correlation runs after the ticket is persisted and must never delay or
      // roll back ticket creation. Failures are logged for operational review.
      void evaluateTicketForIncident(newTicket).catch((error) => {
        console.error("Incident correlation failed after ticket creation:", error);
      });

      if (isStaffCreator) {
        await safeCreateNotification({
          userId: requester.userId,
          ticketId,
          type: "TICKET_CREATED_ON_BEHALF",
          title: "A support ticket was created for you",
          message: `${req.user.name} created ticket #${ticketId} for you: ${newTicket.title}`
        });
      }

      res.status(201).json({
        success: true,
        message: isStaffCreator ? "Ticket created on behalf of employee" : "Ticket created successfully",
        data: {
          ...newTicket,
          slaStatus: getSlaStatus(newTicket)
        }
      });

    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// UPDATE AN EXISTING TICKET
// --------------------------------------------------

app.put(
  "/api/tickets/:id",
  authenticateToken,
  authorizeRoles("ADMIN", "SUPPORT_ENGINEER"),
  async (req, res, next) => {
    try {
      const ticketId = Number(req.params.id);

      if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket ID"
        });
      }

      const updates = req.body;

      if (
        !updates ||
        typeof updates !== "object" ||
        Array.isArray(updates) ||
        Object.keys(updates).length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Provide at least one field to update"
        });
      }

      // Admin can update ticket details.
      // Support engineers can update only priority and status.
      const allowedFields = req.user.role === "ADMIN"
        ? ["title", "department", "priority", "status", "description"]
        : ["priority", "status"];

      const invalidField = Object.keys(updates).find(
        field => !allowedFields.includes(field)
      );

      if (invalidField) {
        return res.status(400).json({
          success: false,
          message: `Field '${invalidField}' cannot be updated`
        });
      }

      const result = await dynamoDB.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: ticketId }
        })
      );

      if (!result.Item || !isTicketRecord(result.Item)) {
        return res.status(404).json({
          success: false,
          message: "Ticket not found"
        });
      }

      const currentTicket = result.Item;

      // A support engineer can update only assigned tickets.
      if (!canAccessTicket(req.user, currentTicket)) {
        return denyTicketAccess(res);
      }

      const stringLimits = {
        title: 100,
        department: 50,
        description: 1000
      };

      for (const [field, maxLength] of Object.entries(stringLimits)) {
        if (
          field in updates &&
          (
            typeof updates[field] !== "string" ||
            !updates[field].trim() ||
            updates[field].length > maxLength
          )
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${field}`
          });
        }
      }

      if (
        "priority" in updates &&
        !validPriorities.includes(updates.priority)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid priority"
        });
      }

      if (
        "status" in updates &&
        !validStatuses.includes(updates.status)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid status"
        });
      }

      const normalizedUpdates = { ...updates };

      for (const field of Object.keys(stringLimits)) {
        if (field in normalizedUpdates) {
          normalizedUpdates[field] = normalizedUpdates[field].trim();
        }
      }

      const updatedTicket = {
        ...currentTicket,
        ...normalizedUpdates,
        version: getTicketVersion(currentTicket) + 1
      };

      // --------------------------------------------------
      // PAUSE / RESUME SLA CLOCK FOR WAITING-FOR-USER STATUS
      // Deadlines are shifted once on resume. The UI and API therefore use
      // the same persisted UTC deadlines without subtracting pause time twice.
      // --------------------------------------------------
      const statusChangedForSla =
        normalizedUpdates.status !== undefined &&
        normalizedUpdates.status !== currentTicket.status;

      if (statusChangedForSla) {
        const transitionAt = new Date().toISOString();
        if (
          normalizedUpdates.status === "Waiting for User" &&
          currentTicket.status !== "Waiting for User"
        ) {
          updatedTicket.slaPausedAt = transitionAt;
        } else if (
          currentTicket.status === "Waiting for User" &&
          normalizedUpdates.status !== "Waiting for User" &&
          currentTicket.slaPausedAt
        ) {
          const pausedAtMs = new Date(currentTicket.slaPausedAt).getTime();
          const resumedAtMs = new Date(transitionAt).getTime();
          const pauseDurationMs = Math.max(0, resumedAtMs - pausedAtMs);
          for (const deadlineField of ["slaResponseDueAt", "slaResolutionDueAt"]) {
            if (updatedTicket[deadlineField]) {
              const deadlineMs = new Date(updatedTicket[deadlineField]).getTime();
              if (Number.isFinite(deadlineMs)) {
                updatedTicket[deadlineField] = new Date(deadlineMs + pauseDurationMs).toISOString();
              }
            }
          }
          updatedTicket.slaPausedTotalMs =
            Number(currentTicket.slaPausedTotalMs || 0) + pauseDurationMs;
          updatedTicket.slaLastResumedAt = transitionAt;
          updatedTicket.slaPausedAt = null;
        }
      }

      // --------------------------------------------------
      // UPDATE SLA WHEN TICKET PRIORITY CHANGES
      // --------------------------------------------------

      const priorityChanged =
  normalizedUpdates.priority !== undefined &&
  normalizedUpdates.priority !== currentTicket.priority;

let slaChangeDetails = null;

if (priorityChanged) {
  // A changed priority creates a new SLA deadline calculation. Reset warning
  // and escalation markers so the new policy is evaluated independently.
  delete updatedTicket.slaResponseWarnedAt;
  delete updatedTicket.slaResolutionWarnedAt;
  delete updatedTicket.slaBreachLevel;
  delete updatedTicket.slaEscalatedAt;
  const slaSourceTicket = getTicketWithSla(currentTicket);

  if (slaSourceTicket.createdAt) {
    // Persist the best available historical creation timestamp for legacy
    // records when their priority is changed.
    updatedTicket.createdAt = slaSourceTicket.createdAt;

    const recalculatedSla = calculateSlaDeadlines(
      normalizedUpdates.priority,
      slaSourceTicket.createdAt
    );
    const accumulatedPauseMs = Number(currentTicket.slaPausedTotalMs || 0);
    if (accumulatedPauseMs > 0) {
      recalculatedSla.slaResponseDueAt = new Date(
        new Date(recalculatedSla.slaResponseDueAt).getTime() + accumulatedPauseMs
      ).toISOString();
      recalculatedSla.slaResolutionDueAt = new Date(
        new Date(recalculatedSla.slaResolutionDueAt).getTime() + accumulatedPauseMs
      ).toISOString();
    }

  const oldResponseDeadline = currentTicket.slaResponseDueAt ?? null;
  const oldResolutionDeadline = currentTicket.slaResolutionDueAt ?? null;

  // Preserve the response deadline if a staff response already exists.
  if (!currentTicket.firstResponseAt) {
    updatedTicket.slaResponseDueAt =
      recalculatedSla.slaResponseDueAt;
  }

  // Preserve the resolution deadline for already-resolved tickets.
  if (currentTicket.status !== "Resolved") {
    updatedTicket.slaResolutionDueAt =
      recalculatedSla.slaResolutionDueAt;
  }

  updatedTicket.slaPolicy = recalculatedSla.slaPolicy;
  updatedTicket.slaPolicyUpdatedAt = new Date().toISOString();

  slaChangeDetails = {
    oldResponseDeadline,
    newResponseDeadline: updatedTicket.slaResponseDueAt ?? oldResponseDeadline,
    oldResolutionDeadline,
    newResolutionDeadline: updatedTicket.slaResolutionDueAt ?? oldResolutionDeadline
  };
  }
}

      const activityHistory = Array.isArray(currentTicket.activityHistory)
        ? [...currentTicket.activityHistory]
        : [];

      for (const field of Object.keys(normalizedUpdates)) {
        const oldValue = currentTicket[field] ?? null;
        const newValue = normalizedUpdates[field];

        if (oldValue === newValue) {
          continue;
        }

        let action = "TICKET_UPDATED";
        let description = `${field} was updated`;

        if (field === "status") {
          action = "STATUS_CHANGED";
          description = `Status changed from ${oldValue} to ${newValue}`;
        } else if (field === "priority") {
          action = "PRIORITY_CHANGED";
          description = `Priority changed from ${oldValue} to ${newValue}`;
        } else {
          description = `${field} changed`;
        }

        activityHistory.push(
          createActivity({
            action,
            description,
            oldValue,
            newValue,
            performedBy: req.user.email
          })
        );
      }
      if (slaChangeDetails) {
  activityHistory.push(
    createActivity({
      action: "SLA_POLICY_UPDATED",
      description: `SLA deadlines recalculated after priority changed to ${normalizedUpdates.priority}`,
      oldValue: {
        responseDueAt: slaChangeDetails.oldResponseDeadline,
        resolutionDueAt: slaChangeDetails.oldResolutionDeadline
      },
      newValue: {
        responseDueAt: slaChangeDetails.newResponseDeadline,
        resolutionDueAt: slaChangeDetails.newResolutionDeadline,
        policy: updatedTicket.slaPolicy
      },
      performedBy: req.user.email
    })
  );
}
// --------------------------------------------------
// TRACK TICKET RESOLUTION AND REOPENING
// --------------------------------------------------

const statusChanged =
  normalizedUpdates.status !== undefined &&
  normalizedUpdates.status !== currentTicket.status;

if (statusChanged) {
  const now = new Date().toISOString();

  const resolutionHistory = Array.isArray(currentTicket.resolutionHistory)
    ? [...currentTicket.resolutionHistory]
    : [];

  // Ticket is being resolved.
  if (normalizedUpdates.status === "Resolved") {
    updatedTicket.resolvedAt = now;
    updatedTicket.resolvedBy = req.user.email;

    resolutionHistory.push({
      resolvedAt: now,
      resolvedBy: req.user.email,
      reopenedAt: null,
      reopenedBy: null
    });
  }

  // Previously resolved ticket is being reopened.
  if (
    currentTicket.status === "Resolved" &&
    normalizedUpdates.status !== "Resolved"
  ) {
    const lastResolution = resolutionHistory.length - 1;

    if (lastResolution >= 0) {
      resolutionHistory[lastResolution] = {
        ...resolutionHistory[lastResolution],
        reopenedAt: now,
        reopenedBy: req.user.email
      };
    }

    updatedTicket.resolvedAt = null;
    updatedTicket.resolvedBy = null;
  }

  updatedTicket.resolutionHistory = resolutionHistory;
}

updatedTicket.activityHistory = activityHistory;

      // Maintain the sparse SLA scheduler index on every ticket status/deadline update.
      const nextSlaActionAt = getNextSlaActionAt(updatedTicket);
      if (nextSlaActionAt) {
        updatedTicket.openSlaPk = "ACTIVE";
        updatedTicket.nextDeadlineAt = nextSlaActionAt;
      } else {
        delete updatedTicket.openSlaPk;
        delete updatedTicket.nextDeadlineAt;
      }

      await dynamoDB.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: updatedTicket,
          ...buildTicketWriteCondition(currentTicket)
        })
      );

      const requesterId = currentTicket.createdByUserId;
      if (requesterId && requesterId !== req.user.id) {
        if (normalizedUpdates.status !== undefined && normalizedUpdates.status !== currentTicket.status) {
          await safeCreateNotification({
            userId: requesterId, ticketId,
            type: normalizedUpdates.status === "Resolved" ? "TICKET_RESOLVED" : "STATUS_CHANGED",
            title: normalizedUpdates.status === "Resolved" ? "Your ticket was resolved" : "Ticket status updated",
            message: `Ticket #${ticketId} "${currentTicket.title}" status changed from ${currentTicket.status} to ${normalizedUpdates.status}.`
          });
        }
        if (normalizedUpdates.priority !== undefined && normalizedUpdates.priority !== currentTicket.priority) {
          await safeCreateNotification({
            userId: requesterId, ticketId, type: "PRIORITY_CHANGED",
            title: "Ticket priority updated",
            message: `Ticket #${ticketId} "${currentTicket.title}" priority changed from ${currentTicket.priority} to ${normalizedUpdates.priority}.`
          });
        }
      }

      res.status(200).json({
        success: true,
        message: "Ticket updated successfully",
        data: updatedTicket
      });

    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// ASSIGN OR REASSIGN A TICKET (ADMIN ONLY)
// --------------------------------------------------

app.put(
  "/api/tickets/:id/assign",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const ticketId = Number(req.params.id);
      const { assignedTo } = req.body ?? {};

      if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket ID"
        });
      }

      if (
        typeof assignedTo !== "string" ||
        !assignedTo.trim() ||
        assignedTo.trim().length > 120
      ) {
        return res.status(400).json({
          success: false,
          message: "A valid support engineer identifier is required"
        });
      }

      const result = await dynamoDB.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: ticketId }
        })
      );

      if (!result.Item || !isTicketRecord(result.Item)) {
        return res.status(404).json({
          success: false,
          message: "Ticket not found"
        });
      }

      const currentTicket = result.Item;
      const normalizedAssignedEmail = assignedTo.trim().toLowerCase();

      // Only assign tickets to active support engineers.
      const supportEngineer = await findActiveSupportEngineer(
        normalizedAssignedEmail
      );

      if (!supportEngineer) {
        return res.status(400).json({
          success: false,
          message: "The selected active support engineer does not exist."
        });
      }

      const previousEngineer = currentTicket.assignedTo ?? null;
      const newEngineer = supportEngineer.email;
      const isReassignment = Boolean(previousEngineer);

      const activity = createActivity({
        action: isReassignment ? "TICKET_REASSIGNED" : "TICKET_ASSIGNED",
        description: isReassignment
          ? `Ticket reassigned from ${previousEngineer} to ${newEngineer}`
          : `Ticket assigned to ${newEngineer}`,
        oldValue: previousEngineer,
        newValue: newEngineer,
        performedBy: req.user.email
      });

      const activityHistory = Array.isArray(currentTicket.activityHistory)
        ? [...currentTicket.activityHistory]
        : [];

      activityHistory.push(activity);

      const updatedTicket = {
        ...currentTicket,
        version: getTicketVersion(currentTicket) + 1,
        assignedTo: newEngineer,
        assignedAt: new Date().toISOString(),
        assignmentStatus: "Assigned",
        activityHistory
      };
      const nextSlaActionAt = getNextSlaActionAt(updatedTicket);
      if (nextSlaActionAt) {
        updatedTicket.openSlaPk = "ACTIVE";
        updatedTicket.nextDeadlineAt = nextSlaActionAt;
      } else {
        delete updatedTicket.openSlaPk;
        delete updatedTicket.nextDeadlineAt;
      }

      await dynamoDB.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: updatedTicket,
          ...buildTicketWriteCondition(currentTicket)
        })
      );

      if (String(currentTicket.assignedTo || "").toLowerCase() !== supportEngineer.email.toLowerCase()) {
        await safeCreateNotification({
          userId: supportEngineer.userId, ticketId,
          type: isReassignment ? "TICKET_REASSIGNED" : "TICKET_ASSIGNED",
          title: isReassignment ? "Ticket reassigned to you" : "New ticket assigned to you",
          message: `Ticket #${ticketId} "${currentTicket.title}" has been assigned to you.`
        });
      }

      res.status(200).json({
        success: true,
        message: isReassignment
          ? "Ticket reassigned successfully"
          : "Ticket assigned successfully",
        data: updatedTicket
      });

    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// DELETE AN EXISTING TICKET (ADMIN ONLY)
// --------------------------------------------------

app.delete(
  "/api/tickets/:id",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const ticketId = Number(req.params.id);

      if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket ID"
        });
      }

      const result = await dynamoDB.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: ticketId }
        })
      );

      if (!result.Item || !isTicketRecord(result.Item)) {
        return res.status(404).json({
          success: false,
          message: "Ticket not found"
        });
      }

      await dynamoDB.send(
        new DeleteCommand({
          TableName: TABLE_NAME,
          Key: { id: ticketId },
          ...buildTicketWriteCondition(result.Item)
        })
      );

      res.status(200).json({
        success: true,
        message: "Ticket deleted successfully",
        data: result.Item
      });

    } catch (error) {
      next(error);
    }
  }
);
// --------------------------------------------------
// NOTIFICATION APIs
// --------------------------------------------------

// GET USER NOTIFICATIONS
app.get("/api/notifications", authenticateToken, async (req, res, next) => {
  try {
    const result = await getNotificationsByUserId(req.user.id);

    res.status(200).json({
      success: true,
      count: result.notifications.length,
      unreadCount: result.unreadCount,
      data: result.notifications
    });
  } catch (error) {
    next(error);
  }
});

// MARK ONE NOTIFICATION AS READ
app.patch(
  "/api/notifications/:id/read",
  authenticateToken,
  async (req, res, next) => {
    try {
      const updated = await markNotificationAsRead(
        req.params.id,
        req.user.id
      );

      if (!updated) {
        return res.status(404).json({
          success: false,
          message: "Notification not found"
        });
      }

      return res.json({
        success: true,
        message: "Notification marked as read"
      });
    } catch (error) {
      next(error);
    }
  }
);

// MARK ALL NOTIFICATIONS AS READ
app.patch(
  "/api/notifications/read-all",
  authenticateToken,
  async (req, res, next) => {
    try {
      const updatedCount = await markAllNotificationsAsRead(req.user.id);

      return res.json({
        success: true,
        message: "All notifications marked as read",
        updatedCount
      });
    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// RESOLVEBOT AI CHAT API
// --------------------------------------------------

app.use("/api/chat", createChatRouter({ authenticateToken }));

// --------------------------------------------------
// HANDLE INVALID ROUTES
// --------------------------------------------------

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found"
  });
});

// --------------------------------------------------
// GLOBAL ERROR HANDLER
// --------------------------------------------------

app.use((err, req, res, next) => {
  if (err?.name === "ConditionalCheckFailedException") {
    return res.status(409).json({
      success: false,
      message:
        "This ticket was changed by another user or no longer exists. Refresh the ticket and try again."
    });
  }

  console.error("Backend error:", err);

  res.status(500).json({
    success: false,
    message: "Internal server error"
  });
});

// --------------------------------------------------
// EXPORT EXPRESS APP
// --------------------------------------------------

export default app;

// --------------------------------------------------
// START SERVER ONLY WHEN RUN DIRECTLY
// --------------------------------------------------

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  app.listen(PORT, () => {
    console.log(`Helpdesk backend running on port ${PORT}`);
    console.log(`DynamoDB table: ${TABLE_NAME}`);
    console.log(`AWS region: ${process.env.AWS_REGION}`);
  });
}