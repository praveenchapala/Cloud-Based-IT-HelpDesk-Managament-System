
import { randomUUID, createHash } from "node:crypto";

import {
  ScanCommand,
  PutCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";

import { dynamoDB, TABLE_NAME } from "./dynamodb.js";

const USER_RECORD_TYPE = "USER";

// Exported because server.js imports this constant.
export const VALID_AVAILABILITY_STATUSES = [
  "AVAILABLE",
  "BUSY",
  "UNAVAILABLE"
];

// --------------------------------------------------
// GENERATE UNIQUE USER PARTITION KEY
// --------------------------------------------------

function generateUserPartitionKey(email, attempt = 0) {
  const hash = createHash("sha256")
    .update(`${email}:${attempt}`)
    .digest();

  return hash.readUIntBE(0, 6) + 1;
}

// --------------------------------------------------
// SCAN USERS FROM DYNAMODB
// --------------------------------------------------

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

// --------------------------------------------------
// FIND USER BY EMAIL
// --------------------------------------------------

export async function findUserByEmail(email) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();

  if (!normalizedEmail) return null;

  const users = await scanUsers(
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

  return users[0] || null;
}

// --------------------------------------------------
// FIND USER BY USER ID
// --------------------------------------------------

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

// --------------------------------------------------
// FIND ACTIVE STAFF
// --------------------------------------------------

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
    (user) => user.userId !== excludedUserId
  );
}

// --------------------------------------------------
// FIND ACTIVE ADMINS
// --------------------------------------------------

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

// --------------------------------------------------
// FIND ACTIVE SUPPORT ENGINEER BY EMAIL
// --------------------------------------------------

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

// --------------------------------------------------
// FIND ALL SUPPORT ENGINEERS
// --------------------------------------------------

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

// --------------------------------------------------
// UPDATE TECHNICIAN PROFILE
// ADMIN ONLY - AUTHORIZATION IS HANDLED IN SERVER.JS
// --------------------------------------------------

export async function updateTechnicianProfile(
  userId,
  {
    skills,
    supportDepartment,
    maxActiveTickets
  }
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

      Key: {
        id: user.id
      },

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

// --------------------------------------------------
// UPDATE TECHNICIAN AVAILABILITY
// ADMIN OR TECHNICIAN SELF-SERVICE
// --------------------------------------------------

export async function updateTechnicianAvailability(
  userId,
  availabilityStatus
) {
  if (
    !VALID_AVAILABILITY_STATUSES.includes(
      availabilityStatus
    )
  ) {
    throw new Error("Invalid technician availability status.");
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

      Key: {
        id: user.id
      },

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

// --------------------------------------------------
// CREATE USER
// --------------------------------------------------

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
  const maxAttempts = 100;

  for (
    let attempt = 0;
    attempt < maxAttempts;
    attempt++
  ) {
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
        // Check whether a concurrent request registered
        // the same email.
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

// --------------------------------------------------
// CONVERT DATABASE USER TO PUBLIC USER
// NEVER EXPOSE PASSWORD HASH
// --------------------------------------------------

export function toPublicUser(user) {
  if (!user) return null;

  return {
    id: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    is_active: Number(user.is_active),
    created_at: user.created_at,

    // Technician profile fields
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
