import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { dynamoDB } from "../src/dynamodb.js";
import { createServiceCatalogRouter } from "../src/routes/serviceCatalogRoutes.js";

const records = new Map();
const originalSend = dynamoDB.send;
const users = {
  employee: { id: "employee-1", role: "EMPLOYEE", name: "Employee One", email: "employee@example.com", department: "Development" },
  otherEmployee: { id: "employee-2", role: "EMPLOYEE", name: "Employee Two", email: "other@example.com" },
  engineer: { id: "engineer-1", role: "SUPPORT_ENGINEER", name: "Support Engineer", email: "engineer@example.com" },
  admin: { id: "admin-1", role: "ADMIN", name: "System Admin", email: "admin@example.com" }
};
function conditionalFailure() { const error = new Error("Conditional failure"); error.name = "ConditionalCheckFailedException"; return error; }
dynamoDB.send = async command => {
  const { input } = command;
  switch (command.constructor.name) {
    case "ScanCommand": return { Items: [...records.values()].map(item => structuredClone(item)) };
    case "GetCommand": { const item = records.get(input.Key.id); return { Item: item ? structuredClone(item) : undefined }; }
    case "PutCommand": {
      const item = structuredClone(input.Item);
      if (records.has(item.id)) throw conditionalFailure();
      records.set(item.id, item); return {};
    }
    case "UpdateCommand": {
      const item = records.get(input.Key.id);
      if (!item || item.recordType !== "SERVICE_REQUEST" || item.version !== input.ExpressionAttributeValues[":version"]) throw conditionalFailure();
      const names = input.ExpressionAttributeNames || {};
      const values = input.ExpressionAttributeValues || {};
      for (const [alias, field] of Object.entries(names)) {
        const valueKey = `:${alias.slice(1)}`;
        if (Object.hasOwn(values, valueKey)) {
          if (field === "version") item.version = values[":nextVersion"];
          else item[field] = structuredClone(values[valueKey]);
        }
      }
      return { Attributes: structuredClone(item) };
    }
    default: throw new Error(`Unexpected DynamoDB command: ${command.constructor.name}`);
  }
};
const authenticateToken = (req,res,next) => {
  const role = req.headers["x-test-role"];
  if (!users[role]) return res.status(401).json({ success:false, message:"Unauthorized" });
  req.user=users[role]; return next();
};
let server, baseUrl;
before(async()=>{ const app=express(); app.use(express.json()); app.use("/api/service-catalog",createServiceCatalogRouter({authenticateToken})); server=app.listen(0); await once(server,"listening"); baseUrl=`http://127.0.0.1:${server.address().port}`; });
beforeEach(()=>records.clear());
after(()=>{dynamoDB.send=originalSend;server?.close();});
async function request(method,path,role,body){return fetch(baseUrl+"/api/service-catalog"+path,{method,headers:{"x-test-role":role,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});}
const developerRequest={catalogItemId:"developer-tool-access",answers:{toolName:"Project Aurora",accessLevel:"Write",businessJustification:"I need to contribute code.",duration:"90 days"}};

test("Catalog is available to authenticated users and exposes form fields", async()=>{
 const response=await request("GET","/catalog","employee");const body=await response.json();
 assert.equal(response.status,200);assert.ok(body.items.some(item=>item.id==="developer-tool-access"));assert.ok(body.items.find(item=>item.id==="developer-tool-access").fields.length>0);
});
test("Employee can submit an approval-required request and sees only their own requests", async()=>{
 const created=await request("POST","/requests","employee",developerRequest);const data=await created.json();
 assert.equal(created.status,201);assert.equal(data.request.requestStatus,"PENDING_APPROVAL");assert.equal(data.request.approvalStatus,"PENDING");
 const mine=await request("GET","/requests/my","employee");assert.equal((await mine.json()).requests.length,1);
 const other=await request("GET","/requests/my","otherEmployee");assert.equal((await other.json()).requests.length,0);
});
test("Employee cannot access staff queue or process requests", async()=>{
 const created=await request("POST","/requests","employee",developerRequest);const id=(await created.json()).request.requestId;
 assert.equal((await request("GET","/requests","employee")).status,403);
 assert.equal((await request("PATCH",`/requests/${id}`,"employee",{action:"APPROVE"})).status,403);
});
test("Support engineer can approve, start and complete a service request", async()=>{
 const created=await request("POST","/requests","employee",developerRequest);const id=(await created.json()).request.requestId;
 assert.equal((await request("PATCH",`/requests/${id}`,"engineer",{action:"APPROVE",comment:"Manager approval verified"})).status,200);
 const started=await request("PATCH",`/requests/${id}`,"engineer",{action:"START"});assert.equal((await started.json()).request.requestStatus,"IN_PROGRESS");
 const completed=await request("PATCH",`/requests/${id}`,"engineer",{action:"COMPLETE",comment:"Access provisioned"});assert.equal((await completed.json()).request.requestStatus,"COMPLETED");
});
test("Support engineer cannot approve their own pending request", async()=>{
 const created=await request("POST","/requests","engineer",developerRequest);assert.equal(created.status,403);
});
test("Rejection requires a reason and closes the approval lifecycle", async()=>{
 const created=await request("POST","/requests","employee",developerRequest);const id=(await created.json()).request.requestId;
 assert.equal((await request("PATCH",`/requests/${id}`,"admin",{action:"REJECT",comment:"No"})).status,400);
 const rejected=await request("PATCH",`/requests/${id}`,"admin",{action:"REJECT",comment:"Business approval was not granted."});
 assert.equal((await rejected.json()).request.requestStatus,"REJECTED");
});
test("Direct-support requests can be cancelled by their requester", async()=>{
 const created=await request("POST","/requests","employee",{catalogItemId:"email-support",answers:{issueType:"Email delivery",businessJustification:"Messages are not arriving."}});
 const id=(await created.json()).request.requestId;
 assert.equal((await request("PATCH",`/requests/${id}`,"employee",{action:"CANCEL"})).status,200);
});
test("Catalog submission validates required and enumerated values", async()=>{
 assert.equal((await request("POST","/requests","employee",{catalogItemId:"developer-tool-access",answers:{toolName:"x",accessLevel:"Root",businessJustification:"Needed",duration:"90 days"}})).status,400);
 assert.equal((await request("POST","/requests","employee",{catalogItemId:"developer-tool-access",answers:{toolName:"x",accessLevel:"Write",duration:"90 days"}})).status,400);
});

test("Direct request ticket linking is restricted to its requesting employee", async()=>{
 const created=await request("POST","/requests","employee",{catalogItemId:"email-support",answers:{issueType:"Email delivery",businessJustification:"Messages are not arriving."}});
 const id=(await created.json()).request.requestId;
 assert.equal((await request("PATCH",`/requests/${id}`,"otherEmployee",{action:"LINK_TICKET",ticketId:"123"})).status,403);
 assert.equal((await request("PATCH",`/requests/${id}`,"employee",{action:"LINK_TICKET",ticketId:"123"})).status,200);
 const own=await request("GET","/requests/my","employee");
 assert.equal((await own.json()).requests[0].ticketId,"123");
});
