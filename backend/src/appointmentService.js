import {
  createAppointmentWithSlot,
  getAppointmentSlots,
  getAppointments,
  getAppointmentById,
  updateAppointmentStatus,
  cancelAppointmentWithSlot,
  rescheduleAppointmentWithSlot
} from "./appointmentRepository.js";

import { findSupportEngineers } from "./userRepository.js";

const TIMEZONE = "Asia/Kolkata";
const APPOINTMENT_DURATION = 30;
const WORK_START_HOUR = 9;
const WORK_END_HOUR = 17;
const LUNCH_START_HOUR = 13;
const LUNCH_END_HOUR = 14;

function createError(message, code = "APPOINTMENT_VALIDATION_ERROR") {
  const error = new Error(message);
  error.code = code;
  return error;
}

function getISTParts(date) {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: TIMEZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);

  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}

function isValidWorkingDay(date) {
  return ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(
    getISTParts(date).weekday
  );
}

function validateAppointmentTime(startDate) {
  if (Number.isNaN(startDate.getTime())) {
    throw createError("Invalid appointment date or time.");
  }

  if (startDate.getTime() <= Date.now()) {
    throw createError("Appointment must be scheduled in the future.");
  }

  const parts = getISTParts(startDate);
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  const second = Number(parts.second);

  if (!isValidWorkingDay(startDate)) {
    throw createError("Appointments are available Monday to Friday only.");
  }

  if (![0, 30].includes(minute) || second !== 0) {
    throw createError("Choose a 30-minute aligned appointment slot.");
  }

  if (hour < WORK_START_HOUR || hour >= WORK_END_HOUR) {
    throw createError("Appointments are available between 9 AM and 5 PM.");
  }

  if (hour >= LUNCH_START_HOUR && hour < LUNCH_END_HOUR) {
    throw createError("Appointments are unavailable between 1 PM and 2 PM.");
  }

  const endDate = new Date(
    startDate.getTime() + APPOINTMENT_DURATION * 60 * 1000
  );
  const endParts = getISTParts(endDate);
  const endHour = Number(endParts.hour);
  const endMinute = Number(endParts.minute);

  if (endHour > WORK_END_HOUR || (endHour === WORK_END_HOUR && endMinute > 0)) {
    throw createError("Appointment must finish by 5 PM.");
  }

  return endDate;
}

function engineerIsAvailable(engineer) {
  return (
    Number(engineer.is_active) === 1 &&
    String(engineer.availabilityStatus || "").toUpperCase() === "AVAILABLE"
  );
}

function engineerCanHandleCategory(engineer, category) {
  const requestedCategory = String(category || "").trim().toLowerCase();
  if (!requestedCategory) return false;

  const skills = Array.isArray(engineer.skills) ? engineer.skills : [];
  const searchableValues = [
    ...skills,
    engineer.supportDepartment || ""
  ]
    .map(value => String(value).trim().toLowerCase())
    .filter(Boolean);

  return searchableValues.some(value =>
    value.includes(requestedCategory) || requestedCategory.includes(value)
  );
}

function getEngineerId(engineer) {
  return String(engineer.userId);
}

function validateCategory(category) {
  if (typeof category !== "string" || !category.trim()) {
    throw createError("Appointment category is required.");
  }
}

function validateMode(mode) {
  if (!["REMOTE", "IN_PERSON"].includes(mode)) {
    throw createError("Appointment mode must be REMOTE or IN_PERSON.");
  }
}

function assertRequesterCanManage(appointment, requester, action) {
  const isAdmin = requester?.role === "ADMIN";
  const isOwner = appointment.employeeId === String(requester?.id);

  if (!isAdmin && !isOwner) {
    throw createError(
      `You are not authorized to ${action} this appointment.`,
      "FORBIDDEN"
    );
  }
}

export async function getAvailableAppointmentSlots({ date, category }) {
  validateCategory(category);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) {
    throw createError("Date must use YYYY-MM-DD format.");
  }

  const dateCheck = new Date(`${date}T12:00:00+05:30`);
  if (
    Number.isNaN(dateCheck.getTime()) ||
    new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(dateCheck) !== date
  ) {
    throw createError("Invalid appointment date.");
  }

  const [engineers, existingSlots] = await Promise.all([
    findSupportEngineers(),
    getAppointmentSlots()
  ]);

  const eligibleEngineers = engineers.filter(engineer =>
    engineerIsAvailable(engineer) && engineerCanHandleCategory(engineer, category)
  );

  if (eligibleEngineers.length === 0) return [];

  const bookedKeys = new Set(existingSlots.map(slot => slot.slotKey));
  const availableSlots = [];

  for (let hour = WORK_START_HOUR; hour < WORK_END_HOUR; hour++) {
    for (const minute of [0, 30]) {
      if (hour >= LUNCH_START_HOUR && hour < LUNCH_END_HOUR) continue;

      const displayTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      const scheduledStart = new Date(`${date}T${displayTime}:00+05:30`);

      let scheduledEnd;
      try {
        scheduledEnd = validateAppointmentTime(scheduledStart);
      } catch {
        continue;
      }

      const availableEngineers = eligibleEngineers.filter(engineer => {
        const slotKey = `${getEngineerId(engineer)}#${scheduledStart.toISOString()}`;
        return !bookedKeys.has(slotKey);
      });

      if (availableEngineers.length) {
        availableSlots.push({
          scheduledStart: scheduledStart.toISOString(),
          scheduledEnd: scheduledEnd.toISOString(),
          displayTime,
          engineers: availableEngineers.map(engineer => ({
            engineerId: getEngineerId(engineer),
            engineerName: engineer.name,
            skills: engineer.skills || [],
            supportDepartment: engineer.supportDepartment || ""
          }))
        });
      }
    }
  }

  return availableSlots;
}

export async function bookAppointment({
  employee,
  engineerId,
  title,
  description,
  category,
  mode,
  scheduledStart,
  ticketId
}) {
  validateCategory(category);

  if (!engineerId) throw createError("Please select a support engineer.");
  if (typeof title !== "string" || !title.trim()) {
    throw createError("Appointment title is required.");
  }
  if (!employee?.id || !employee?.name || !employee?.email) {
    throw createError(
      "Authenticated employee information is incomplete.",
      "INVALID_EMPLOYEE_CONTEXT"
    );
  }
  validateMode(mode);

  const startDate = new Date(scheduledStart);
  const endDate = validateAppointmentTime(startDate);
  const engineers = await findSupportEngineers();
  const selectedEngineer = engineers.find(
    engineer => getEngineerId(engineer) === String(engineerId)
  );

  if (!selectedEngineer) {
    throw createError("Selected support engineer was not found.", "ENGINEER_NOT_FOUND");
  }
  if (!engineerIsAvailable(selectedEngineer)) {
    throw createError("Selected engineer is currently unavailable.");
  }
  if (!engineerCanHandleCategory(selectedEngineer, category)) {
    throw createError(
      "Selected engineer does not have the required skills for this category."
    );
  }

  const existingAppointments = await getAppointments();
  const hasConflict = existingAppointments.some(appointment => {
    if (
      appointment.engineerId !== String(engineerId) ||
      !["CONFIRMED", "IN_PROGRESS"].includes(appointment.status)
    ) return false;

    const existingStart = new Date(appointment.scheduledStart).getTime();
    const existingEnd = new Date(appointment.scheduledEnd).getTime();
    return startDate.getTime() < existingEnd && endDate.getTime() > existingStart;
  });

  if (hasConflict) {
    throw createError(
      "Selected engineer already has an appointment at this time.",
      "APPOINTMENT_SLOT_TAKEN"
    );
  }

  return createAppointmentWithSlot({
    employeeId: String(employee.id),
    employeeName: employee.name,
    employeeEmail: employee.email,
    engineerId: getEngineerId(selectedEngineer),
    engineerName: selectedEngineer.name,
    engineerEmail: selectedEngineer.email,
    title: title.trim(),
    description: typeof description === "string" ? description.trim() : "",
    category: category.trim(),
    mode,
    scheduledStart: startDate.toISOString(),
    scheduledEnd: endDate.toISOString(),
    ...(ticketId ? { ticketId } : {})
  });
}

export async function cancelAppointment({ appointmentId, requester }) {
  const appointment = await getAppointmentById(appointmentId);

  if (!appointment) {
    throw createError("Appointment not found.", "APPOINTMENT_NOT_FOUND");
  }

  assertRequesterCanManage(appointment, requester, "cancel");

  if (appointment.status !== "CONFIRMED") {
    throw createError(
      "Only confirmed appointments can be cancelled.",
      "INVALID_APPOINTMENT_STATUS"
    );
  }

  return cancelAppointmentWithSlot(appointment);
}

export async function rescheduleAppointment({
  appointmentId,
  requester,
  engineerId,
  scheduledStart,
  category,
  mode
}) {
  const appointment = await getAppointmentById(appointmentId);

  if (!appointment) {
    throw createError("Appointment not found.", "APPOINTMENT_NOT_FOUND");
  }

  assertRequesterCanManage(appointment, requester, "reschedule");

  if (appointment.status !== "CONFIRMED") {
    throw createError(
      "Only confirmed appointments can be rescheduled.",
      "INVALID_APPOINTMENT_STATUS"
    );
  }

  const requestedCategory = category || appointment.category;
  const requestedMode = mode || appointment.mode;
  const requestedEngineerId = String(engineerId || appointment.engineerId);

  validateMode(requestedMode);
  validateCategory(requestedCategory);

  const startDate = new Date(scheduledStart);
  const endDate = validateAppointmentTime(startDate);
  const engineers = await findSupportEngineers();
  const selectedEngineer = engineers.find(
    engineer => getEngineerId(engineer) === requestedEngineerId
  );

  if (!selectedEngineer) {
    throw createError("Selected support engineer was not found.", "ENGINEER_NOT_FOUND");
  }
  if (!engineerIsAvailable(selectedEngineer)) {
    throw createError("Selected engineer is currently unavailable.");
  }
  if (!engineerCanHandleCategory(selectedEngineer, requestedCategory)) {
    throw createError("Selected engineer does not have the required skills.");
  }

  const appointments = await getAppointments();
  const hasConflict = appointments.some(existing => {
    if (
      existing.appointmentId === appointment.appointmentId ||
      existing.engineerId !== requestedEngineerId ||
      !["CONFIRMED", "IN_PROGRESS"].includes(existing.status)
    ) {
      return false;
    }

    const existingStart = new Date(existing.scheduledStart).getTime();
    const existingEnd = new Date(existing.scheduledEnd).getTime();

    return startDate.getTime() < existingEnd && endDate.getTime() > existingStart;
  });

  if (hasConflict) {
    throw createError(
      "Selected engineer already has an appointment at this time.",
      "APPOINTMENT_SLOT_TAKEN"
    );
  }

  return rescheduleAppointmentWithSlot(appointment, {
    engineerId: getEngineerId(selectedEngineer),
    engineerName: selectedEngineer.name,
    engineerEmail: selectedEngineer.email,
    scheduledStart: startDate.toISOString(),
    scheduledEnd: endDate.toISOString(),
    category: requestedCategory,
    mode: requestedMode
  });
}


// -----------------------------------------------------------------------------
// SUPPORT ENGINEER DASHBOARD
// -----------------------------------------------------------------------------

export async function getEngineerAppointments(requester) {
  if (requester?.role !== "SUPPORT_ENGINEER" || !requester?.id) {
    throw createError(
      "Only support engineers can access this resource.",
      "FORBIDDEN"
    );
  }

  const appointments = await getAppointments();

  return appointments
    .filter(
      appointment =>
        appointment.engineerId === String(requester.id)
    )
    .sort(
      (a, b) =>
        new Date(a.scheduledStart).getTime() -
        new Date(b.scheduledStart).getTime()
    );
}

export async function getEngineerAppointmentById({
  appointmentId,
  requester
}) {
  if (requester?.role !== "SUPPORT_ENGINEER" || !requester?.id) {
    throw createError(
      "Only support engineers can access this resource.",
      "FORBIDDEN"
    );
  }

  const appointment = await getAppointmentById(appointmentId);

  if (!appointment) {
    throw createError("Appointment not found.", "APPOINTMENT_NOT_FOUND");
  }

  if (appointment.engineerId !== String(requester.id)) {
    throw createError(
      "You are not assigned to this appointment.",
      "FORBIDDEN"
    );
  }

  return appointment;
}

export async function updateEngineerAppointmentStatus({
  appointmentId,
  requester,
  status
}) {
  const appointment = await getEngineerAppointmentById({
    appointmentId,
    requester
  });

  const allowedTransitions = {
    CONFIRMED: ["IN_PROGRESS", "NO_SHOW"],
    IN_PROGRESS: ["COMPLETED"]
  };

  const allowedStatuses = allowedTransitions[appointment.status] || [];

  if (!allowedStatuses.includes(status)) {
    throw createError(
      `Cannot change appointment status from ${appointment.status} to ${status}.`,
      "INVALID_APPOINTMENT_STATUS"
    );
  }

  try {
    return await updateAppointmentStatus(
      appointment,
      status,
      appointment.status
    );
  } catch (error) {
    if (
      error?.name === "ConditionalCheckFailedException" ||
      error?.name === "TransactionCanceledException"
    ) {
      throw createError(
        "Appointment was updated by another request. Refresh and try again.",
        "APPOINTMENT_CONCURRENT_MODIFICATION"
      );
    }
    throw error;
  }
}
