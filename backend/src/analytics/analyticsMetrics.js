const TICKET_STATUSES = ["Open", "In Progress", "Waiting for User", "Resolved"];
const TICKET_PRIORITIES = ["Critical", "High", "Medium", "Low"];

function timestamp(value) {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidDateOnly(value) {
  if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

export function isTicketRecord(item) {
  if (!item || typeof item !== "object") return false;
  if (item.recordType === "TICKET") return true;
  if (item.recordType) return false;

  // Legacy tickets predate recordType. Require the same identifying fields
  // used by the existing incident and SLA backfill logic.
  return (
    typeof item.title === "string" &&
    typeof item.description === "string" &&
    typeof item.status === "string" &&
    typeof item.priority === "string"
  );
}

export function getTicketCreatedAt(ticket) {
  if (timestamp(ticket?.createdAt) !== null) return ticket.createdAt;
  if (isValidDateOnly(ticket?.date)) {
    return `${ticket.date}T00:00:00.000Z`;
  }
  return null;
}

export function getFirstResolutionAt(ticket) {
  const history = Array.isArray(ticket?.resolutionHistory)
    ? ticket.resolutionHistory
    : [];
  const first = history.find((entry) => timestamp(entry?.resolvedAt) !== null);
  if (first) return first.resolvedAt;
  return timestamp(ticket?.resolvedAt) !== null ? ticket.resolvedAt : null;
}

export function getReopenCount(ticket) {
  return Array.isArray(ticket?.resolutionHistory)
    ? ticket.resolutionHistory.filter((entry) => timestamp(entry?.reopenedAt) !== null).length
    : 0;
}

export function getDateRange(from, to) {
  if (from && !isValidDateOnly(from)) {
    throw new Error("from must be a valid YYYY-MM-DD date");
  }
  if (to && !isValidDateOnly(to)) {
    throw new Error("to must be a valid YYYY-MM-DD date");
  }

  const start = from ? timestamp(`${from}T00:00:00.000Z`) : null;
  const end = to ? timestamp(`${to}T00:00:00.000Z`) : null;
  if (start !== null && end !== null && start > end) {
    throw new Error("from must be on or before to");
  }

  return {
    start,
    // End date is inclusive for API users; compare against next UTC midnight.
    endExclusive: end === null ? null : end + 24 * 60 * 60 * 1000
  };
}

function inRange(value, range) {
  const time = timestamp(value);
  if (time === null) return false;
  return (range.start === null || time >= range.start) &&
    (range.endExclusive === null || time < range.endExclusive);
}

function increment(target, key) {
  target[key] = (target[key] || 0) + 1;
}

function average(values) {
  return values.length
    ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
    : null;
}

function getSlaOutcome(completedAt, deadlineAt) {
  const completed = timestamp(completedAt);
  const deadline = timestamp(deadlineAt);
  if (completed === null || deadline === null) return null;
  return completed <= deadline ? "MET" : "BREACHED";
}

export function summarizeTickets(records, filters = {}) {
  const range = getDateRange(filters.from, filters.to);
  const candidateTickets = (Array.isArray(records) ? records : [])
    .filter(isTicketRecord)
    .filter((ticket) => !filters.department || ticket.department === filters.department)
    .filter((ticket) => !filters.priority || ticket.priority === filters.priority)
    .map((ticket) => ({ ...ticket, analyticsCreatedAt: getTicketCreatedAt(ticket) }));
  const hasDateFilter = Boolean(filters.from || filters.to);
  const tickets = candidateTickets.filter((ticket) =>
    hasDateFilter
      ? inRange(ticket.analyticsCreatedAt, range)
      : true
  );
  const missingCreationTimestamp = candidateTickets.filter(
    (ticket) => timestamp(ticket.analyticsCreatedAt) === null
  ).length;

  const statusCounts = Object.fromEntries(TICKET_STATUSES.map((status) => [status, 0]));
  const priorityCounts = Object.fromEntries(TICKET_PRIORITIES.map((priority) => [priority, 0]));
  const departmentCounts = {};
  const responseDurationsMs = [];
  const resolutionDurationsMs = [];
  let responseEligible = 0;
  let responseMet = 0;
  let responseBreached = 0;
  let resolutionEligible = 0;
  let resolutionMet = 0;
  let resolutionBreached = 0;
  let reopenedTickets = 0;

  for (const ticket of tickets) {
    if (Object.hasOwn(statusCounts, ticket.status)) increment(statusCounts, ticket.status);
    if (Object.hasOwn(priorityCounts, ticket.priority)) increment(priorityCounts, ticket.priority);
    increment(departmentCounts, ticket.department || "Unspecified");

    const created = timestamp(ticket.analyticsCreatedAt);
    const firstResponse = timestamp(ticket.firstResponseAt);
    const firstResolutionAt = getFirstResolutionAt(ticket);
    const firstResolution = timestamp(firstResolutionAt);

    if (created !== null && firstResponse !== null && firstResponse >= created) {
      responseDurationsMs.push(firstResponse - created);
    }
    const responseOutcome = created !== null && firstResponse !== null && firstResponse >= created
      ? getSlaOutcome(ticket.firstResponseAt, ticket.slaResponseDueAt)
      : null;
    if (responseOutcome) {
      responseEligible++;
      if (responseOutcome === "MET") responseMet++;
      else responseBreached++;
    }

    if (created !== null && firstResolution !== null && firstResolution >= created) {
      resolutionDurationsMs.push(firstResolution - created);
    }
    const resolutionOutcome = created !== null && firstResolution !== null && firstResolution >= created
      ? getSlaOutcome(firstResolutionAt, ticket.slaResolutionDueAt)
      : null;
    if (resolutionOutcome) {
      resolutionEligible++;
      if (resolutionOutcome === "MET") resolutionMet++;
      else resolutionBreached++;
    }

    if (getReopenCount(ticket) > 0) reopenedTickets++;
  }

  return {
    total: tickets.length,
    statusCounts,
    priorityCounts,
    departmentCounts,
    reopenedTickets,
    response: {
      eligible: responseEligible,
      met: responseMet,
      breached: responseBreached,
      complianceRate: responseEligible ? Number(((responseMet / responseEligible) * 100).toFixed(1)) : null,
      averageDurationMs: average(responseDurationsMs)
    },
    resolution: {
      eligible: resolutionEligible,
      met: resolutionMet,
      breached: resolutionBreached,
      complianceRate: resolutionEligible ? Number(((resolutionMet / resolutionEligible) * 100).toFixed(1)) : null,
      averageDurationMs: average(resolutionDurationsMs)
    },
    dataQuality: {
      missingCreationTimestamp
    }
  };
}


const ACTIVE_EMPLOYEE_STATUSES = new Set(["Open", "In Progress", "Waiting for User"]);

export function summarizeEmployeeTickets(records) {
  const tickets = (Array.isArray(records) ? records : []).filter(isTicketRecord);
  const statusCounts = {};
  const priorityCounts = {};
  const categoryCounts = {};
  const createdByMonth = new Map();
  const resolvedByMonth = new Map();
  const responseDurations = [];
  const resolutionDurations = [];
  let reopenedTickets = 0;
  let missingCreationTimestamp = 0;

  const addCount = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  const monthKey = (value) => {
    const time = timestamp(value);
    return time === null ? null : new Date(time).toISOString().slice(0, 7);
  };

  for (const ticket of tickets) {
    const status = String(ticket.status || "Unknown");
    increment(statusCounts, status);
    increment(priorityCounts, String(ticket.priority || "Unknown"));
    const category = ticket.category || ticket.issueCategory || ticket.department || "Unspecified";
    increment(categoryCounts, String(category));

    const createdAt = getTicketCreatedAt(ticket);
    const created = timestamp(createdAt);
    if (created === null) {
      missingCreationTimestamp++;
    } else {
      addCount(createdByMonth, monthKey(createdAt));
    }

    const firstResponse = timestamp(ticket.firstResponseAt);
    if (created !== null && firstResponse !== null && firstResponse >= created) {
      responseDurations.push(firstResponse - created);
    }

    const firstResolutionAt = getFirstResolutionAt(ticket);
    const resolved = timestamp(firstResolutionAt);
    if (created !== null && resolved !== null && resolved >= created) {
      resolutionDurations.push(resolved - created);
      addCount(resolvedByMonth, monthKey(firstResolutionAt));
    }
    if (getReopenCount(ticket) > 0) reopenedTickets++;
  }

  const monthKeys = [...new Set([...createdByMonth.keys(), ...resolvedByMonth.keys()])].sort();
  const monthlyTrend = monthKeys.map((month) => ({
    month,
    created: createdByMonth.get(month) || 0,
    resolved: resolvedByMonth.get(month) || 0
  }));

  return {
    total: tickets.length,
    resolved: tickets.filter((ticket) => ticket.status === "Resolved").length,
    active: tickets.filter((ticket) => ACTIVE_EMPLOYEE_STATUSES.has(ticket.status)).length,
    reopened: reopenedTickets,
    statusCounts,
    priorityCounts,
    categoryCounts,
    averageFirstResponseMs: average(responseDurations),
    averageResolutionMs: average(resolutionDurations),
    fastestResolutionMs: resolutionDurations.length ? Math.min(...resolutionDurations) : null,
    longestResolutionMs: resolutionDurations.length ? Math.max(...resolutionDurations) : null,
    responseSampleSize: responseDurations.length,
    resolutionSampleSize: resolutionDurations.length,
    monthlyTrend,
    dataQuality: { missingCreationTimestamp }
  };
}

export const analyticsMetricDefinitions = Object.freeze({
  ticketCohort: "Tickets are included when their creation timestamp falls within the inclusive UTC date range.",
  legacyTicket: "A record without recordType is treated as a legacy ticket only when title, description, status and priority are strings.",
  firstResponse: "The first recorded staff response timestamp is compared with the stored response deadline.",
  firstResolution: "The first resolvedAt entry in resolutionHistory is used; resolvedAt is a fallback for older records.",
  slaCompliance: "Compliance is calculated only from records with both a valid completion timestamp and the corresponding stored SLA deadline.",
  reopening: "A ticket is counted as reopened when at least one resolutionHistory entry contains a valid reopenedAt timestamp."
});
