import {
  listArticles, getArticleById, createArticleRecord, updateArticleRecord,
  incrementArticleView, submitArticleFeedback, deleteArticleRecord
} from "./knowledgeBaseRepository.js";

const categories = new Set(["Network", "Hardware", "Software", "Email", "Security", "VPN", "Accounts", "Other"]);
const statuses = new Set(["DRAFT", "PUBLISHED", "ARCHIVED"]);

function fail(message, code = "KNOWLEDGE_VALIDATION_ERROR") {
  const error = new Error(message); error.code = code; return error;
}

function normalizeArticle(input, partial = false) {
  const result = {};
  if (!partial || input.title !== undefined) {
    if (typeof input.title !== "string" || input.title.trim().length < 5 || input.title.trim().length > 140) throw fail("Title must be between 5 and 140 characters.");
    result.title = input.title.trim();
    result.slug = result.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 140);
  }
  if (!partial || input.summary !== undefined) {
    if (typeof input.summary !== "string" || input.summary.trim().length < 10 || input.summary.trim().length > 300) throw fail("Summary must be between 10 and 300 characters.");
    result.summary = input.summary.trim();
  }
  if (!partial || input.category !== undefined) {
    if (!categories.has(input.category)) throw fail("Choose a valid article category.");
    result.category = input.category;
  }
  if (!partial || input.tags !== undefined) {
    if (!Array.isArray(input.tags) || input.tags.length > 12 || input.tags.some(tag => typeof tag !== "string" || !tag.trim() || tag.length > 32)) throw fail("Provide up to 12 valid tags.");
    result.tags = [...new Set(input.tags.map(tag => tag.trim().toLowerCase()))];
  }
  if (!partial || input.content !== undefined) {
    if (!Array.isArray(input.content) || input.content.length < 1 || input.content.length > 30) throw fail("Add between 1 and 30 troubleshooting steps.");
    result.content = input.content.map((section, index) => {
      if (!section || typeof section.heading !== "string" || !section.heading.trim() || !Array.isArray(section.steps) || !section.steps.length || section.steps.length > 20 || section.steps.some(step => typeof step !== "string" || !step.trim() || step.length > 1000)) throw fail(`Section ${index + 1} must have a heading and valid steps.`);
      return { heading: section.heading.trim().slice(0, 120), steps: section.steps.map(step => step.trim()) };
    });
  }
  return result;
}

export async function browseKnowledge({ query = "", category = "", includeUnpublished = false } = {}) {
  const articles = await listArticles({ includeUnpublished });
  const term = String(query).trim().toLowerCase();
  return articles.filter(article =>
    (!category || article.category === category) &&
    (!term || [article.title, article.summary, article.category, ...(article.tags || [])].join(" ").toLowerCase().includes(term))
  );
}

export async function readKnowledgeArticle(articleId, { canManage = false } = {}) {
  const article = await getArticleById(articleId);
  if (!article || (!canManage && article.status !== "PUBLISHED")) throw fail("Knowledge article not found.", "KNOWLEDGE_NOT_FOUND");
  if (article.status === "PUBLISHED") return await incrementArticleView(article);
  return article;
}

export async function createKnowledgeArticle(input, authorId) {
  return createArticleRecord({ ...normalizeArticle(input), createdBy: authorId });
}

export async function editKnowledgeArticle(articleId, input) {
  const article = await getArticleById(articleId);
  if (!article) throw fail("Knowledge article not found.", "KNOWLEDGE_NOT_FOUND");
  const changes = normalizeArticle(input, true);
  if (!Object.keys(changes).length) throw fail("Provide at least one field to update.");
  return updateArticleRecord(article, changes);
}

export async function changeKnowledgeArticleStatus(articleId, status) {
  if (!statuses.has(status) || status === "DRAFT") throw fail("Status must be PUBLISHED or ARCHIVED.");
  const article = await getArticleById(articleId);
  if (!article) throw fail("Knowledge article not found.", "KNOWLEDGE_NOT_FOUND");
  if (status === "PUBLISHED" && (!article.title || !article.summary || !article.content?.length)) throw fail("Complete the article before publishing.");
  return updateArticleRecord(article, { status });
}

export async function removeKnowledgeArticle(articleId) {
  const article = await getArticleById(articleId);
  if (!article) throw fail("Knowledge article not found.", "KNOWLEDGE_NOT_FOUND");
  await deleteArticleRecord(article);
}

export async function rateKnowledgeArticle(articleId, helpful, userId) {
  if (typeof helpful !== "boolean") throw fail("Feedback must be helpful=true or helpful=false.");
  const article = await getArticleById(articleId);
  if (!article || article.status !== "PUBLISHED") throw fail("Knowledge article not found.", "KNOWLEDGE_NOT_FOUND");
  return submitArticleFeedback(article, helpful, userId);
}
