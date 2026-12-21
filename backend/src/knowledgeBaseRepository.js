import { createHash, randomUUID } from "node:crypto";
import { GetCommand, ScanCommand, PutCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDB, TABLE_NAME } from "./dynamodb.js";

const RECORD_TYPE = "KNOWLEDGE_ARTICLE";

function numericId(seed, attempt = 0) {
  const digest = createHash("sha256").update(`${seed}:${attempt}`).digest();
  return digest.readUIntBE(0, 6) + 1;
}

async function scanArticles() {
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

export async function listArticles({ includeUnpublished = false } = {}) {
  const items = await scanArticles();
  return items
    .filter(item => includeUnpublished || item.status === "PUBLISHED")
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function getArticleById(articleId) {
  const items = await scanArticles();
  return items.find(item => item.articleId === articleId) || null;
}

export async function createArticleRecord(data) {
  const articleId = `KB-${randomUUID().slice(0, 8).toUpperCase()}`;
  const seed = randomUUID();
  for (let attempt = 0; attempt < 30; attempt++) {
    const id = numericId(seed, attempt);
    const existing = await dynamoDB.send(new GetCommand({ TableName: TABLE_NAME, Key: { id } }));
    if (existing.Item) continue;
    const now = new Date().toISOString();
    const item = {
      id, recordType: RECORD_TYPE, articleId, title: data.title, slug: data.slug,
      summary: data.summary, category: data.category, tags: data.tags,
      content: data.content, status: "DRAFT", createdBy: data.createdBy,
      createdAt: now, updatedAt: now, viewCount: 0, helpfulCount: 0,
      notHelpfulCount: 0, feedbackByUser: {}, version: 1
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
  throw new Error("Unable to allocate a knowledge article identifier.");
}

export async function updateArticleRecord(article, changes) {
  const now = new Date().toISOString();
  const names = { "#recordType": "recordType", "#updatedAt": "updatedAt", "#version": "version" };
  const values = { ":recordType": RECORD_TYPE, ":updatedAt": now, ":version": article.version || 1, ":nextVersion": (article.version || 1) + 1 };
  const sets = ["#updatedAt = :updatedAt", "#version = :nextVersion"];
  for (const [key, value] of Object.entries(changes)) {
    names[`#${key}`] = key;
    values[`:${key}`] = value;
    sets.push(`#${key} = :${key}`);
  }
  const result = await dynamoDB.send(new UpdateCommand({
    TableName: TABLE_NAME, Key: { id: article.id },
    UpdateExpression: `SET ${sets.join(", ")}`,
    ConditionExpression: "#recordType = :recordType AND #version = :version",
    ExpressionAttributeNames: names, ExpressionAttributeValues: values,
    ReturnValues: "ALL_NEW"
  }));
  return result.Attributes;
}

export async function incrementArticleView(article) {
  const result = await dynamoDB.send(new UpdateCommand({
    TableName: TABLE_NAME, Key: { id: article.id },
    UpdateExpression: "SET #viewCount = if_not_exists(#viewCount, :zero) + :one",
    ConditionExpression: "#recordType = :recordType AND #status = :published",
    ExpressionAttributeNames: { "#viewCount": "viewCount", "#recordType": "recordType", "#status": "status" },
    ExpressionAttributeValues: { ":zero": 0, ":one": 1, ":recordType": RECORD_TYPE, ":published": "PUBLISHED" },
    ReturnValues: "ALL_NEW"
  }));
  return result.Attributes;
}

export async function submitArticleFeedback(article, helpful, userId) {
  const field = helpful ? "helpfulCount" : "notHelpfulCount";
  const result = await dynamoDB.send(new UpdateCommand({
    TableName: TABLE_NAME, Key: { id: article.id },
    UpdateExpression: "SET #feedback.#user = :helpful, #count = if_not_exists(#count, :zero) + :one",
    ConditionExpression: "#recordType = :recordType AND #status = :published AND attribute_not_exists(#feedback.#user)",
    ExpressionAttributeNames: {
      "#feedback": "feedbackByUser", "#user": String(userId),
      "#count": field, "#recordType": "recordType", "#status": "status"
    },
    ExpressionAttributeValues: {
      ":helpful": helpful, ":zero": 0, ":one": 1,
      ":recordType": RECORD_TYPE, ":published": "PUBLISHED"
    },
    ReturnValues: "ALL_NEW"
  }));
  return result.Attributes;
}

export async function deleteArticleRecord(article) {
  await dynamoDB.send(new DeleteCommand({
    TableName: TABLE_NAME, Key: { id: article.id },
    ConditionExpression: "#recordType = :recordType AND #version = :version",
    ExpressionAttributeNames: { "#recordType": "recordType", "#version": "version" },
    ExpressionAttributeValues: { ":recordType": RECORD_TYPE, ":version": article.version || 1 }
  }));
}
