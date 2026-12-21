import { createAction, createGeneralFeedback, createTicketFeedback, listActions, listFeedback, updateAction, updateFeedback } from "./feedbackRepository.js";
import { dynamoDB, TABLE_NAME } from "../dynamodb.js";
import { GetCommand } from "@aws-sdk/lib-dynamodb";

const fail = (message, code) => Object.assign(new Error(message), { code });
const cleanText = (value, max = 1200) => typeof value === "string" ? value.trim().slice(0, max) : "";
const sameId = (a, b) => String(a ?? "") === String(b ?? "");

export function employeeOwnsTicket(ticket, employee) {
  // requestedFor* identifies the requester when staff create tickets on behalf
  // of employees; createdBy* identifies the actor who created the record.
  const ownerId = ticket.requestedForUserId ?? ticket.createdByUserId ??
    ticket.employeeId ?? ticket.userId ?? ticket.createdBy ?? ticket.requesterId ?? ticket.ownerId;
  const ownerEmail = ticket.requestedForEmail ?? ticket.createdByEmail ??
    ticket.employeeEmail ?? ticket.userEmail ?? ticket.email;
  const ownsById = Boolean(employee.id) && sameId(ownerId, employee.id);
  const ownsByEmail = Boolean(employee.email) &&
    String(ownerEmail || "").trim().toLowerCase() === String(employee.email).trim().toLowerCase();
  return ownsById || ownsByEmail;
}

async function findTicket(ticketId) {
  const result = await dynamoDB.send(new GetCommand({ TableName: TABLE_NAME, Key: { id: Number(ticketId) } }));
  const ticket = result.Item || null;
  return ticket && ticket.recordType !== "FEEDBACK" && ticket.recordType !== "USER" && ticket.recordType !== "NOTIFICATION" ? ticket : null;
}

function validateRatings(input) {
  for (const field of ["overallRating", "resolutionRating", "supportRating"]) {
    if (!Number.isInteger(input[field]) || input[field] < 1 || input[field] > 5) throw fail(`${field} must be an integer from 1 to 5.`, "FEEDBACK_VALIDATION");
  }
  if (!["YES", "PARTIAL", "NO"].includes(input.resolutionConfirmed)) throw fail("Choose whether the issue was resolved.", "FEEDBACK_VALIDATION");
}

export async function submitTicketFeedback({ ticketId, employee, input }) {
  const id = Number(ticketId);
  if (!Number.isSafeInteger(id) || id <= 0) throw fail("Invalid ticket reference.", "FEEDBACK_VALIDATION");
  validateRatings(input);
  const ticket = await findTicket(id);
  if (!ticket) throw fail("Ticket not found.", "TICKET_NOT_FOUND");
  if (!employeeOwnsTicket(ticket, employee)) throw fail("You can only submit feedback for your own ticket.", "FORBIDDEN");
  if (String(ticket.status || "").toLowerCase() !== "resolved") throw fail("Feedback is available after a ticket is resolved.", "TICKET_NOT_RESOLVED");
  const comment = cleanText(input.comment);
  if (comment.length > 1200) throw fail("Comment cannot exceed 1,200 characters.", "FEEDBACK_VALIDATION");
  return createTicketFeedback({ ticketId: id, employeeId: String(employee.id), employeeName: cleanText(employee.name, 80), department: cleanText(ticket.department, 80), overallRating: input.overallRating, resolutionRating: input.resolutionRating, supportRating: input.supportRating, resolutionConfirmed: input.resolutionConfirmed, comment });
}

export async function submitGeneralFeedback({ employee, input }) {
  const category = cleanText(input.category, 60);
  const comment = cleanText(input.comment);
  if (!["IT Support", "Network & Connectivity", "Hardware", "Software & Access", "IT Policies", "Suggestion", "Other"].includes(category)) throw fail("Select a valid feedback category.", "FEEDBACK_VALIDATION");
  if (comment.length < 10 || comment.length > 1200) throw fail("Feedback must be between 10 and 1,200 characters.", "FEEDBACK_VALIDATION");
  const isAnonymous = input.isAnonymous === true;
  return createGeneralFeedback({ category, comment, isAnonymous, ...(isAnonymous ? {} : { employeeId: String(employee.id), employeeName: cleanText(employee.name, 80), department: cleanText(employee.department, 80) }) });
}

export async function getMyFeedback(employee) {
  const all = await listFeedback();
  return all.filter(item => item.feedbackType === "TICKET" ? String(item.employeeId) === String(employee.id) : (!item.isAnonymous && String(item.employeeId) === String(employee.id))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getAdminFeedback() {
  return (await listFeedback()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getFeedbackOverview() {
  const items = await listFeedback();
  const ratings = items.filter(item => Number.isInteger(item.overallRating));
  const average = ratings.length ? ratings.reduce((sum, item) => sum + item.overallRating, 0) / ratings.length : 0;
  const positive = ratings.filter(item => item.overallRating >= 4).length;
  const negative = ratings.filter(item => item.overallRating <= 2 || item.resolutionConfirmed === "NO").length;
  const topics = {};
  for (const item of items) if (item.category) topics[item.category] = (topics[item.category] || 0) + 1;
  return { total: items.length, ratedResponses: ratings.length, averageRating: Number(average.toFixed(2)), positive, negative, needsReview: items.filter(item => item.status === "NEW" || item.status === "ACTION_REQUIRED").length, categoryCounts: topics, monthlyTrend: buildTrend(items) };
}

function buildTrend(items) {
  const map = new Map();
  for (const item of items) {
    const month = String(item.createdAt || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const entry = map.get(month) || { month, total: 0, negative: 0 };
    entry.total += 1;
    if (item.overallRating <= 2 || item.resolutionConfirmed === "NO") entry.negative += 1;
    map.set(month, entry);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
}

export async function setFeedbackStatus(feedbackId, status) {
  if (!["NEW", "REVIEWED", "ACTION_REQUIRED", "IN_PROGRESS", "ADDRESSED", "CLOSED"].includes(status)) throw fail("Invalid feedback status.", "FEEDBACK_VALIDATION");
  return updateFeedback(feedbackId, { status });
}

export async function createFeedbackAction({ input, admin }) {
  const title = cleanText(input.title, 120), description = cleanText(input.description, 1200);
  if (title.length < 4) throw fail("Action title must contain at least four characters.", "FEEDBACK_VALIDATION");
  if (!["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(input.priority)) throw fail("Select a valid priority.", "FEEDBACK_VALIDATION");
  const dueDate = input.dueDate || null;
  if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || Number.isNaN(Date.parse(`${dueDate}T00:00:00Z`)))) throw fail("Enter a valid due date.", "FEEDBACK_VALIDATION");
  return createAction({ title, description, feedbackIds: Array.isArray(input.feedbackIds) ? input.feedbackIds.slice(0, 20) : [], assignedTo: cleanText(input.assignedTo, 100), priority: input.priority, dueDate }, String(admin.id));
}

export async function getFeedbackActions() {
  return (await listActions()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function updateFeedbackAction(actionId, input) {
  const actions = await getFeedbackActions();
  const action = actions.find(item => item.actionId === actionId);
  if (!action) return null;
  const status = input.status;
  if (!["OPEN", "IN_PROGRESS", "UNDER_REVIEW", "COMPLETED"].includes(status)) throw fail("Invalid improvement action status.", "FEEDBACK_VALIDATION");
  const updatedAction = await updateAction(action, { status, completionSummary: cleanText(input.completionSummary, 1200) });
  // Completing an improvement action moves its linked feedback into the
  // employee follow-up stage. Do not change feedback for non-completed states.
  if (status === "COMPLETED") {
    const linkedIds = [...new Set(Array.isArray(action.feedbackIds) ? action.feedbackIds : [])];
    const feedbackItems = await getAdminFeedback();
    for (const feedbackId of linkedIds) {
      const feedback = feedbackItems.find(item => item.feedbackId === feedbackId);
      if (feedback && !["ADDRESSED", "CLOSED"].includes(feedback.status)) {
        await updateFeedback(feedbackId, { status: "ADDRESSED" });
      }
    }
  }
  return updatedAction;
}

export function classifyFeedback(comment) {
  const text = String(comment || "").toLowerCase();
  const negative = ["slow", "wait", "still", "not working", "problem", "issue", "disconnect", "failed", "poor", "unresolved", "again"];
  const positive = ["great", "excellent", "quick", "helpful", "resolved", "thank", "good", "professional"];
  const negativeHits = negative.filter(word => text.includes(word)).length;
  const positiveHits = positive.filter(word => text.includes(word)).length;
  const sentiment = negativeHits > positiveHits ? "NEGATIVE" : positiveHits > negativeHits ? "POSITIVE" : "NEUTRAL";
  const themes = [];
  if (/vpn|network|wifi|wi-fi|internet|connect/.test(text)) themes.push("Network & connectivity");
  if (/laptop|keyboard|monitor|hardware|device/.test(text)) themes.push("Hardware");
  if (/password|login|access|account|permission/.test(text)) themes.push("Access & accounts");
  if (/slow|wait|delay|response/.test(text)) themes.push("Response time");
  if (/engineer|support|technician|help/.test(text)) themes.push("Support experience");
  return { sentiment, themes: themes.length ? themes : ["General feedback"], method: "transparent-keyword-analysis" };
}

export async function submitFeedbackFollowup({ feedbackId, employee, input }) {
  const feedback = (await getMyFeedback(employee)).find(item => item.feedbackId === feedbackId);
  if (!feedback) throw fail("Feedback not found.", "TICKET_NOT_FOUND");
  if (!["ADDRESSED", "CLOSED"].includes(feedback.status)) throw fail("Follow-up is available after the team marks the feedback as addressed.", "FEEDBACK_NOT_READY");
  if (feedback.followUpStatus) throw fail("A follow-up response has already been submitted.", "FEEDBACK_DUPLICATE");
  if (!["CONFIRMED", "STILL_ISSUE"].includes(input.outcome)) throw fail("Choose whether the concern was addressed.", "FEEDBACK_VALIDATION");
  const followUpComment = cleanText(input.comment, 800);
  const updates = { followUpStatus: input.outcome, followUpComment, followUpAt: new Date().toISOString(), ...(input.outcome === "STILL_ISSUE" ? { status: "ACTION_REQUIRED" } : {}) };
  return updateFeedback(feedbackId, updates);
}
