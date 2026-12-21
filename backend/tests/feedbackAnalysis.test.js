import test from "node:test";
import assert from "node:assert/strict";

process.env.AWS_REGION ||= "ap-southeast-2";
process.env.DYNAMODB_TABLE ||= "ResolveIT-Test";

const { classifyFeedback } = await import("../src/feedback/feedbackService.js");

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
