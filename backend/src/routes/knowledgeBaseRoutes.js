import { Router } from "express";
import {
  browseKnowledge, readKnowledgeArticle, createKnowledgeArticle,
  editKnowledgeArticle, changeKnowledgeArticleStatus, removeKnowledgeArticle,
  rateKnowledgeArticle
} from "../knowledgeBaseService.js";

export function createKnowledgeBaseRouter({ authenticateToken }) {
  const router = Router();
  router.use(authenticateToken);
  const canManage = user => ["ADMIN", "SUPPORT_ENGINEER"].includes(user?.role);
  const handleError = (error, res, next) => {
    if (error.code === "KNOWLEDGE_VALIDATION_ERROR") return res.status(400).json({ success: false, message: error.message });
    if (error.code === "KNOWLEDGE_NOT_FOUND") return res.status(404).json({ success: false, message: error.message });
    if (error.name === "ConditionalCheckFailedException") return res.status(409).json({ success: false, message: "Feedback was already submitted or the article is no longer available." });
    return next(error);
  };

  router.get("/articles", async (req, res, next) => {
    try {
      const manage = canManage(req.user);
      const articles = await browseKnowledge({ query: req.query.q, category: req.query.category, includeUnpublished: manage && req.query.manage === "true" });
      return res.json({ success: true, count: articles.length, articles });
    } catch (error) { return handleError(error, res, next); }
  });

  router.get("/articles/:articleId", async (req, res, next) => {
    try {
      const article = await readKnowledgeArticle(req.params.articleId, { canManage: canManage(req.user) });
      return res.json({ success: true, article });
    } catch (error) { return handleError(error, res, next); }
  });

  router.post("/articles", async (req, res, next) => {
    if (!canManage(req.user)) return res.status(403).json({ success: false, message: "Only administrators and support engineers can author knowledge articles." });
    try {
      const article = await createKnowledgeArticle(req.body || {}, req.user.userId || String(req.user.id));
      return res.status(201).json({ success: true, article });
    } catch (error) { return handleError(error, res, next); }
  });

  router.put("/articles/:articleId", async (req, res, next) => {
    if (!canManage(req.user)) return res.status(403).json({ success: false, message: "Only administrators and support engineers can edit knowledge articles." });
    try {
      const article = await editKnowledgeArticle(req.params.articleId, req.body || {});
      return res.json({ success: true, article });
    } catch (error) { return handleError(error, res, next); }
  });

  router.patch("/articles/:articleId/status", async (req, res, next) => {
    if (!canManage(req.user)) return res.status(403).json({ success: false, message: "Only administrators and support engineers can manage publication." });
    try {
      const article = await changeKnowledgeArticleStatus(req.params.articleId, req.body?.status);
      return res.json({ success: true, article });
    } catch (error) { return handleError(error, res, next); }
  });

  router.delete("/articles/:articleId", async (req, res, next) => {
    if (!canManage(req.user)) return res.status(403).json({ success: false, message: "Only administrators and support engineers can delete knowledge articles." });
    try {
      await removeKnowledgeArticle(req.params.articleId);
      return res.json({ success: true, message: "Knowledge article deleted." });
    } catch (error) { return handleError(error, res, next); }
  });

  router.post("/articles/:articleId/feedback", async (req, res, next) => {
    try {
      const article = await rateKnowledgeArticle(req.params.articleId, req.body?.helpful, req.user.id);
      return res.json({ success: true, helpfulCount: article.helpfulCount || 0, notHelpfulCount: article.notHelpfulCount || 0 });
    } catch (error) { return handleError(error, res, next); }
  });

  return router;
}
