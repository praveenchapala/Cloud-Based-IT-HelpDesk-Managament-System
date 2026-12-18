import { createHash, randomUUID } from "node:crypto";
import {
  GetCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";

import { dynamoDB, TABLE_NAME } from "./dynamodb.js";

const APPOINTMENT_TYPE = "APPOINTMENT";
const SLOT_TYPE = "APPOINTMENT_SLOT";
const MAX_ID_ATTEMPTS = 100;

function generateNumericId(seed, attempt = 0) {
  const hash = createHash("sha256")
    .update(`${seed}:${attempt}`)
    .digest();

  return hash.readUIntBE(0, 6) + 1;
}

function createError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function isTransactionConflict(error) {
  return (
    error?.name === "TransactionCanceledException" ||
    error?.name === "ConditionalCheckFailedException"
  );
}

async function scanByRecordType(recordType) {
  const records = [];
  let lastEvaluatedKey;

  do {
    const result = await dynamoDB.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: "#recordType = :recordType",
        ExpressionAttributeNames: { "#recordType": "recordType" },
        ExpressionAttributeValues: { ":recordType": recordType },
        ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {})
      })
    );

    records.push(...(result.Items || []));
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return records;
}

export async function getAppointments() {
  return scanByRecordType(APPOINTMENT_TYPE);
}

export async function getAppointmentById(appointmentId) {
  const appointments = await getAppointments();
  return appointments.find(item => item.appointmentId === appointmentId) || null;
}

export async function getAppointmentSlots() {
  return scanByRecordType(SLOT_TYPE);
}

async function findAvailableSlotRecordId(slotKey) {
  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    const id = generateNumericId(`APPOINTMENT_SLOT:${slotKey}`, attempt);
    const result = await dynamoDB.send(
      new GetCommand({ TableName: TABLE_NAME, Key: { id } })
    );

    if (!result.Item) return id;

    if (result.Item.slotKey === slotKey) {
      throw createError(
        "This appointment slot is already booked.",
        "APPOINTMENT_SLOT_TAKEN"
      );
    }
    // A different record occupies this numeric key. Try the next deterministic key.
  }

  throw createError(
    "Unable to allocate an appointment slot identifier.",
    "APPOINTMENT_SLOT_ID_ALLOCATION_FAILED"
  );
}

export async function createAppointmentWithSlot(data) {
  const appointmentId = randomUUID();
  const startTime = new Date(data.scheduledStart);
  const endTime = new Date(data.scheduledEnd);

  if (
    Number.isNaN(startTime.getTime()) ||
    Number.isNaN(endTime.getTime()) ||
    endTime.getTime() - startTime.getTime() !== 30 * 60 * 1000
  ) {
    throw createError(
      "Appointments must have a valid 30-minute time interval.",
      "INVALID_APPOINTMENT_DURATION"
    );
  }

  const slotKey = `${data.engineerId}#${startTime.toISOString()}`;

  for (let slotAttempt = 0; slotAttempt < MAX_ID_ATTEMPTS; slotAttempt++) {
    const slotRecordId = await findAvailableSlotRecordId(slotKey);

    for (
      let appointmentAttempt = 0;
      appointmentAttempt < MAX_ID_ATTEMPTS;
      appointmentAttempt++
    ) {
      const now = new Date().toISOString();
      const appointment = {
        id: generateNumericId(`APPOINTMENT:${appointmentId}`, appointmentAttempt),
        recordType: APPOINTMENT_TYPE,
        appointmentId,
        slotRecordId,
        slotKey,
        employeeId: data.employeeId,
        employeeName: data.employeeName,
        employeeEmail: data.employeeEmail,
        engineerId: data.engineerId,
        engineerName: data.engineerName,
        engineerEmail: data.engineerEmail,
        ...(data.ticketId ? { ticketId: data.ticketId } : {}),
        title: data.title,
        description: data.description || "",
        category: data.category,
        mode: data.mode,
        scheduledStart: startTime.toISOString(),
        scheduledEnd: endTime.toISOString(),
        durationMinutes: 30,
        timezone: "Asia/Kolkata",
        status: "CONFIRMED",
        createdAt: now,
        updatedAt: now,
        version: 1
      };

      const slotReservation = {
        id: slotRecordId,
        recordType: SLOT_TYPE,
        slotKey,
        engineerId: data.engineerId,
        appointmentId,
        scheduledStart: startTime.toISOString(),
        scheduledEnd: endTime.toISOString(),
        createdAt: now
      };

      try {
        await dynamoDB.send(
          new TransactWriteCommand({
            TransactItems: [
              {
                Put: {
                  TableName: TABLE_NAME,
                  Item: appointment,
                  ConditionExpression: "attribute_not_exists(id)"
                }
              },
              {
                Put: {
                  TableName: TABLE_NAME,
                  Item: slotReservation,
                  ConditionExpression: "attribute_not_exists(id)"
                }
              }
            ]
          })
        );

        return appointment;
      } catch (error) {
        if (!isTransactionConflict(error)) throw error;

        const slotResult = await dynamoDB.send(
          new GetCommand({ TableName: TABLE_NAME, Key: { id: slotRecordId } })
        );

        if (slotResult.Item?.slotKey === slotKey) {
          throw createError(
            "This appointment slot has just been booked.",
            "APPOINTMENT_SLOT_TAKEN"
          );
        }

        if (slotResult.Item) {
          // A different record won a numeric-key collision. Recalculate the slot key.
          break;
        }
        // Slot key remains free: retry with a different appointment numeric ID.
      }
    }
  }

  throw createError(
    "Unable to allocate unique appointment identifiers.",
    "APPOINTMENT_ID_ALLOCATION_FAILED"
  );
}

export async function updateAppointmentStatus(
  appointment,
  status,
  expectedStatus
) {
  const now = new Date().toISOString();
  const result = await dynamoDB.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { id: appointment.id },
      UpdateExpression:
        "SET #status = :status, #updatedAt = :updatedAt, #version = :nextVersion",
      ConditionExpression:
        "#recordType = :recordType AND #version = :currentVersion AND #status = :expectedStatus",
      ExpressionAttributeNames: {
        "#recordType": "recordType",
        "#status": "status",
        "#updatedAt": "updatedAt",
        "#version": "version"
      },
      ExpressionAttributeValues: {
        ":recordType": APPOINTMENT_TYPE,
        ":status": status,
        ":updatedAt": now,
        ":currentVersion": appointment.version || 1,
        ":nextVersion": (appointment.version || 1) + 1,
        ":expectedStatus": expectedStatus
      },
      ReturnValues: "ALL_NEW"
    })
  );

  return result.Attributes;
}

export async function cancelAppointmentWithSlot(appointment) {
  const now = new Date().toISOString();

  try {
    await dynamoDB.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: TABLE_NAME,
              Key: { id: appointment.id },
              UpdateExpression:
                "SET #status = :cancelled, #updatedAt = :updatedAt, #cancelledAt = :cancelledAt, #version = :nextVersion",
              ConditionExpression:
                "#recordType = :recordType AND #version = :currentVersion AND #status = :confirmed",
              ExpressionAttributeNames: {
                "#recordType": "recordType",
                "#status": "status",
                "#updatedAt": "updatedAt",
                "#cancelledAt": "cancelledAt",
                "#version": "version"
              },
              ExpressionAttributeValues: {
                ":recordType": APPOINTMENT_TYPE,
                ":confirmed": "CONFIRMED",
                ":cancelled": "CANCELLED",
                ":updatedAt": now,
                ":cancelledAt": now,
                ":currentVersion": appointment.version || 1,
                ":nextVersion": (appointment.version || 1) + 1
              }
            }
          },
          {
            Delete: {
              TableName: TABLE_NAME,
              Key: { id: appointment.slotRecordId },
              ConditionExpression:
                "#recordType = :slotType AND #appointmentId = :appointmentId",
              ExpressionAttributeNames: {
                "#recordType": "recordType",
                "#appointmentId": "appointmentId"
              },
              ExpressionAttributeValues: {
                ":slotType": SLOT_TYPE,
                ":appointmentId": appointment.appointmentId
              }
            }
          }
        ]
      })
    );
  } catch (error) {
    if (isTransactionConflict(error)) {
      throw createError(
        "Appointment changed before cancellation completed. Refresh and try again.",
        "APPOINTMENT_CONCURRENT_MODIFICATION"
      );
    }
    throw error;
  }

  return {
    ...appointment,
    status: "CANCELLED",
    updatedAt: now,
    cancelledAt: now,
    version: (appointment.version || 1) + 1
  };
}

export async function rescheduleAppointmentWithSlot(appointment, data) {
  const startDate = new Date(data.scheduledStart);
  const endDate = new Date(data.scheduledEnd);

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate.getTime() - startDate.getTime() !== 30 * 60 * 1000
  ) {
    throw createError(
      "Invalid appointment time interval.",
      "INVALID_APPOINTMENT_DURATION"
    );
  }

  const slotKey = `${data.engineerId}#${startDate.toISOString()}`;

  if (slotKey === appointment.slotKey) {
    throw createError(
      "The selected appointment time has not changed.",
      "SAME_APPOINTMENT_SLOT"
    );
  }

  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    const newSlotRecordId = await findAvailableSlotRecordId(slotKey);
    const now = new Date().toISOString();
    const nextVersion = (appointment.version || 1) + 1;

    const updatedAppointment = {
      ...appointment,
      engineerId: data.engineerId,
      engineerName: data.engineerName,
      engineerEmail: data.engineerEmail,
      scheduledStart: startDate.toISOString(),
      scheduledEnd: endDate.toISOString(),
      slotRecordId: newSlotRecordId,
      slotKey,
      category: data.category,
      mode: data.mode,
      updatedAt: now,
      version: nextVersion
    };

    const newSlotReservation = {
      id: newSlotRecordId,
      recordType: SLOT_TYPE,
      slotKey,
      engineerId: data.engineerId,
      appointmentId: appointment.appointmentId,
      scheduledStart: startDate.toISOString(),
      scheduledEnd: endDate.toISOString(),
      createdAt: now
    };

    try {
      await dynamoDB.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: TABLE_NAME,
                Key: { id: appointment.id },
                UpdateExpression: `
                  SET #engineerId = :engineerId,
                      #engineerName = :engineerName,
                      #engineerEmail = :engineerEmail,
                      #scheduledStart = :scheduledStart,
                      #scheduledEnd = :scheduledEnd,
                      #slotRecordId = :slotRecordId,
                      #slotKey = :slotKey,
                      #category = :category,
                      #mode = :mode,
                      #updatedAt = :updatedAt,
                      #version = :nextVersion
                `,
                ConditionExpression:
                  "#recordType = :recordType AND #version = :currentVersion AND #status = :confirmed",
                ExpressionAttributeNames: {
                  "#recordType": "recordType",
                  "#status": "status",
                  "#engineerId": "engineerId",
                  "#engineerName": "engineerName",
                  "#engineerEmail": "engineerEmail",
                  "#scheduledStart": "scheduledStart",
                  "#scheduledEnd": "scheduledEnd",
                  "#slotRecordId": "slotRecordId",
                  "#slotKey": "slotKey",
                  "#category": "category",
                  "#mode": "mode",
                  "#updatedAt": "updatedAt",
                  "#version": "version"
                },
                ExpressionAttributeValues: {
                  ":recordType": APPOINTMENT_TYPE,
                  ":confirmed": "CONFIRMED",
                  ":currentVersion": appointment.version || 1,
                  ":nextVersion": nextVersion,
                  ":engineerId": data.engineerId,
                  ":engineerName": data.engineerName,
                  ":engineerEmail": data.engineerEmail,
                  ":scheduledStart": startDate.toISOString(),
                  ":scheduledEnd": endDate.toISOString(),
                  ":slotRecordId": newSlotRecordId,
                  ":slotKey": slotKey,
                  ":category": data.category,
                  ":mode": data.mode,
                  ":updatedAt": now
                }
              }
            },
            {
              Delete: {
                TableName: TABLE_NAME,
                Key: { id: appointment.slotRecordId },
                ConditionExpression:
                  "#recordType = :slotType AND #appointmentId = :appointmentId",
                ExpressionAttributeNames: {
                  "#recordType": "recordType",
                  "#appointmentId": "appointmentId"
                },
                ExpressionAttributeValues: {
                  ":slotType": SLOT_TYPE,
                  ":appointmentId": appointment.appointmentId
                }
              }
            },
            {
              Put: {
                TableName: TABLE_NAME,
                Item: newSlotReservation,
                ConditionExpression: "attribute_not_exists(id)"
              }
            }
          ]
        })
      );

      return updatedAppointment;
    } catch (error) {
      if (!isTransactionConflict(error)) throw error;

      const slotResult = await dynamoDB.send(
        new GetCommand({ TableName: TABLE_NAME, Key: { id: newSlotRecordId } })
      );

      if (slotResult.Item?.slotKey === slotKey) {
        throw createError(
          "The selected engineer already has an appointment at this time.",
          "APPOINTMENT_SLOT_TAKEN"
        );
      }

      if (slotResult.Item) {
        // Numeric ID collision with another record. Try another deterministic key.
        continue;
      }

      // The slot ID was free, so the old appointment/version/slot condition failed.
      throw createError(
        "Appointment changed before rescheduling completed. Refresh and try again.",
        "APPOINTMENT_CONCURRENT_MODIFICATION"
      );
    }
  }

  throw createError(
    "Unable to allocate a unique appointment slot identifier.",
    "APPOINTMENT_SLOT_ID_ALLOCATION_FAILED"
  );
}
