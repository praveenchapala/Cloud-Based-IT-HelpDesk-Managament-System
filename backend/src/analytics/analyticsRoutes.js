import express from "express";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDB, TABLE_NAME } from "../dynamodb.js";
import {
  getDateRange,
  getFirstResolutionAt,
  getTicketCreatedAt,
  isTicketRecord,
  summarizeTickets,
  summarizeEmployeeTickets
} from "./analyticsMetrics.js";

const ACTIVE_TICKET_STATUSES = new Set(["Open", "In Progress", "Waiting for User"]);
const TERMINAL_INCIDENT_STATUSES = new Set(["RESOLVED", "CLOSED", "DISMISSED"]);
const VALID_PRIORITIES = new Set(["Low", "Medium", "High", "Critical"]);

async function scanAllRecords() {
  const records = [];
  let lastEvaluatedKey;
  do {
    const result = await dynamoDB.send(new ScanCommand({
      TableName: TABLE_NAME,
      ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {})
    }));
    records.push(...(result.Items || []));
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);
  return records;
}

function timestamp(value) {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function matchesCohort(record, filters, dateField = "createdAt") {
  const dateValue = dateField === "ticketCreatedAt"
    ? getTicketCreatedAt(record)
    : record?.[dateField];
  const time = timestamp(dateValue);
  const range = getDateRange(filters.from, filters.to);
  if (range.start !== null && (time === null || time < range.start)) return false;
  if (range.endExclusive !== null && (time === null || time >= range.endExclusive)) return false;
  return true;
}

function buildTrend(tickets, filters) {
  const counts = new Map();
  for (const ticket of tickets) {
    const createdAt = getTicketCreatedAt(ticket);
    const time = timestamp(createdAt);
    if (time === null) continue;
    const day = new Date(time).toISOString().slice(0, 10);
    counts.set(day, (counts.get(day) || 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
}

function countBy(records, field, fallback = "Unknown") {
  const counts = {};
  for (const record of records) {
    const key = typeof record?.[field] === "string" && record[field].trim()
      ? record[field].trim()
      : fallback;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function filterTickets(records, filters) {
  return records.filter(isTicketRecord).filter((ticket) => {
    if (!matchesCohort(ticket, filters, "ticketCreatedAt")) return false;
    if (filters.department && ticket.department !== filters.department) return false;
    if (filters.priority && ticket.priority !== filters.priority) return false;
    return true;
  });
}

function filterCreatedRecords(records, filters) {
  return records.filter((record) => matchesCohort(record, filters, "createdAt"));
}

function averageDuration(values) {
  const valid = values.filter((value) => value !== null && Number.isFinite(value));
  return valid.length
    ? Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length)
    : null;
}

function buildEngineerWorkload(engineers, tickets) {
  return engineers.map((engineer) => {
    const email = String(engineer.email || "").trim().toLowerCase();
    const assigned = email
      ? tickets.filter((ticket) => String(ticket.assignedTo || "").trim().toLowerCase() === email)
      : [];
    const activeTickets = assigned.filter((ticket) => ACTIVE_TICKET_STATUSES.has(ticket.status)).length;
    const capacityValue = Number(engineer.maxActiveTickets);
    const capacity = Number.isFinite(capacityValue) && capacityValue > 0 ? capacityValue : null;
    return {
      userId: engineer.userId || engineer.sourceId || null,
      name: engineer.name || engineer.email || "Support engineer",
      availabilityStatus: engineer.availabilityStatus || "UNKNOWN",
      capacity,
      activeTickets,
      resolvedTickets: assigned.filter((ticket) => ticket.status === "Resolved").length,
      totalAssigned: assigned.length,
      averageFirstResponseMs: averageDuration(assigned.map((ticket) => {
        const created = timestamp(getTicketCreatedAt(ticket));
        const response = timestamp(ticket.firstResponseAt);
        return created !== null && response !== null && response >= created ? response - created : null;
      })),
      averageFirstResolutionMs: averageDuration(assigned.map((ticket) => {
        const created = timestamp(getTicketCreatedAt(ticket));
        const resolved = timestamp(getFirstResolutionAt(ticket));
        return created !== null && resolved !== null && resolved >= created ? resolved - created : null;
      })),
      utilizationRate: capacity ? Number(((activeTickets / capacity) * 100).toFixed(1)) : null
    };
  }).sort((a, b) => b.activeTickets - a.activeTickets);
}

function currentSlaStatus(ticket, deadlineField, completionAt, durationField, now) {
  const deadline = timestamp(ticket?.[deadlineField]);
  if (deadline === null) return "NO_SLA";

  const completed = timestamp(completionAt);
  if (completed !== null) return completed <= deadline ? "MET" : "BREACHED";

  const pausedAt = ticket.status === "Waiting for User"
    ? timestamp(ticket.slaPausedAt)
    : null;
  const effectiveNow = pausedAt ?? now;
  const remaining = deadline - effectiveNow;
  if (remaining < 0) return "BREACHED";

  const allowedMinutes = Number(ticket?.slaPolicy?.[durationField]);
  if (Number.isFinite(allowedMinutes) && allowedMinutes > 0 &&
      remaining <= allowedMinutes * 60 * 1000 * 0.25) {
    return "AT_RISK";
  }
  return "ON_TRACK";
}

function buildCurrentSlaSummary(tickets) {
  const overall = { ON_TRACK: 0, AT_RISK: 0, BREACHED: 0, PAUSED: 0, NO_SLA: 0 };
  const response = { MET: 0, BREACHED: 0, AT_RISK: 0, ON_TRACK: 0, NO_SLA: 0 };
  const resolution = { MET: 0, BREACHED: 0, AT_RISK: 0, ON_TRACK: 0, NO_SLA: 0 };
  const now = Date.now();

  for (const ticket of tickets) {
    const responseStatus = currentSlaStatus(
      ticket, "slaResponseDueAt", ticket.firstResponseAt, "responseMinutes", now
    );
    const firstResolution = Array.isArray(ticket.resolutionHistory)
      ? ticket.resolutionHistory.find((entry) => timestamp(entry?.resolvedAt) !== null)?.resolvedAt
      : null;
    const resolutionStatus = currentSlaStatus(
      ticket, "slaResolutionDueAt",
      firstResolution || ticket.resolvedAt,
      "resolutionMinutes", now
    );
    response[responseStatus]++;
    resolution[resolutionStatus]++;

    let status = "ON_TRACK";
    if (ticket.status === "Waiting for User" && ticket.slaPausedAt) {
      status = "PAUSED";
    } else if (responseStatus === "BREACHED" || resolutionStatus === "BREACHED") {
      status = "BREACHED";
    } else if (responseStatus === "AT_RISK" || resolutionStatus === "AT_RISK") {
      status = "AT_RISK";
    } else if (responseStatus === "NO_SLA" || resolutionStatus === "NO_SLA") {
      status = "NO_SLA";
    } else if (responseStatus === "MET" && resolutionStatus === "MET") {
      status = "MET";
    }
    if (status === "MET") continue;
    overall[status] = (overall[status] || 0) + 1;
  }

  return {
    overall,
    response,
    resolution,
    atRisk: overall.AT_RISK,
    breached: overall.BREACHED,
    paused: overall.PAUSED
  };
}

function validateFilters(query) {
  const { from, to, department, priority } = query;
  if (from !== undefined && typeof from !== "string") return "from must use YYYY-MM-DD.";
  if (to !== undefined && typeof to !== "string") return "to must use YYYY-MM-DD.";
  if (department !== undefined && (typeof department !== "string" || !department.trim() || department.length > 100)) {
    return "Invalid department filter.";
  }
  if (priority !== undefined && (typeof priority !== "string" || !VALID_PRIORITIES.has(priority))) {
    return "Invalid priority filter.";
  }
  try {
    getDateRange(from, to);
  } catch (error) {
    return error.message;
  }
  return null;
}

export function createAnalyticsRouter({ authenticateToken, authorizeRoles }) {
  const router = express.Router();


  router.get("/me", authenticateToken, authorizeRoles("EMPLOYEE"), async (req, res, next) => {
    try {
      const validationError = validateFilters(req.query);
      if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
      }

      const records = await scanAllRecords();
      const employeeId = String(req.user.id || "");
      const employeeEmail = String(req.user.email || "").trim().toLowerCase();
      const ownedTickets = records.filter((ticket) => {
        if (!isTicketRecord(ticket)) return false;
        // Match the employee ticket-access policy: use the stable owner ID
        // when present; use verified account email for older records.
        if (ticket.createdByUserId) {
          return String(ticket.createdByUserId) === employeeId;
        }
        return Boolean(
          employeeEmail &&
          typeof ticket.createdByEmail === "string" &&
          ticket.createdByEmail.trim().toLowerCase() === employeeEmail
        );
      });

      const range = getDateRange(req.query.from, req.query.to);
      const hasDateFilter = Boolean(req.query.from || req.query.to);
      const selectedTickets = ownedTickets.filter((ticket) => {
        if (!hasDateFilter) return true;
        const createdAt = timestamp(getTicketCreatedAt(ticket));
        return createdAt !== null &&
          (range.start === null || createdAt >= range.start) &&
          (range.endExclusive === null || createdAt < range.endExclusive);
      });

      return res.status(200).json({
        success: true,
        generatedAt: new Date().toISOString(),
        timezone: "UTC",
        filters: { from: req.query.from || null, to: req.query.to || null },
        data: summarizeEmployeeTickets(selectedTickets)
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get("/overview", authenticateToken, authorizeRoles("ADMIN"), async (req, res, next) => {
    try {
      const validationError = validateFilters(req.query);
      if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
      }

      const filters = {
        from: req.query.from,
        to: req.query.to,
        department: req.query.department?.trim(),
        priority: req.query.priority
      };
      const records = await scanAllRecords();
      const tickets = filterTickets(records, filters);
      const ticketSummary = summarizeTickets(tickets, {});
      const allIncidents = records.filter((item) => item?.recordType === "INCIDENT");
      const incidents = filterCreatedRecords(allIncidents, filters);
      const allAppointments = records.filter((item) => item?.recordType === "APPOINTMENT");
      const appointments = filterCreatedRecords(allAppointments, filters);
      const engineers = records.filter((item) =>
        item?.recordType === "USER" && item.role === "SUPPORT_ENGINEER"
      );

      const resolved = tickets.filter((ticket) => ticket.status === "Resolved").length;
      const active = tickets.filter((ticket) => ACTIVE_TICKET_STATUSES.has(ticket.status)).length;
      const incidentStatusCounts = countBy(incidents, "status");
      const incidentSeverityCounts = countBy(incidents, "severity");
      const appointmentStatusCounts = countBy(appointments, "status");
      const appointmentModeCounts = countBy(appointments, "mode");
      const workload = buildEngineerWorkload(engineers, tickets);

      const appointmentDurations = appointments
        .map((item) => {
          const start = timestamp(item.scheduledStart);
          const end = timestamp(item.scheduledEnd);
          return start !== null && end !== null && end >= start ? end - start : null;
        })
        .filter((value) => value !== null);

      return res.status(200).json({
        success: true,
        generatedAt: new Date().toISOString(),
        timezone: "UTC",
        filters: {
          from: filters.from || null,
          to: filters.to || null,
          department: filters.department || null,
          priority: filters.priority || null
        },
        data: {
          tickets: {
            ...ticketSummary,
            resolved,
            active,
            resolutionRate: ticketSummary.total
              ? Number(((resolved / ticketSummary.total) * 100).toFixed(1))
              : 0,
            trend: buildTrend(tickets, filters),
            currentSla: buildCurrentSlaSummary(tickets)
          },
          incidents: {
            total: incidents.length,
            active: incidents.filter((item) => !TERMINAL_INCIDENT_STATUSES.has(String(item.status || "").toUpperCase())).length,
            statusCounts: incidentStatusCounts,
            severityCounts: incidentSeverityCounts,
            affectedTickets: incidents.reduce((sum, item) => sum + (Number(item.affectedTicketCount) || 0), 0)
          },
          appointments: {
            total: appointments.length,
            statusCounts: appointmentStatusCounts,
            modeCounts: appointmentModeCounts,
            categoryCounts: countBy(appointments, "category"),
            remote: appointments.filter((item) => item.mode === "REMOTE").length,
            inPerson: appointments.filter((item) => item.mode === "IN_PERSON").length,
            averageDurationMs: appointmentDurations.length
              ? Math.round(appointmentDurations.reduce((sum, value) => sum + value, 0) / appointmentDurations.length)
              : null
          },
          engineers: {
            total: engineers.length,
            workload
          }
        }
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
