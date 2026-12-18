import { Router } from "express";

import {
  bookAppointment,
  getAvailableAppointmentSlots,
  cancelAppointment,
  rescheduleAppointment,
  getEngineerAppointments,
  getEngineerAppointmentById,
  updateEngineerAppointmentStatus
} from "../appointmentService.js";

import { getAppointments } from "../appointmentRepository.js";

export function createAppointmentRouter({ authenticateToken }) {
  const router = Router();
  router.use(authenticateToken);

  // GET /api/appointments/available-slots?date=YYYY-MM-DD&category=Network
  router.get("/available-slots", async (req, res, next) => {
    try {
      const slots = await getAvailableAppointmentSlots({
        date: req.query.date,
        category: req.query.category
      });

      return res.status(200).json({
        success: true,
        count: slots.length,
        slots
      });
    } catch (error) {
      if (error.code === "APPOINTMENT_VALIDATION_ERROR") {
        return res.status(400).json({ success: false, message: error.message });
      }
      return next(error);
    }
  });

  // POST /api/appointments
  router.post("/", async (req, res, next) => {
    try {
      if (req.user.role !== "EMPLOYEE") {
        return res.status(403).json({
          success: false,
          message: "Only employees can book appointments."
        });
      }

      const appointment = await bookAppointment({
        employee: req.user,
        engineerId: req.body?.engineerId,
        title: req.body?.title,
        description: req.body?.description,
        category: req.body?.category,
        mode: req.body?.mode,
        scheduledStart: req.body?.scheduledStart,
        ticketId: req.body?.ticketId
      });

      return res.status(201).json({
        success: true,
        message: "Appointment booked successfully.",
        appointment
      });
    } catch (error) {
      if (error.code === "APPOINTMENT_SLOT_TAKEN") {
        return res.status(409).json({ success: false, message: error.message });
      }
      if (error.code === "ENGINEER_NOT_FOUND") {
        return res.status(404).json({ success: false, message: error.message });
      }
      if (
        error.code === "APPOINTMENT_VALIDATION_ERROR" ||
        error.code === "INVALID_EMPLOYEE_CONTEXT"
      ) {
        return res.status(400).json({ success: false, message: error.message });
      }
      return next(error);
    }
  });

  // GET /api/appointments/my - employee's own appointments
  router.get("/my", async (req, res, next) => {
    try {
      if (req.user.role !== "EMPLOYEE") {
        return res.status(403).json({
          success: false,
          message: "Only employees can access this endpoint."
        });
      }

      const appointments = await getAppointments();
      const myAppointments = appointments.filter(
        appointment => appointment.employeeId === String(req.user.id)
      );

      return res.status(200).json({
        success: true,
        count: myAppointments.length,
        appointments: myAppointments
      });
    } catch (error) {
      return next(error);
    }
  });

  // GET /api/appointments/engineer/my - logged-in engineer's appointments
  router.get("/engineer/my", async (req, res, next) => {
    try {
      if (req.user.role !== "SUPPORT_ENGINEER") {
        return res.status(403).json({
          success: false,
          message: "Only support engineers can access this endpoint."
        });
      }

      const appointments = await getEngineerAppointments(req.user);

      return res.status(200).json({
        success: true,
        count: appointments.length,
        appointments
      });
    } catch (error) {
      if (error.code === "FORBIDDEN") {
        return res.status(403).json({ success: false, message: error.message });
      }
      return next(error);
    }
  });

  // GET /api/appointments/engineer/:appointmentId
  router.get("/engineer/:appointmentId", async (req, res, next) => {
    try {
      if (req.user.role !== "SUPPORT_ENGINEER") {
        return res.status(403).json({
          success: false,
          message: "Only support engineers can access this endpoint."
        });
      }

      const appointment = await getEngineerAppointmentById({
        appointmentId: req.params.appointmentId,
        requester: req.user
      });

      return res.status(200).json({
        success: true,
        appointment
      });
    } catch (error) {
      if (error.code === "APPOINTMENT_NOT_FOUND") {
        return res.status(404).json({ success: false, message: error.message });
      }
      if (error.code === "FORBIDDEN") {
        return res.status(403).json({ success: false, message: error.message });
      }
      return next(error);
    }
  });

  // PATCH /api/appointments/engineer/:appointmentId/status
  router.patch("/engineer/:appointmentId/status", async (req, res, next) => {
    try {
      if (req.user.role !== "SUPPORT_ENGINEER") {
        return res.status(403).json({
          success: false,
          message: "Only support engineers can update appointment status."
        });
      }

      const allowedStatuses = ["IN_PROGRESS", "COMPLETED", "NO_SHOW"];
      const status = req.body?.status;

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status. Allowed values: ${allowedStatuses.join(", ")}.`
        });
      }

      const appointment = await updateEngineerAppointmentStatus({
        appointmentId: req.params.appointmentId,
        requester: req.user,
        status
      });

      return res.status(200).json({
        success: true,
        message: "Appointment status updated successfully.",
        appointment
      });
    } catch (error) {
      if (error.code === "APPOINTMENT_NOT_FOUND") {
        return res.status(404).json({ success: false, message: error.message });
      }
      if (error.code === "FORBIDDEN") {
        return res.status(403).json({ success: false, message: error.message });
      }
      if (
        error.code === "INVALID_APPOINTMENT_STATUS" ||
        error.code === "APPOINTMENT_CONCURRENT_MODIFICATION"
      ) {
        return res.status(409).json({ success: false, message: error.message });
      }
      return next(error);
    }
  });

  // PATCH /api/appointments/:appointmentId/cancel
  router.patch("/:appointmentId/cancel", async (req, res, next) => {
    try {
      const appointment = await cancelAppointment({
        appointmentId: req.params.appointmentId,
        requester: req.user
      });

      return res.status(200).json({
        success: true,
        message: "Appointment cancelled successfully.",
        appointment
      });
    } catch (error) {
      if (error.code === "APPOINTMENT_NOT_FOUND") {
        return res.status(404).json({ success: false, message: error.message });
      }
      if (error.code === "FORBIDDEN") {
        return res.status(403).json({ success: false, message: error.message });
      }
      if (
        error.code === "INVALID_APPOINTMENT_STATUS" ||
        error.code === "APPOINTMENT_CONCURRENT_MODIFICATION"
      ) {
        return res.status(409).json({ success: false, message: error.message });
      }
      return next(error);
    }
  });

  // PATCH /api/appointments/:appointmentId/reschedule
  router.patch("/:appointmentId/reschedule", async (req, res, next) => {
    try {
      const appointment = await rescheduleAppointment({
        appointmentId: req.params.appointmentId,
        requester: req.user,
        engineerId: req.body?.engineerId,
        scheduledStart: req.body?.scheduledStart,
        category: req.body?.category,
        mode: req.body?.mode
      });

      return res.status(200).json({
        success: true,
        message: "Appointment rescheduled successfully.",
        appointment
      });
    } catch (error) {
      if (
        error.code === "APPOINTMENT_NOT_FOUND" ||
        error.code === "ENGINEER_NOT_FOUND"
      ) {
        return res.status(404).json({ success: false, message: error.message });
      }
      if (error.code === "FORBIDDEN") {
        return res.status(403).json({ success: false, message: error.message });
      }
      if (
        error.code === "APPOINTMENT_SLOT_TAKEN" ||
        error.code === "SAME_APPOINTMENT_SLOT" ||
        error.code === "INVALID_APPOINTMENT_STATUS" ||
        error.code === "APPOINTMENT_CONCURRENT_MODIFICATION"
      ) {
        return res.status(409).json({ success: false, message: error.message });
      }
      if (
        error.code === "APPOINTMENT_VALIDATION_ERROR" ||
        error.code === "INVALID_APPOINTMENT_DURATION"
      ) {
        return res.status(400).json({ success: false, message: error.message });
      }
      return next(error);
    }
  });

  return router;
}
