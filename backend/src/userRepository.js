
import { randomUUID, createHash } from "node:crypto";

import {
  GetCommand,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  TransactWriteCommand
} from "@aws-sdk/lib-dynamodb";

import { dynamoDB, TABLE_NAME } from "./dynamodb.js";

const USER_RECORD_TYPE = "USER";

export const VALID_AVAILABILITY_STATUSES = [
  "AVAILABLE",
  "BUSY",
  "UNAVAILABLE"
];

// Generate a deterministic numeric DynamoDB partition key.
function generateUserPartitionKey(email, attempt = 0) {
  const hash = createHash("sha256")
    .update(`${email}:${attempt}`)
    .digest();

  return hash.readUIntBE(0, 6) + 1;
}

// Scan user records with pagination support.
async function scanUsers(
  filterExpression,
  expressionValues,
  expressionNames = {}
) {
  const users = [];
  let lastEvaluatedKey;

  do {
    const result = await dynamoDB.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: filterExpression,
        ExpressionAttributeValues: expressionValues,
        ...(Object.keys(expressionNames).length > 0
          ? { ExpressionAttributeNames: expressionNames }
          : {}),
        ...(lastEvaluatedKey
          ? { ExclusiveStartKey: lastEvaluatedKey }
          : {})
      })
    );

    users.push(...(result.Items || []));
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return users;
}

// Find a user by email.
// Supports both new deterministic IDs and existing legacy IDs.
export async function findUserByEmail(email) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();

  if (!normalizedEmail) return null;

  // STEP 1: Try direct DynamoDB partition-key lookups.
  for (let attempt = 0; attempt < 100; attempt++) {
    const id = generateUserPartitionKey(
      normalizedEmail,
      attempt
    );

    const result = await dynamoDB.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { id }
      })
    );

    const item = result.Item;

    if (
      item?.recordType === USER_RECORD_TYPE &&
      String(item.email || "").trim().toLowerCase() ===
        normalizedEmail
    ) {
      return item;
    }

    // Registration stops at the first unused key.
    // Continue to the legacy lookup if that key is unused.
    if (!item) break;
  }

  // STEP 2: Legacy fallback.
  // Older accounts may have IDs generated using a different method.
  // Scan the table to find those accounts by email.
  const legacyUsers = await scanUsers(
    "#recordType = :userType AND #email = :email",
    {
      ":userType": USER_RECORD_TYPE,
      ":email": normalizedEmail
    },
    {
      "#recordType": "recordType",
      "#email": "email"
    }
  );

  return legacyUsers[0] || null;
}

// Find user using the stable application UUID.
export async function findUserByUserId(userId) {
  if (!userId) return null;

  const users = await scanUsers(
    "#recordType = :userType AND #userId = :userId",
    {
      ":userType": USER_RECORD_TYPE,
      ":userId": userId
    },
    {
      "#recordType": "recordType",
      "#userId": "userId"
    }
  );

  return users[0] || null;
}

// Find active administrators and support engineers.
export async function findActiveStaff(excludedUserId = "") {
  const users = await scanUsers(
    "#recordType = :userType AND #isActive = :active AND (#role = :admin OR #role = :support)",
    {
      ":userType": USER_RECORD_TYPE,
      ":active": 1,
      ":admin": "ADMIN",
      ":support": "SUPPORT_ENGINEER"
    },
    {
      "#recordType": "recordType",
      "#isActive": "is_active",
      "#role": "role"
    }
  );

  return users.filter(
    user => user.userId !== excludedUserId
  );
}

// Find active administrators.
export async function findActiveAdmins() {
  return scanUsers(
    "#recordType = :userType AND #isActive = :active AND #role = :admin",
    {
      ":userType": USER_RECORD_TYPE,
      ":active": 1,
      ":admin": "ADMIN"
    },
    {
      "#recordType": "recordType",
      "#isActive": "is_active",
      "#role": "role"
    }
  );
}

// Find an active support engineer by email.
export async function findActiveSupportEngineer(email) {
  const user = await findUserByEmail(email);

  if (
    !user ||
    user.role !== "SUPPORT_ENGINEER" ||
    Number(user.is_active) !== 1
  ) {
    return null;
  }

  return user;
}

// Find all support engineers.
export async function findSupportEngineers() {
  const users = await scanUsers(
    "#recordType = :userType AND #role = :support",
    {
      ":userType": USER_RECORD_TYPE,
      ":support": "SUPPORT_ENGINEER"
    },
    {
      "#recordType": "recordType",
      "#role": "role"
    }
  );

  return users.sort((a, b) =>
    String(a.name || "").localeCompare(
      String(b.name || "")
    )
  );
}

// Update support engineer profile.
export async function updateTechnicianProfile(
  userId,
  { skills, supportDepartment, maxActiveTickets }
) {
  const user = await findUserByUserId(userId);

  if (
    !user ||
    user.recordType !== USER_RECORD_TYPE ||
    user.role !== "SUPPORT_ENGINEER"
  ) {
    return null;
  }

  const result = await dynamoDB.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { id: user.id },
      UpdateExpression: `
        SET #skills = :skills,
            #department = :department,
            #capacity = :capacity
      `,
      ConditionExpression:
        "#recordType = :recordType AND #userId = :userId AND #role = :role",
      ExpressionAttributeNames: {
        "#skills": "skills",
        "#department": "supportDepartment",
        "#capacity": "maxActiveTickets",
        "#recordType": "recordType",
        "#userId": "userId",
        "#role": "role"
      },
      ExpressionAttributeValues: {
        ":skills": skills,
        ":department": supportDepartment,
        ":capacity": maxActiveTickets,
        ":recordType": USER_RECORD_TYPE,
        ":userId": userId,
        ":role": "SUPPORT_ENGINEER"
      },
      ReturnValues: "ALL_NEW"
    })
  );

  return result.Attributes;
}

// Update support engineer availability.
export async function updateTechnicianAvailability(
  userId,
  availabilityStatus
) {
  if (!VALID_AVAILABILITY_STATUSES.includes(availabilityStatus)) {
    throw new Error(
      "Invalid technician availability status."
    );
  }

  const user = await findUserByUserId(userId);

  if (
    !user ||
    user.recordType !== USER_RECORD_TYPE ||
    user.role !== "SUPPORT_ENGINEER"
  ) {
    return null;
  }

  const result = await dynamoDB.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { id: user.id },
      UpdateExpression:
        "SET #availability = :availability",
      ConditionExpression:
        "#recordType = :recordType AND #userId = :userId AND #role = :role",
      ExpressionAttributeNames: {
        "#availability": "availabilityStatus",
        "#recordType": "recordType",
        "#userId": "userId",
        "#role": "role"
      },
      ExpressionAttributeValues: {
        ":availability": availabilityStatus,
        ":recordType": USER_RECORD_TYPE,
        ":userId": userId,
        ":role": "SUPPORT_ENGINEER"
      },
      ReturnValues: "ALL_NEW"
    })
  );

  return result.Attributes;
}

// Create a new user.
export async function createUser({
  name,
  email,
  passwordHash,
  role = "EMPLOYEE"
}) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();

  if (!name || !normalizedEmail || !passwordHash) {
    throw new Error(
      "Name, email and password hash are required."
    );
  }

  const allowedRoles = [
    "ADMIN",
    "SUPPORT_ENGINEER",
    "EMPLOYEE"
  ];

  if (!allowedRoles.includes(role)) {
    throw new Error("Invalid user role.");
  }

  // Check both new and legacy accounts before registration.
  const existingUser = await findUserByEmail(
    normalizedEmail
  );

  if (existingUser) {
    const error = new Error(
      "An account with this email already exists"
    );
    error.code = "USER_EMAIL_EXISTS";
    throw error;
  }

  const userId = randomUUID();

  // Allocate a unique deterministic partition key.
  for (let attempt = 0; attempt < 100; attempt++) {
    const item = {
      id: generateUserPartitionKey(
        normalizedEmail,
        attempt
      ),
      recordType: USER_RECORD_TYPE,
      userId,
      sourceId: userId,
      name: name.trim(),
      email: normalizedEmail,
      password_hash: passwordHash,
      role,
      is_active: 1,
      sessionVersion: 0,
      created_at: new Date().toISOString()
    };

    try {
      await dynamoDB.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: item,
          ConditionExpression: "attribute_not_exists(id)"
        })
      );

      return item;
    } catch (error) {
      if (
        error.name === "ConditionalCheckFailedException"
      ) {
        // Another record already occupies this numeric ID.
        // Check whether it is actually a duplicate account.
        const duplicate = await findUserByEmail(
          normalizedEmail
        );

        if (duplicate) {
          const duplicateError = new Error(
            "An account with this email already exists"
          );
          duplicateError.code = "USER_EMAIL_EXISTS";
          throw duplicateError;
        }

        continue;
      }

      throw error;
    }
  }

  const error = new Error(
    "Unable to allocate a unique DynamoDB user ID."
  );

  error.code = "USER_ID_ALLOCATION_FAILED";

  throw error;
}

// Update a user's basic profile fields.
export async function updateUserProfile(userId, { name, profileImageUrl }) {
  const user = await findUserByUserId(userId);
  if (!user || user.recordType !== USER_RECORD_TYPE) return null;

  const result = await dynamoDB.send(new UpdateCommand({
    TableName: TABLE_NAME,
    Key: { id: user.id },
    UpdateExpression: "SET #name = :name, #profileImageUrl = :profileImageUrl",
    ConditionExpression: "#recordType = :recordType AND #userId = :userId",
    ExpressionAttributeNames: {
      "#name": "name",
      "#profileImageUrl": "profileImageUrl",
      "#recordType": "recordType",
      "#userId": "userId"
    },
    ExpressionAttributeValues: {
      ":name": name,
      ":profileImageUrl": profileImageUrl ?? null,
      ":recordType": USER_RECORD_TYPE,
      ":userId": userId
    },
    ReturnValues: "ALL_NEW"
  }));

  return result.Attributes;
}

// Convert DynamoDB user record to public user object.
export function toPublicUser(user) {
  if (!user) return null;

  return {
    id: user.userId,
    name: user.name,
    profileImageUrl: user.profileImageUrl || null,
    email: user.email,
    role: user.role,
    is_active: Number(user.is_active),
    sessionVersion: Number(user.sessionVersion) || 0,
    created_at: user.created_at,
    skills: Array.isArray(user.skills)
      ? user.skills
      : [],
    supportDepartment:
      user.supportDepartment || null,
    availabilityStatus:
      user.availabilityStatus || "UNAVAILABLE",
    maxActiveTickets:
      Number(user.maxActiveTickets) || 0
  };
}


// Store only a SHA-256 hash of each reset token; never persist the raw token.
export async function storePasswordResetToken(userId, tokenHash, expiresAt) {
  const user = await findUserByUserId(userId);
  if (!user || user.recordType !== USER_RECORD_TYPE) return null;
  const result = await dynamoDB.send(new UpdateCommand({
    TableName: TABLE_NAME,
    Key: { id: user.id },
    UpdateExpression: "SET #tokenHash = :tokenHash, #expiresAt = :expiresAt",
    ConditionExpression: "#recordType = :recordType AND #userId = :userId",
    ExpressionAttributeNames: {
      "#tokenHash": "passwordResetTokenHash",
      "#expiresAt": "passwordResetExpiresAt",
      "#recordType": "recordType",
      "#userId": "userId"
    },
    ExpressionAttributeValues: {
      ":tokenHash": tokenHash,
      ":expiresAt": expiresAt,
      ":recordType": USER_RECORD_TYPE,
      ":userId": userId
    },
    ReturnValues: "ALL_NEW"
  }));
  return result.Attributes;
}

// Conditional update ensures a reset token can be consumed only once.
export async function consumePasswordResetToken(tokenHash, passwordHash, now = Date.now()) {
  const matches = await scanUsers(
    "#recordType = :type AND #tokenHash = :hash",
    { ":type": USER_RECORD_TYPE, ":hash": tokenHash },
    { "#recordType": "recordType", "#tokenHash": "passwordResetTokenHash" }
  );
  const user = matches.find(item => Number(item.passwordResetExpiresAt) > now);
  if (!user) return false;
  try {
    await dynamoDB.send(new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { id: user.id },
      UpdateExpression: "SET #password = :password, #changedAt = :changedAt REMOVE #tokenHash, #expiresAt",
      ConditionExpression: "#recordType = :type AND #userId = :userId AND #tokenHash = :hash AND #expiresAt > :now",
      ExpressionAttributeNames: {
        "#password": "password_hash",
        "#changedAt": "passwordChangedAt",
        "#tokenHash": "passwordResetTokenHash",
        "#expiresAt": "passwordResetExpiresAt",
        "#recordType": "recordType",
        "#userId": "userId"
      },
      ExpressionAttributeValues: {
        ":password": passwordHash,
        ":changedAt": new Date(now).toISOString(),
        ":hash": tokenHash,
        ":type": USER_RECORD_TYPE,
        ":userId": user.userId,
        ":now": now
      }
    }));
    return true;
  } catch (error) {
    if (error.name === "ConditionalCheckFailedException") return false;
    throw error;
  }
}


// -----------------------------------------------------------------------------
// USER LIFECYCLE MANAGEMENT
// -----------------------------------------------------------------------------

const USER_AUDIT_RECORD_TYPE = "USER_AUDIT";
const MAX_USER_AUDIT_ID_ATTEMPTS = 100;

function generateAuditPartitionId(auditId, attempt = 0) {
  const hash = createHash("sha256")
    .update(`USER_AUDIT:${auditId}:${attempt}`)
    .digest();
  return hash.readUIntBE(0, 6) + 1;
}

export async function listUsers() {
  const users = await scanUsers(
    "#recordType = :userType",
    { ":userType": USER_RECORD_TYPE },
    { "#recordType": "recordType" }
  );

  return users.sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""))
  );
}

export async function getUserLifecycleAudit(userId) {
  const records = [];
  let lastEvaluatedKey;

  do {
    const result = await dynamoDB.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: "#recordType = :auditType AND #userId = :userId",
        ExpressionAttributeNames: {
          "#recordType": "recordType",
          "#userId": "userId"
        },
        ExpressionAttributeValues: {
          ":auditType": USER_AUDIT_RECORD_TYPE,
          ":userId": userId
        },
        ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {})
      })
    );

    records.push(...(result.Items || []));
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return records.sort((a, b) =>
    String(b.performedAt || "").localeCompare(String(a.performedAt || ""))
  );
}

export async function changeUserAccountStatus({
  user,
  isActive,
  performedBy,
  reason
}) {
  const now = new Date().toISOString();
  const auditId = randomUUID();
  const nextSessionVersion = (Number(user.sessionVersion) || 0) + 1;

  const updatedUser = {
    ...user,
    is_active: isActive ? 1 : 0,
    sessionVersion: nextSessionVersion,
    updated_at: now,
    status_changed_at: now,
    status_changed_by: performedBy.userId,
    status_change_reason: reason
  };

  const auditAction = isActive ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED";
  const auditRecordBase = {
    recordType: USER_AUDIT_RECORD_TYPE,
    auditId,
    userId: user.userId,
    action: auditAction,
    previousStatus: Number(user.is_active) === 1 ? "ACTIVE" : "INACTIVE",
    newStatus: isActive ? "ACTIVE" : "INACTIVE",
    reason,
    performedBy: performedBy.userId,
    performedByName: performedBy.name,
    performedAt: now
  };

  for (let attempt = 0; attempt < MAX_USER_AUDIT_ID_ATTEMPTS; attempt++) {
    const auditRecord = {
      ...auditRecordBase,
      id: generateAuditPartitionId(auditId, attempt)
    };

    try {
      await dynamoDB.send(new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: TABLE_NAME,
              Key: { id: user.id },
              UpdateExpression: `
                SET #isActive = :isActive,
                    #sessionVersion = :sessionVersion,
                    #updatedAt = :updatedAt,
                    #statusChangedAt = :statusChangedAt,
                    #statusChangedBy = :statusChangedBy,
                    #statusChangeReason = :statusChangeReason
              `,
              ConditionExpression:
                "#recordType = :recordType AND #userId = :userId AND #isActive = :previousStatus AND (attribute_not_exists(#sessionVersion) OR #sessionVersion = :previousSessionVersion)",
              ExpressionAttributeNames: {
                "#recordType": "recordType",
                "#userId": "userId",
                "#isActive": "is_active",
                "#sessionVersion": "sessionVersion",
                "#updatedAt": "updated_at",
                "#statusChangedAt": "status_changed_at",
                "#statusChangedBy": "status_changed_by",
                "#statusChangeReason": "status_change_reason"
              },
              ExpressionAttributeValues: {
                ":recordType": USER_RECORD_TYPE,
                ":userId": user.userId,
                ":isActive": isActive ? 1 : 0,
                ":previousStatus": Number(user.is_active) === 1 ? 1 : 0,
                ":sessionVersion": nextSessionVersion,
                ":previousSessionVersion": Number(user.sessionVersion) || 0,
                ":updatedAt": now,
                ":statusChangedAt": now,
                ":statusChangedBy": performedBy.userId,
                ":statusChangeReason": reason
              }
            }
          },
          {
            Put: {
              TableName: TABLE_NAME,
              Item: auditRecord,
              ConditionExpression: "attribute_not_exists(id)"
            }
          }
        ]
      }));

      return { user: updatedUser, audit: auditRecord };
    } catch (error) {
      if (error?.name === "TransactionCanceledException") {
        // A partition-key collision can be retried; other transaction failures
        // are concurrency or condition failures and must reach the caller.
        const existing = await dynamoDB.send(
          new GetCommand({ TableName: TABLE_NAME, Key: { id: auditRecord.id } })
        );
        if (existing.Item) continue;
      }
      throw error;
    }
  }

  const error = new Error("Unable to allocate a unique user audit identifier.");
  error.code = "USER_AUDIT_ID_ALLOCATION_FAILED";
  throw error;
}
