import test from "node:test";
import assert from "node:assert/strict";
import {
  analyticsMetricDefinitions,
  getDateRange,
  getFirstResolutionAt,
  getReopenCount,
  getTicketCreatedAt,
  isTicketRecord,
  summarizeTickets,
  summarizeEmployeeTickets
} from "../src/analytics/analyticsMetrics.js";

test("identifies current and legacy tickets without counting other record types", () => {
  assert.equal(isTicketRecord({ recordType: "TICKET" }), true);
  assert.equal(isTicketRecord({
    title: "Old ticket",
    description: "Legacy",
    status: "Open",
    priority: "Low"
  }), true);
  assert.equal(isTicketRecord({
    recordType: "INCIDENT",
    title: "Incident",
    description: "Not a ticket",
    status: "Open",
    priority: "High"
  }), false);
  assert.equal(isTicketRecord({ recordType: "USER" }), false);
});

test("uses createdAt and falls back to the legacy date field", () => {
  assert.equal(getTicketCreatedAt({ createdAt: "2026-12-19T10:00:00.000Z", date: "2026-12-18" }), "2026-12-19T10:00:00.000Z");
  assert.equal(getTicketCreatedAt({ date: "2026-12-18" }), "2026-12-18T00:00:00.000Z");
  assert.equal(getTicketCreatedAt({ date: "not-a-date" }), null);
});

test("uses the first resolution history entry and counts reopenings", () => {
  const ticket = {
    resolvedAt: "2026-12-18T12:00:00.000Z",
    resolutionHistory: [
      { resolvedAt: "2026-12-17T12:00:00.000Z", reopenedAt: "2026-12-17T13:00:00.000Z" },
      { resolvedAt: "2026-12-18T12:00:00.000Z", reopenedAt: null }
    ]
  };
  assert.equal(getFirstResolutionAt(ticket), "2026-12-17T12:00:00.000Z");
  assert.equal(getReopenCount(ticket), 1);
});

test("validates inclusive UTC date range filters", () => {
  const range = getDateRange("2026-12-01", "2026-12-19");
  assert.equal(range.start, Date.parse("2026-12-01T00:00:00.000Z"));
  assert.equal(range.endExclusive, Date.parse("2026-12-20T00:00:00.000Z"));
  assert.throws(() => getDateRange("2026-12-20", "2026-12-01"), /on or before/);
  assert.throws(() => getDateRange("bad-date", "2026-12-19"), /YYYY-MM-DD/);
});

test("aggregates ticket status, priority, department, durations and SLA outcomes", () => {
  const records = [
    {
      id: 1, recordType: "TICKET", title: "One", description: "Issue",
      createdAt: "2026-12-01T10:00:00.000Z", status: "Resolved",
      priority: "High", department: "Engineering",
      firstResponseAt: "2026-12-01T10:30:00.000Z",
      slaResponseDueAt: "2026-12-01T11:00:00.000Z",
      resolvedAt: "2026-12-01T12:00:00.000Z",
      slaResolutionDueAt: "2026-12-01T14:00:00.000Z",
      resolutionHistory: [{ resolvedAt: "2026-12-01T12:00:00.000Z", reopenedAt: null }]
    },
    {
      id: 2, recordType: "TICKET", title: "Two", description: "Issue",
      createdAt: "2026-12-02T10:00:00.000Z", status: "Open",
      priority: "Critical", department: "Engineering",
      firstResponseAt: "2026-12-02T12:00:00.000Z",
      slaResponseDueAt: "2026-12-02T11:00:00.000Z"
    },
    {
      id: 3, title: "Legacy", description: "Old issue", date: "2026-12-03",
      status: "In Progress", priority: "Low", department: "Support"
    },
    { id: 4, recordType: "USER", name: "Not a ticket" }
  ];

  const result = summarizeTickets(records, { from: "2026-12-01", to: "2026-12-03" });
  assert.equal(result.total, 3);
  assert.deepEqual(result.statusCounts, {
    Open: 1, "In Progress": 1, "Waiting for User": 0, Resolved: 1
  });
  assert.equal(result.priorityCounts.High, 1);
  assert.equal(result.priorityCounts.Critical, 1);
  assert.equal(result.departmentCounts.Engineering, 2);
  assert.equal(result.response.eligible, 2);
  assert.equal(result.response.met, 1);
  assert.equal(result.response.breached, 1);
  assert.equal(result.response.complianceRate, 50);
  assert.equal(result.resolution.eligible, 1);
  assert.equal(result.resolution.met, 1);
  assert.equal(result.resolution.complianceRate, 100);
  assert.equal(result.response.averageDurationMs, 4500000);
  assert.equal(result.resolution.averageDurationMs, 7200000);
  assert.equal(result.dataQuality.missingCreationTimestamp, 0);
});

test("filters by creation date, department and priority", () => {
  const records = [
    { recordType: "TICKET", title: "A", description: "A", createdAt: "2026-12-01T12:00:00Z", status: "Open", priority: "High", department: "Engineering" },
    { recordType: "TICKET", title: "B", description: "B", createdAt: "2026-12-02T12:00:00Z", status: "Open", priority: "Low", department: "Support" },
    { recordType: "TICKET", title: "C", description: "C", createdAt: "2026-12-03T00:00:00Z", status: "Open", priority: "High", department: "Engineering" }
  ];
  const result = summarizeTickets(records, {
    from: "2026-12-01",
    to: "2026-12-02",
    department: "Engineering",
    priority: "High"
  });
  assert.equal(result.total, 1);
});

test("returns null compliance and duration when no eligible observations exist", () => {
  const result = summarizeTickets([
    { recordType: "TICKET", title: "A", description: "A", createdAt: "2026-12-01T10:00:00Z", status: "Open", priority: "Low" }
  ]);
  assert.equal(result.response.complianceRate, null);
  assert.equal(result.resolution.complianceRate, null);
  assert.equal(result.response.averageDurationMs, null);
  assert.equal(result.resolution.averageDurationMs, null);
});

test("documents metric definitions for reporting consistency", () => {
  assert.match(analyticsMetricDefinitions.firstResolution, /first resolvedAt/);
  assert.match(analyticsMetricDefinitions.slaCompliance, /stored SLA deadline/);
});


test("includes legacy tickets with missing creation dates when unfiltered and reports data quality", () => {
  const records = [
    {
      recordType: "TICKET",
      title: "Undated ticket",
      description: "Legacy record",
      status: "Open",
      priority: "Medium",
      department: "IT"
    }
  ];
  const unfiltered = summarizeTickets(records);
  assert.equal(unfiltered.total, 1);
  assert.equal(unfiltered.dataQuality.missingCreationTimestamp, 1);

  const dateFiltered = summarizeTickets(records, { from: "2026-12-01" });
  assert.equal(dateFiltered.total, 0);
  assert.equal(dateFiltered.dataQuality.missingCreationTimestamp, 1);
});


test("summarizes employee ticket statistics without mixing ticket cohorts", () => {
  const records = [
    {
      recordType: "TICKET", id: 1, title: "VPN", description: "VPN issue",
      createdAt: "2026-01-10T10:00:00.000Z", firstResponseAt: "2026-01-10T10:30:00.000Z",
      resolvedAt: "2026-01-10T12:00:00.000Z", status: "Resolved", priority: "High",
      category: "Network"
    },
    {
      recordType: "TICKET", id: 2, title: "Laptop", description: "Laptop issue",
      createdAt: "2026-02-10T10:00:00.000Z", status: "In Progress",
      priority: "Critical", category: "Hardware"
    },
    { recordType: "USER", userId: "employee-2", role: "EMPLOYEE" }
  ];

  const result = summarizeEmployeeTickets(records);
  assert.equal(result.total, 2);
  assert.equal(result.resolved, 1);
  assert.equal(result.active, 1);
  assert.equal(result.averageFirstResponseMs, 1800000);
  assert.equal(result.averageResolutionMs, 7200000);
  assert.equal(result.fastestResolutionMs, 7200000);
  assert.equal(result.longestResolutionMs, 7200000);
  assert.deepEqual(result.monthlyTrend, [
    { month: "2026-01", created: 1, resolved: 1 },
    { month: "2026-02", created: 1, resolved: 0 }
  ]);
  assert.equal(result.categoryCounts.Network, 1);
  assert.equal(result.categoryCounts.Hardware, 1);
});

test("uses null for resolution averages when tickets have no valid resolution timestamps", () => {
  const result = summarizeEmployeeTickets([
    {
      recordType: "TICKET", title: "Open", description: "Open issue",
      createdAt: "2026-01-10T10:00:00.000Z", status: "Open", priority: "Low"
    }
  ]);
  assert.equal(result.averageResolutionMs, null);
  assert.equal(result.fastestResolutionMs, null);
  assert.equal(result.longestResolutionMs, null);
  assert.equal(result.resolutionSampleSize, 0);
});
