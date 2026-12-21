import { createHash, randomUUID } from "node:crypto";
import { GetCommand, ScanCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDB, TABLE_NAME } from "../dynamodb.js";

const FEEDBACK = "FEEDBACK";
const ACTION = "FEEDBACK_ACTION";
const LOCK = "FEEDBACK_TICKET_LOCK";
const numericId = (seed, attempt = 0) => createHash("sha256").update(`${seed}:${attempt}`).digest().readUIntBE(0, 6) + 1;
const error = (message, code) => Object.assign(new Error(message), { code });

async function scanType(recordType) {
  const items = [];
  let cursor;
  do {
    const page = await dynamoDB.send(new ScanCommand({
      TableName: TABLE_NAME,
      FilterExpression: "#type = :type",
      ExpressionAttributeNames: { "#type": "recordType" },
      ExpressionAttributeValues: { ":type": recordType },
      ...(cursor ? { ExclusiveStartKey: cursor } : {})
    }));
    items.push(...(page.Items || []));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return items;
}

async function putUnique(item, lockItem) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    item.id = numericId(item.feedbackId || item.actionId, attempt);
    try {
      const transaction = [{ Put: { TableName: TABLE_NAME, Item: item, ConditionExpression: "attribute_not_exists(id)" } }];
      if (lockItem) {
        lockItem.id = numericId(lockItem.lockKey, attempt);
        transaction.push({ Put: { TableName: TABLE_NAME, Item: lockItem, ConditionExpression: "attribute_not_exists(id)" } });
      }
      await dynamoDB.send(new TransactWriteCommand({ TransactItems: transaction }));
      return item;
    } catch (err) {
      if (err?.name !== "TransactionCanceledException" && err?.name !== "ConditionalCheckFailedException") throw err;
      if (lockItem) {
        const existing = await getById(lockItem.id);
        if (existing?.recordType === LOCK && existing.lockKey === lockItem.lockKey) {
          throw error("Feedback has already been submitted for this ticket.", "FEEDBACK_DUPLICATE");
        }
      }
    }
  }
  throw error("Unable to allocate a feedback record. Please retry.", "FEEDBACK_ID_ALLOCATION_FAILED");
}

export async function getById(id) {
  const result = await dynamoDB.send(new GetCommand({ TableName: TABLE_NAME, Key: { id } }));
  return result.Item || null;
}

export async function createTicketFeedback(data) {
  const feedbackId = randomUUID();
  const now = new Date().toISOString();
  const item = { ...data, feedbackId, recordType: FEEDBACK, feedbackType: "TICKET", status: "NEW", createdAt: now, updatedAt: now, editableUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), version: 1 };
  const lock = { recordType: LOCK, lockKey: `TICKET#${data.ticketId}`, feedbackId, createdAt: now };
  return putUnique(item, lock);
}

export async function createGeneralFeedback(data) {
  const now = new Date().toISOString();
  return putUnique({ ...data, feedbackId: randomUUID(), recordType: FEEDBACK, feedbackType: "GENERAL", status: "NEW", createdAt: now, updatedAt: now, version: 1 });
}

export async function listFeedback() {
  return scanType(FEEDBACK);
}

export async function createAction(data, createdBy) {
  const now = new Date().toISOString();
  const action = { ...data, actionId: randomUUID(), recordType: ACTION, createdBy, status: "OPEN", createdAt: now, updatedAt: now, version: 1 };
  for (let attempt = 0; attempt < 100; attempt += 1) {
    action.id = numericId(action.actionId, attempt);
    try {
      await dynamoDB.send(new TransactWriteCommand({ TransactItems: [{ Put: { TableName: TABLE_NAME, Item: action, ConditionExpression: "attribute_not_exists(id)" } }] }));
      return action;
    } catch (err) {
      if (err?.name !== "TransactionCanceledException" && err?.name !== "ConditionalCheckFailedException") throw err;
    }
  }
  throw error("Unable to allocate an improvement action.", "ACTION_ID_ALLOCATION_FAILED");
}

export async function listActions() {
  return scanType(ACTION);
}

async function updateRecord(current, updates, recordType) {
  if (!current || current.recordType !== recordType) return null;
  const now = new Date().toISOString();
  const values = { ...updates, updatedAt: now, version: (current.version || 1) + 1 };
  const names = { "#type": "recordType", "#version": "version", "#updatedAt": "updatedAt" };
  const expressionValues = { ":type": recordType, ":version": current.version || 1, ":updatedAt": now };
  const assignments = ["#updatedAt = :updatedAt", "#version = :nextVersion"];
  expressionValues[":nextVersion"] = values.version;
  let index = 0;
  for (const [key, value] of Object.entries(updates)) {
    const name = `#field${index}`, token = `:value${index}`;
    names[name] = key; expressionValues[token] = value; assignments.push(`${name} = ${token}`); index += 1;
  }
  try {
    const result = await dynamoDB.send(new UpdateCommand({ TableName: TABLE_NAME, Key: { id: current.id }, UpdateExpression: `SET ${assignments.join(", ")}`, ConditionExpression: "#type = :type AND #version = :version", ExpressionAttributeNames: names, ExpressionAttributeValues: expressionValues, ReturnValues: "ALL_NEW" }));
    return result.Attributes;
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") throw error("This feedback was updated by another administrator. Refresh and retry.", "FEEDBACK_CONFLICT");
    throw err;
  }
}

export async function updateFeedback(feedbackId, updates) {
  const current = (await listFeedback()).find(item => item.feedbackId === feedbackId);
  return updateRecord(current, updates, FEEDBACK);
}

export async function updateAction(action, updates) {
  return updateRecord(action, updates, ACTION);
}
