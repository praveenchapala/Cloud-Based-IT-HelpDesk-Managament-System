import { Router } from "express";
import { classifyFeedback, createFeedbackAction, getAdminFeedback, getFeedbackActions, getFeedbackOverview, getMyFeedback, setFeedbackStatus, submitFeedbackFollowup, submitGeneralFeedback, submitTicketFeedback, updateFeedbackAction } from "./feedbackService.js";

export function createFeedbackRouter({ authenticateToken, authorizeRoles }) {
  const router = Router();
  router.use(authenticateToken);

  const handle = (fn) => async (req, res, next) => {
    try { await fn(req, res); } catch (error) {
      const status = error.code === "FORBIDDEN" ? 403 : error.code === "TICKET_NOT_FOUND" ? 404 : error.code === "FEEDBACK_DUPLICATE" || error.code === "FEEDBACK_CONFLICT" ? 409 : error.code?.includes("VALIDATION") || error.code === "TICKET_NOT_RESOLVED" || error.code === "FEEDBACK_NOT_READY" ? 400 : null;
      if (status) return res.status(status).json({ success: false, message: error.message });
      return next(error);
    }
  };

  router.post("/tickets/:ticketId", authorizeRoles("EMPLOYEE"), handle(async (req, res) => {
    const feedback = await submitTicketFeedback({ ticketId: req.params.ticketId, employee: req.user, input: req.body || {} });
    res.status(201).json({ success: true, message: "Feedback submitted successfully.", feedback });
  }));

  router.post("/general", authorizeRoles("EMPLOYEE"), handle(async (req, res) => {
    const feedback = await submitGeneralFeedback({ employee: req.user, input: req.body || {} });
    res.status(201).json({ success: true, message: "Feedback submitted successfully.", feedback });
  }));

  router.get("/my", authorizeRoles("EMPLOYEE"), handle(async (req, res) => {
    const feedback = await getMyFeedback(req.user);
    res.json({ success: true, count: feedback.length, feedback });
  }));

  router.post("/:feedbackId/follow-up", authorizeRoles("EMPLOYEE"), handle(async (req, res) => {
    const feedback = await submitFeedbackFollowup({ feedbackId: req.params.feedbackId, employee: req.user, input: req.body || {} });
    res.json({ success: true, message: "Follow-up response saved.", feedback });
  }));

  router.get("/admin/overview", authorizeRoles("ADMIN"), handle(async (_req, res) => {
    res.json({ success: true, data: await getFeedbackOverview() });
  }));

  router.get("/admin", authorizeRoles("ADMIN"), handle(async (req, res) => {
    const feedback = await getAdminFeedback();
    const status = String(req.query.status || "");
    const rating = Number(req.query.rating || 0);
    const filtered = feedback.filter(item => (!status || item.status === status) && (!rating || item.overallRating === rating));
    res.json({ success: true, count: filtered.length, feedback: filtered });
  }));

  router.patch("/admin/:feedbackId/status", authorizeRoles("ADMIN"), handle(async (req, res) => {
    const feedback = await setFeedbackStatus(req.params.feedbackId, req.body?.status);
    if (!feedback) return res.status(404).json({ success: false, message: "Feedback not found." });
    res.json({ success: true, feedback });
  }));

  router.get("/admin/insights", authorizeRoles("ADMIN"), handle(async (_req, res) => {
    const feedback = await getAdminFeedback();
    const insights = feedback.map(item => ({ feedbackId: item.feedbackId, sentiment: classifyFeedback(item.comment).sentiment, themes: classifyFeedback(item.comment).themes }));
    res.json({ success: true, insights });
  }));

  router.post("/admin/actions", authorizeRoles("ADMIN"), handle(async (req, res) => {
    const action = await createFeedbackAction({ input: req.body || {}, admin: req.user });
    res.status(201).json({ success: true, action });
  }));

  router.get("/admin/actions", authorizeRoles("ADMIN"), handle(async (_req, res) => {
    const actions = await getFeedbackActions();
    res.json({ success: true, count: actions.length, actions });
  }));

  router.patch("/admin/actions/:actionId", authorizeRoles("ADMIN"), handle(async (req, res) => {
    const action = await updateFeedbackAction(req.params.actionId, req.body || {});
    if (!action) return res.status(404).json({ success: false, message: "Improvement action not found." });
    res.json({ success: true, action });
  }));

  return router;
}
