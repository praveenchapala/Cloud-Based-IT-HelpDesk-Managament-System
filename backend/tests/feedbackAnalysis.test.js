import test from "node:test";
import assert from "node:assert/strict";

process.env.AWS_REGION ||= "ap-southeast-2";
process.env.DYNAMODB_TABLE ||= "ResolveIT-Test";

const { classifyFeedback, employeeOwnsTicket } = await import("../src/feedback/feedbackService.js");

test("classifies clearly negative feedback and identifies connectivity theme", () => {
  const result = classifyFeedback("VPN keeps disconnecting and the issue is still not working.");
  assert.equal(result.sentiment, "NEGATIVE");
  assert.ok(result.themes.includes("Network & connectivity"));
});

test("classifies positive feedback and identifies support experience", () => {
  const result = classifyFeedback("The support engineer was helpful and resolved the issue quickly. Thank you.");
  assert.equal(result.sentiment, "POSITIVE");
  assert.ok(result.themes.includes("Support experience"));
});

test("returns neutral sentiment and a fallback theme for unclassified text", () => {
  const result = classifyFeedback("Please consider this idea for the employee portal.");
  assert.equal(result.sentiment, "NEUTRAL");
  assert.deepEqual(result.themes, ["General feedback"]);
});


test("ticket feedback ownership uses the requested-for employee when staff created the ticket", () => {
  const ticket = {
    createdByUserId: "support-user-1",
    createdByEmail: "support@example.com",
    requestedForUserId: "employee-42",
    requestedForEmail: "employee@example.com"
  };
  assert.equal(employeeOwnsTicket(ticket, { id: "employee-42", email: "employee@example.com" }), true);
  assert.equal(employeeOwnsTicket(ticket, { id: "support-user-1", email: "support@example.com" }), false);
});

test("ticket feedback ownership supports legacy email fields case-insensitively", () => {
  assert.equal(employeeOwnsTicket(
    { employeeEmail: "EMPLOYEE@example.com" },
    { id: "employee-42", email: "employee@example.com" }
  ), true);
});

test("ticket feedback ownership rejects unrelated employees", () => {
  assert.equal(employeeOwnsTicket(
    { requestedForUserId: "employee-42", requestedForEmail: "employee@example.com" },
    { id: "employee-99", email: "other@example.com" }
  ), false);
});

test("ticket feedback ownership does not treat missing identities as a match", () => {
  assert.equal(employeeOwnsTicket({}, {}), false);
});
