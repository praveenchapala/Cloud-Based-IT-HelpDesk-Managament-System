import {
  createServiceRequestRecord, getServiceRequestById,
  listServiceRequests, updateServiceRequestRecord
} from "./serviceCatalogRepository.js";
import { randomUUID } from "node:crypto";

export const SERVICE_CATALOG = [
  { id: "software-installation", name: "Software installation", category: "Software", description: "Install approved software on your work device.", icon: "MonitorDown", approval: true, priority: "MEDIUM", form: [{ name: "softwareName", label: "Software name", type: "text", required: true, placeholder: "e.g. IntelliJ IDEA" }, { name: "businessJustification", label: "Why do you need this software?", type: "textarea", required: true }, { name: "deviceName", label: "Device name or asset ID", type: "text", required: false }] },
  { id: "developer-tool-access", name: "Developer tool access", category: "Access & permissions", description: "Request access to repositories, CI/CD tools or developer platforms.", icon: "Code2", approval: true, priority: "MEDIUM", form: [{ name: "toolName", label: "Tool or project", type: "text", required: true, placeholder: "e.g. Project Aurora GitHub repository" }, { name: "accessLevel", label: "Required access", type: "select", required: true, options: ["Read", "Write", "Admin"] }, { name: "businessJustification", label: "Business justification", type: "textarea", required: true }, { name: "duration", label: "Access duration", type: "select", required: true, options: ["30 days", "90 days", "6 months", "Permanent (approval required)"] }] },
  { id: "shared-folder-access", name: "Shared folder access", category: "Access & permissions", description: "Request access to a team or project shared folder.", icon: "FolderKey", approval: true, priority: "MEDIUM", form: [{ name: "folderPath", label: "Folder path or name", type: "text", required: true }, { name: "accessLevel", label: "Access level", type: "select", required: true, options: ["View only", "Edit", "Owner"] }, { name: "businessJustification", label: "Why is access required?", type: "textarea", required: true }] },
  { id: "vpn-access", name: "VPN access", category: "Network", description: "Request secure remote access to company resources.", icon: "Globe", approval: true, priority: "HIGH", form: [{ name: "workLocation", label: "Work location", type: "select", required: true, options: ["Office", "Remote", "Hybrid", "Travel"] }, { name: "businessJustification", label: "Business justification", type: "textarea", required: true }, { name: "duration", label: "Access duration", type: "select", required: true, options: ["30 days", "90 days", "6 months", "Permanent"] }] },
  { id: "hardware-request", name: "Hardware or equipment", category: "Hardware", description: "Request a laptop, monitor, peripheral or replacement equipment.", icon: "Laptop", approval: true, priority: "MEDIUM", form: [{ name: "equipmentType", label: "Equipment", type: "select", required: true, options: ["Laptop", "Desktop", "Monitor", "Keyboard or mouse", "Headset", "Other"] }, { name: "requestType", label: "Request type", type: "select", required: true, options: ["New equipment", "Replacement", "Repair", "Additional equipment"] }, { name: "businessJustification", label: "Business justification", type: "textarea", required: true }, { name: "currentAssetId", label: "Current asset ID (if applicable)", type: "text", required: false }] },
  { id: "email-support", name: "Email and mailbox support", category: "Email & collaboration", description: "Get help with mailbox setup, shared mailboxes or email delivery.", icon: "Mail", approval: false, priority: "MEDIUM", form: [{ name: "issueType", label: "What do you need?", type: "select", required: true, options: ["Mailbox issue", "Shared mailbox", "Email delivery", "Email setup", "Other"] }, { name: "businessJustification", label: "Details", type: "textarea", required: true }] },
  { id: "new-employee-setup", name: "New employee IT setup", category: "Employee lifecycle", description: "Coordinate equipment, accounts and access for a new joiner.", icon: "UserPlus", approval: true, priority: "HIGH", form: [{ name: "newEmployeeName", label: "New employee name", type: "text", required: true }, { name: "joiningDate", label: "Joining date", type: "date", required: true }, { name: "department", label: "Department", type: "text", required: true }, { name: "managerEmail", label: "Manager email", type: "email", required: true }, { name: "equipmentNeeds", label: "Equipment and access required", type: "textarea", required: true }] }
];

function fail(message, code = "SERVICE_REQUEST_VALIDATION") {
  const error = new Error(message); error.code = code; return error;
}
const staff = user => ["ADMIN", "SUPPORT_ENGINEER"].includes(user?.role);
function normalizeAnswers(item, answers) {
  if (!Array.isArray(item.form)) return {};
  const normalized = {};
  for (const field of item.form) {
    const value = answers?.[field.name];
    const text = value === undefined || value === null ? "" : String(value).trim();
    if (field.required && !text) throw fail(`${field.label} is required.`);
    if (text.length > 2000) throw fail(`${field.label} is too long.`);
    if (field.options && text && !field.options.includes(text)) throw fail(`Invalid value for ${field.label}.`);
    if (text) normalized[field.name] = text;
  }
  if (!Object.keys(normalized).length) throw fail("Complete the service request form.");
  return normalized;
}
export function getCatalogItems() {
  return SERVICE_CATALOG.map(({ form, ...item }) => ({ ...item, fields: form }));
}
export async function submitCatalogRequest(user, input = {}) {
  if (user?.role !== "EMPLOYEE") throw fail("Only employees can submit catalog requests.", "FORBIDDEN");
  const item = SERVICE_CATALOG.find(entry => entry.id === input.catalogItemId);
  if (!item) throw fail("Select a valid service from the catalog.");
  const answers = normalizeAnswers(item, input.answers);
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > 2000) throw fail("Additional details must not exceed 2000 characters.");
  const record = await createServiceRequestRecord({
    catalogItemId: item.id, catalogItemName: item.name, category: item.category,
    description, answers, priority: item.priority, requestedFor: user.name,
    requestedByUserId: String(user.id), requestedByName: user.name,
    requestedByEmail: user.email, department: user.department || "",
    requiresApproval: item.approval
  });
  return record;
}
export async function getEmployeeRequests(user) {
  if (user?.role !== "EMPLOYEE") throw fail("Only employees can view their requests.", "FORBIDDEN");
  return (await listServiceRequests()).filter(item => item.requestedByUserId === String(user.id));
}
export async function getStaffRequests(user, filters = {}) {
  if (!staff(user)) throw fail("Only IT staff can review service requests.", "FORBIDDEN");
  const status = typeof filters.status === "string" ? filters.status : "";
  const requests = await listServiceRequests();
  return requests.filter(item => !status || item.requestStatus === status);
}
export async function processServiceRequest(user, requestId, input = {}) {
  if (!staff(user)) throw fail("Only IT staff can process service requests.", "FORBIDDEN");
  const request = await getServiceRequestById(requestId);
  if (!request) throw fail("Service request not found.", "SERVICE_REQUEST_NOT_FOUND");
  if (user?.role === "SUPPORT_ENGINEER" && request.requestedByUserId === String(user.id) && request.requestStatus === "PENDING_APPROVAL") throw fail("A support engineer cannot approve their own service request.", "FORBIDDEN");
  const action = input.action;
  const now = new Date().toISOString();
  const history = [...(request.approvalHistory || [])];
  const comments = [...(request.comments || [])];
  if (action === "APPROVE") {
    if (user?.role === "SUPPORT_ENGINEER" && request.requestedByUserId === String(user.id)) throw fail("You cannot approve your own request.", "FORBIDDEN");
    if (!request.requiresApproval || request.approvalStatus !== "PENDING") throw fail("This request is not awaiting approval.");
    history.push({ eventId: randomUUID(), action, actorId: String(user.id), actorName: user.name, comment: String(input.comment || "").trim(), createdAt: now });
    return updateServiceRequestRecord(request, { approvalStatus: "APPROVED", requestStatus: "APPROVED", approvalHistory: history, approvedAt: now });
  }
  if (action === "REJECT") {
    if (!request.requiresApproval || request.approvalStatus !== "PENDING") throw fail("This request is not awaiting approval.");
    const comment = typeof input.comment === "string" ? input.comment.trim() : "";
    if (comment.length < 5) throw fail("Provide a reason of at least 5 characters when rejecting a request.");
    history.push({ eventId: randomUUID(), action, actorId: String(user.id), actorName: user.name, comment, createdAt: now });
    return updateServiceRequestRecord(request, { approvalStatus: "REJECTED", requestStatus: "REJECTED", approvalHistory: history, rejectedAt: now });
  }
  if (action === "START") {
    if (!["SUBMITTED", "APPROVED"].includes(request.requestStatus)) throw fail("Only submitted or approved requests can be started.");
    comments.push({ eventId: randomUUID(), actorId: String(user.id), actorName: user.name, comment: String(input.comment || "IT support started processing this request.").trim(), createdAt: now });
    return updateServiceRequestRecord(request, { requestStatus: "IN_PROGRESS", assignedTo: user.name, assignedToUserId: String(user.id), comments });
  }
  if (action === "COMPLETE") {
    if (request.requestStatus !== "IN_PROGRESS") throw fail("Only requests in progress can be completed.");
    comments.push({ eventId: randomUUID(), actorId: String(user.id), actorName: user.name, comment: String(input.comment || "Request completed.").trim(), createdAt: now });
    return updateServiceRequestRecord(request, { requestStatus: "COMPLETED", completedAt: now, comments });
  }
  if (action === "LINK_TICKET") {
    if (user?.role !== "EMPLOYEE" || request.requestedByUserId !== String(user.id)) throw fail("Only the requesting employee can link their support ticket.", "FORBIDDEN");
    if (request.requiresApproval || request.requestStatus !== "SUBMITTED" || request.ticketId) throw fail("This request is not eligible for ticket linking.");
    const ticketId = input.ticketId;
    if (ticketId === undefined || ticketId === null || !String(ticketId).trim()) throw fail("A valid support ticket ID is required.");
    return updateServiceRequestRecord(request, { ticketId: String(ticketId) });
  }
  if (action === "CANCEL") {
    if (request.requestedByUserId !== String(user.id) || !["PENDING_APPROVAL", "SUBMITTED", "APPROVED"].includes(request.requestStatus)) throw fail("This request cannot be cancelled.", "FORBIDDEN");
    comments.push({ eventId: randomUUID(), actorId: String(user.id), actorName: user.name, comment: String(input.comment || "Cancelled by requester.").trim(), createdAt: now });
    return updateServiceRequestRecord(request, { requestStatus: "CANCELLED", cancelledAt: now, comments });
  }
  if (action === "COMMENT") {
    const comment = typeof input.comment === "string" ? input.comment.trim() : "";
    if (comment.length < 1 || comment.length > 1000) throw fail("Enter a comment between 1 and 1000 characters.");
    comments.push({ eventId: randomUUID(), actorId: String(user.id), actorName: user.name, comment, createdAt: now });
    return updateServiceRequestRecord(request, { comments });
  }
  throw fail("Unsupported service request action.");
}
