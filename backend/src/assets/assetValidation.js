export const ASSET_CATEGORIES = Object.freeze([
  "LAPTOP",
  "DESKTOP",
  "MONITOR",
  "PRINTER",
  "NETWORK",
  "MOBILE",
  "PERIPHERAL",
  "OTHER"
]);

export const MAINTENANCE_TYPES = Object.freeze([
  "REPAIR",
  "PREVENTIVE",
  "INSPECTION",
  "UPGRADE"
]);

export const MAINTENANCE_STATUSES = Object.freeze([
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED"
]);

export function normalizeAssetTag(value) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function isValidText(value, maxLength) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength;
}

export function isValidDate(value) {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}
