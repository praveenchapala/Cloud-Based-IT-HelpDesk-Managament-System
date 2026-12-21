import { createHash, randomUUID } from "node:crypto";
import { GetCommand, ScanCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDB, TABLE_NAME } from "./dynamodb.js";

const RECORD_TYPE = "SERVICE_REQUEST";
const MAX_ATTEMPTS = 40;

function numericId(seed, attempt = 0) {
  return createHash("sha256").update(`${seed}:${attempt}`).digest().readUIntBE(0, 6) + 1;
}

async function scanRequests() {
  const items = [];
  let cursor;
  do {
    const result = await dynamoDB.send(new ScanCommand({
      TableName: TABLE_NAME,
      FilterExpression: "#recordType = :recordType",
      ExpressionAttributeNames: { "#recordType": "recordType" },
      ExpressionAttributeValues: { ":recordType": RECORD_TYPE },
      ...(cursor ? { ExclusiveStartKey: cursor } : {})
    }));
    items.push(...(result.Items || []));
    cursor = result.LastEvaluatedKey;
  } while (cursor);
  return items;
}

export async function listServiceRequests() {
  return (await scanRequests()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function getServiceRequestById(requestId) {
  return (await scanRequests()).find(item => item.requestId === requestId) || null;
}

export async function createServiceRequestRecord(data) {
  const requestId = `SR-${randomUUID().slice(0, 8).toUpperCase()}`;
  const seed = randomUUID();
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const id = numericId(seed, attempt);
    const current = await dynamoDB.send(new GetCommand({ TableName: TABLE_NAME, Key: { id } }));
    if (current.Item) continue;
    const now = new Date().toISOString();
    const item = {
      id, recordType: RECORD_TYPE, requestId, catalogItemId: data.catalogItemId,
      catalogItemName: data.catalogItemName, category: data.category,
      description: data.description, answers: data.answers,
      priority: data.priority, requestedFor: data.requestedFor,
      requestedByUserId: data.requestedByUserId, requestedByName: data.requestedByName,
      requestedByEmail: data.requestedByEmail, department: data.department,
      requiresApproval: data.requiresApproval,
      approvalStatus: data.requiresApproval ? "PENDING" : "NOT_REQUIRED",
      requestStatus: data.requiresApproval ? "PENDING_APPROVAL" : "SUBMITTED",
      approvalHistory: [], comments: [], ticketId: null, assignedTo: null,
      createdAt: now, updatedAt: now, version: 1
    };
    try {
      await dynamoDB.send(new PutCommand({
        TableName: TABLE_NAME, Item: item,
        ConditionExpression: "attribute_not_exists(id)"
      }));
      return item;
    } catch (error) {
      if (error.name !== "ConditionalCheckFailedException") throw error;
    }
  }
  throw new Error("Unable to allocate a service request identifier.");
}

export async function updateServiceRequestRecord(request, changes) {
  const now = new Date().toISOString();
  const names = { "#recordType": "recordType", "#version": "version", "#updatedAt": "updatedAt" };
  const values = { ":recordType": RECORD_TYPE, ":version": request.version || 1, ":nextVersion": (request.version || 1) + 1, ":updatedAt": now };
  const setters = ["#updatedAt = :updatedAt", "#version = :nextVersion"];
  for (const [key, value] of Object.entries(changes)) {
    names[`#${key}`] = key;
    values[`:${key}`] = value;
    setters.push(`#${key} = :${key}`);
  }
  const result = await dynamoDB.send(new UpdateCommand({
    TableName: TABLE_NAME, Key: { id: request.id },
    UpdateExpression: `SET ${setters.join(", ")}`,
    ConditionExpression: "#recordType = :recordType AND #version = :version",
    ExpressionAttributeNames: names, ExpressionAttributeValues: values,
    ReturnValues: "ALL_NEW"
  }));
  return result.Attributes;
}
