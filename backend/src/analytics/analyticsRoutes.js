import express from "express";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDB, TABLE_NAME } from "../dynamodb.js";
import { isTicketRecord, summarizeTickets } from "./analyticsMetrics.js";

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

function applyCommonFilters(records, filters) {
  const ticketSummary = summarizeTickets(records, filters);
  const tickets = records.filter(isTicketRecord).filter((ticket) => {
    const created = ticket.createdAt || (ticket.date ? `${ticket.date}T00:00:00.000Z` : null);
    if (filters.from && (!created || created < `${filters.from}T00:00:00.000Z`)) return false;
    if (filters.to && (!created || created >= new Date(new Date(`${filters.to}T00:00:00.000Z`).getTime() + 86400000).toISOString())) return false;
    if (filters.department && ticket.department !== filters.department) return false;
    if (filters.priority && ticket.priority !== filters.priority) return false;
    return true;
  });
  return { ticketSummary, tickets };
}

export function createAnalyticsRouter({ authenticateToken, authorizeRoles }) {
  const router = express.Router();

  router.get("/overview", authenticateToken, authorizeRoles("ADMIN"), async (req, res, next) => {
    try {
      const { from, to, department, priority } = req.query;
      if (from && !/^\\d{4}-\\d{2}-\\d{2}$/.test(from)) return res.status(400).json({ success: false, message: "from must use YYYY-MM-DD." });
      if (to && !/^\\d{4}-\\d{2}-\\d{2}$/.test(to)) return res.status(400).json({ success: false, message: "to must use YYYY-MM-DD." });
      if (department && (typeof department !== "string" || department.length > 100)) return res.status(400).json({ success: false, message: "Invalid department filter." });
      if (priority && !["Low", "Medium", "High", "Critical"].includes(priority)) return res.status(400).json({ success: false, message: "Invalid priority filter." });

      const records = await scanAllRecords();
      const { ticketSummary, tickets } = applyCommonFilters(records, { from, to, department, priority });
      const incidents = records.filter((item) => item.recordType === "INCIDENT");
      const appointments = records.filter((item) => item.recordType === "APPOINTMENT");
      const engineers = records.filter((item) => item.recordType === "USER" && item.role === "SUPPORT_ENGINEER");
      const activeStatuses = new Set(["Open", "In Progress", "Waiting for User"]);
      const resolved = tickets.filter((ticket) => ticket.status === "Resolved").length;
      const incidentStatusCounts = {};
      const incidentSeverityCounts = {};
      for (const incident of incidents) {
        incidentStatusCounts[incident.status || "Unknown"] = (incidentStatusCounts[incident.status || "Unknown"] || 0) + 1;
        incidentSeverityCounts[incident.severity || "Unknown"] = (incidentSeverityCounts[incident.severity || "Unknown"] || 0) + 1;
      }
      const appointmentStatusCounts = {};
      for (const appointment of appointments) {
        const status = appointment.status || "Unknown";
        appointmentStatusCounts[status] = (appointmentStatusCounts[status] || 0) + 1;
      }
      const workload = engineers.map((engineer) => {
        const assigned = tickets.filter((ticket) => String(ticket.assignedTo || "").toLowerCase() === String(engineer.email || "").toLowerCase());
        return {
          userId: engineer.userId,
          name: engineer.name || engineer.email || "Support engineer",
          availabilityStatus: engineer.availabilityStatus || "UNKNOWN",
          capacity: Number(engineer.maxActiveTickets) || null,
          activeTickets: assigned.filter((ticket) => activeStatuses.has(ticket.status)).length,
          resolvedTickets: assigned.filter((ticket) => ticket.status === "Resolved").length,
          totalAssigned: assigned.length
        };
      }).sort((a, b) => b.activeTickets - a.activeTickets);

      return res.status(200).json({
        success: true,
        generatedAt: new Date().toISOString(),
        filters: { from: from || null, to: to || null, department: department || null, priority: priority || null },
        data: {
          tickets: {
            ...ticketSummary,
            resolved,
            active: tickets.filter((ticket) => activeStatuses.has(ticket.status)).length,
            resolutionRate: ticketSummary.total ? Number(((resolved / ticketSummary.total) * 100).toFixed(1)) : 0
          },
          incidents: { total: incidents.length, active: incidents.filter((item) => !["RESOLVED", "CLOSED", "DISMISSED"].includes(item.status)).length, statusCounts: incidentStatusCounts, severityCounts: incidentSeverityCounts, affectedTickets: incidents.reduce((sum, item) => sum + (Number(item.affectedTicketCount) || 0), 0) },
          appointments: { total: appointments.length, statusCounts: appointmentStatusCounts, remote: appointments.filter((item) => item.mode === "REMOTE").length, inPerson: appointments.filter((item) => item.mode === "IN_PERSON").length },
          engineers: { total: engineers.length, workload }
        }
      });
    } catch (error) {
      if (error.message?.includes("must be")) return res.status(400).json({ success: false, message: error.message });
      next(error);
    }
  });

  return router;
}
