import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { dynamoDB } from "../src/dynamodb.js";
import { createKnowledgeBaseRouter } from "../src/routes/knowledgeBaseRoutes.js";

const records = new Map();
const originalSend = dynamoDB.send;

const users = {
  employee: { id: "employee-1", role: "EMPLOYEE" },
  engineer: { id: "engineer-1", role: "SUPPORT_ENGINEER" },
  admin: { id: "admin-1", role: "ADMIN" }
};

function conditionalFailure() {
  const error = new Error("The conditional request failed.");
  error.name = "ConditionalCheckFailedException";
  return error;
}

dynamoDB.send = async (command) => {
  const { input } = command;
  switch (command.constructor.name) {
    case "ScanCommand":
      return { Items: [...records.values()].map(item => structuredClone(item)) };
    case "GetCommand": {
      const item = [...records.values()].find(record => record.id === input.Key.id);
      return { Item: item ? structuredClone(item) : undefined };
    }
    case "PutCommand": {
      const item = structuredClone(input.Item);
      if (records.has(item.id)) throw conditionalFailure();
      records.set(item.id, item);
      return {};
    }
    case "UpdateCommand": {
      const item = [...records.values()].find(record => record.id === input.Key.id);
      const names = input.ExpressionAttributeNames || {};
      const values = input.ExpressionAttributeValues || {};
      if (!item || item.recordType !== "KNOWLEDGE_ARTICLE") throw conditionalFailure();
      if (input.UpdateExpression.includes("#feedback.#user")) {
        if (item.status !== "PUBLISHED") throw conditionalFailure();
        const userId = names["#user"];
        if (Object.hasOwn(item.feedbackByUser || {}, userId)) throw conditionalFailure();
        item.feedbackByUser ||= {};
        item.feedbackByUser[userId] = values[":helpful"];
        const field = names["#count"];
        item[field] = Number(item[field] || 0) + 1;
      } else if (input.UpdateExpression.includes("#viewCount")) {
        if (item.status !== "PUBLISHED") throw conditionalFailure();
        item.viewCount = Number(item.viewCount || 0) + 1;
      } else {
        for (const [alias, field] of Object.entries(names)) {
          const valueKey = `:${alias.slice(1)}`;
          if (Object.hasOwn(values, valueKey) && valueKey !== ":recordType") item[field] = valueKey === ":version" ? values[":nextVersion"] : values[valueKey];
        }
      }
      return { Attributes: structuredClone(item) };
    }
    case "DeleteCommand":
      records.delete(input.Key.id);
      return {};
    default:
      throw new Error(`Unexpected DynamoDB command: ${command.constructor.name}`);
  }
};

const authenticateToken = (req, res, next) => {
  const role = req.headers["x-test-role"];
  const user = users[role];
  if (!user) return res.status(401).json({ success: false, message: "Unauthorized" });
  req.user = user;
  return next();
};

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/knowledge-base", createKnowledgeBaseRouter({ authenticateToken }));
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(() => records.clear());
after(() => {
  dynamoDB.send = originalSend;
  server?.close();
});

async function request(method, endpoint, role, body) {
  return fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: { "x-test-role": role, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

const validArticle = {
  title: "Fix company Wi-Fi connection",
  summary: "Steps to diagnose and restore a company Wi-Fi connection.",
  category: "Network",
  tags: ["wifi", "network"],
  content: [{ heading: "Reconnect", steps: ["Forget the company network.", "Connect again using your work credentials."] }]
};

test("Employee cannot create or manage knowledge articles", async () => {
  const response = await request("POST", "/api/knowledge-base/articles", "employee", validArticle);
  assert.equal(response.status, 403);
});

test("Support engineer can create and publish an article; employee can then read it", async () => {
  const created = await request("POST", "/api/knowledge-base/articles", "engineer", validArticle);
  const createdBody = await created.json();
  assert.equal(created.status, 201);
  assert.equal(createdBody.article.status, "DRAFT");

  const hidden = await request("GET", `/api/knowledge-base/articles/${createdBody.article.articleId}`, "employee");
  assert.equal(hidden.status, 404);

  const published = await request("PATCH", `/api/knowledge-base/articles/${createdBody.article.articleId}/status`, "engineer", { status: "PUBLISHED" });
  assert.equal(published.status, 200);

  const visible = await request("GET", `/api/knowledge-base/articles/${createdBody.article.articleId}`, "employee");
  const visibleBody = await visible.json();
  assert.equal(visible.status, 200);
  assert.equal(visibleBody.article.status, "PUBLISHED");
});

test("Knowledge article feedback is limited to one vote per user", async () => {
  const created = await request("POST", "/api/knowledge-base/articles", "admin", validArticle);
  const { article } = await created.json();
  await request("PATCH", `/api/knowledge-base/articles/${article.articleId}/status`, "admin", { status: "PUBLISHED" });

  const first = await request("POST", `/api/knowledge-base/articles/${article.articleId}/feedback`, "employee", { helpful: true });
  const firstBody = await first.json();
  assert.equal(first.status, 200);
  assert.equal(firstBody.helpfulCount, 1);

  const duplicate = await request("POST", `/api/knowledge-base/articles/${article.articleId}/feedback`, "employee", { helpful: false });
  assert.equal(duplicate.status, 409);

  const secondUser = await request("POST", `/api/knowledge-base/articles/${article.articleId}/feedback`, "engineer", { helpful: false });
  const secondBody = await secondUser.json();
  assert.equal(secondUser.status, 200);
  assert.equal(secondBody.notHelpfulCount, 1);
});

test("Employee cannot view unpublished articles through article search", async () => {
  await request("POST", "/api/knowledge-base/articles", "engineer", validArticle);
  const response = await request("GET", "/api/knowledge-base/articles", "employee");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.count, 0);
});
