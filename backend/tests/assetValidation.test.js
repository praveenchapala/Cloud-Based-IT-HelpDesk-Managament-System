import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSET_CATEGORIES,
  MAINTENANCE_TYPES,
  MAINTENANCE_STATUSES,
  normalizeAssetTag,
  isValidText,
  isValidDate
} from "../src/assets/assetValidation.js";

test("asset categories and maintenance values reject unsupported options", () => {
  assert.ok(ASSET_CATEGORIES.includes("LAPTOP"));
  assert.ok(!ASSET_CATEGORIES.includes("UNKNOWN"));
  assert.ok(MAINTENANCE_TYPES.includes("REPAIR"));
  assert.ok(!MAINTENANCE_TYPES.includes("REPLACE"));
  assert.ok(MAINTENANCE_STATUSES.includes("COMPLETED"));
  assert.ok(!MAINTENANCE_STATUSES.includes("DONE"));
});

test("asset tags are trimmed and normalized case-insensitively", () => {
  assert.equal(normalizeAssetTag(" lap-001 "), "LAP-001");
  assert.equal(normalizeAssetTag(null), "");
});

test("text validation rejects empty and oversized values", () => {
  assert.equal(isValidText("Laptop", 120), true);
  assert.equal(isValidText("   ", 120), false);
  assert.equal(isValidText("x".repeat(41), 40), false);
  assert.equal(isValidText(123, 40), false);
});

test("date validation accepts valid ISO dates and rejects malformed calendar dates", () => {
  assert.equal(isValidDate("2026-12-24"), true);
  assert.equal(isValidDate("2026-02-29"), false);
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("24-12-2026"), false);
  assert.equal(isValidDate(""), true);
});
