import { Router } from "express";
import {
  getCatalogItems, submitCatalogRequest, getEmployeeRequests,
  getStaffRequests, processServiceRequest
} from "../serviceCatalogService.js";

export function createServiceCatalogRouter({ authenticateToken }) {
  const router = Router();
  router.use(authenticateToken);
  const handle = (error, res, next) => {
    if (["SERVICE_REQUEST_VALIDATION"].includes(error.code)) return res.status(400).json({ success: false, message: error.message });
    if (error.code === "FORBIDDEN") return res.status(403).json({ success: false, message: error.message });
    if (error.code === "SERVICE_REQUEST_NOT_FOUND") return res.status(404).json({ success: false, message: error.message });
    if (error.name === "ConditionalCheckFailedException") return res.status(409).json({ success: false, message: "This request was updated by another user. Refresh and try again." });
    return next(error);
  };
  router.get("/catalog", (req, res) => res.json({ success: true, items: getCatalogItems() }));
  router.post("/requests", async (req, res, next) => {
    try {
      const request = await submitCatalogRequest(req.user, req.body || {});
      return res.status(201).json({ success: true, message: "Service request submitted.", request });
    } catch (error) { return handle(error, res, next); }
  });
  router.get("/requests/my", async (req, res, next) => {
    try { const requests = await getEmployeeRequests(req.user); return res.json({ success: true, count: requests.length, requests }); }
    catch (error) { return handle(error, res, next); }
  });
  router.get("/requests", async (req, res, next) => {
    try { const requests = await getStaffRequests(req.user, { status: req.query.status }); return res.json({ success: true, count: requests.length, requests }); }
    catch (error) { return handle(error, res, next); }
  });
  router.patch("/requests/:requestId", async (req, res, next) => {
    try { const request = await processServiceRequest(req.user, req.params.requestId, req.body || {}); return res.json({ success: true, message: "Service request updated.", request }); }
    catch (error) { return handle(error, res, next); }
  });
  return router;
}
