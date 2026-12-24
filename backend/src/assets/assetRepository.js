import { createHash, randomUUID } from "node:crypto";
import { ScanCommand, PutCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDB, TABLE_NAME } from "../dynamodb.js";

const TYPES = { ASSET:"ASSET", TAG:"ASSET_TAG", ASSIGNMENT:"ASSET_ASSIGNMENT", MAINTENANCE:"ASSET_MAINTENANCE", AUDIT:"ASSET_AUDIT" };
function numericId(seed, attempt=0) { return createHash("sha256").update(`${seed}:${attempt}`).digest().readUIntBE(0,6)+1; }
async function insert(item,seed) {
  for(let attempt=0;attempt<100;attempt++){
    const id=numericId(seed,attempt);
    try { await dynamoDB.send(new PutCommand({TableName:TABLE_NAME,Item:{...item,id},ConditionExpression:"attribute_not_exists(id)"})); return {...item,id}; }
    catch(error){ if(error.name!=="ConditionalCheckFailedException") throw error; }
  }
  throw new Error("Unable to allocate a DynamoDB record ID.");
}
async function scanType(recordType) {
  const items=[];let lastKey;
  do {
    const result=await dynamoDB.send(new ScanCommand({TableName:TABLE_NAME,FilterExpression:"#recordType = :type",ExpressionAttributeNames:{"#recordType":"recordType"},ExpressionAttributeValues:{":type":recordType},...(lastKey?{ExclusiveStartKey:lastKey}:{})}));
    items.push(...(result.Items||[]));lastKey=result.LastEvaluatedKey;
  } while(lastKey);
  return items;
}
async function audit(assetId,action,actor,details={}) {
  const auditId=randomUUID();
  return insert({recordType:TYPES.AUDIT,auditId,assetId,action,performedBy:actor.id,performedByEmail:actor.email,createdAt:new Date().toISOString(),details},`asset-audit:${auditId}`);
}
function publicAsset(item){const {id,recordType,...asset}=item;return asset;}
export async function listAssets(filters={}) {
  const [assets,assignments]=await Promise.all([scanType(TYPES.ASSET),scanType(TYPES.ASSIGNMENT)]);
  const active=assignments.filter(a=>!a.returnedAt);
  const query=String(filters.search||"").trim().toLowerCase();
  return assets.map(asset=>({...publicAsset(asset),currentAssignment:active.find(a=>a.assetId===asset.assetId)||null}))
    .filter(a=>(!filters.status||filters.status==="ALL"||a.status===filters.status)&&(!filters.category||filters.category==="ALL"||a.category===filters.category)&&(!query||[a.assetTag,a.name,a.serialNumber,a.manufacturer,a.model].some(v=>String(v||"").toLowerCase().includes(query))))
    .sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
export async function getAsset(assetId) {
  const [assets,assignments,maintenance,auditRecords]=await Promise.all([scanType(TYPES.ASSET),scanType(TYPES.ASSIGNMENT),scanType(TYPES.MAINTENANCE),scanType(TYPES.AUDIT)]);
  const asset=assets.find(a=>a.assetId===assetId);if(!asset)return null;
  const related=assignments.filter(a=>a.assetId===assetId).sort((a,b)=>String(b.assignedAt).localeCompare(String(a.assignedAt)));
  return {...publicAsset(asset),currentAssignment:related.find(a=>!a.returnedAt)||null,assignments:related.map(({id,recordType,...v})=>v),maintenance:maintenance.filter(x=>x.assetId===assetId).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(({id,recordType,...v})=>v),audit:auditRecords.filter(x=>x.assetId===assetId).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(({id,recordType,...v})=>v)};
}
export async function createAssetRecord(input,actor) {
  const assets=await scanType(TYPES.ASSET);
  const assetTag=input.assetTag.trim().toUpperCase();
  if(assets.some(a=>String(a.assetTag).toUpperCase()===assetTag)){const e=new Error("An asset with this asset tag already exists.");e.code="ASSET_TAG_EXISTS";throw e;}
  const assetId=randomUUID(),now=new Date().toISOString();
  const item={recordType:TYPES.ASSET,assetId,assetTag,name:input.name.trim(),category:input.category,manufacturer:input.manufacturer.trim(),model:input.model.trim(),serialNumber:input.serialNumber.trim(),purchaseDate:input.purchaseDate||null,warrantyExpiresAt:input.warrantyExpiresAt||null,location:input.location.trim(),notes:input.notes.trim(),status:"AVAILABLE",version:1,createdAt:now,updatedAt:now,createdBy:actor.id};
  const assetRecordId = numericId("asset:" + assetId);\n  const tagRecordId = numericId("asset-tag:" + assetTag);\n  try {\n    await dynamoDB.send(new TransactWriteCommand({TransactItems:[\n      {Put:{TableName:TABLE_NAME,Item:{...item,id:assetRecordId},ConditionExpression:"attribute_not_exists(id)"}},\n      {Put:{TableName:TABLE_NAME,Item:{id:tagRecordId,recordType:TYPES.TAG,assetTag,assetId,createdAt:now},ConditionExpression:"attribute_not_exists(id)"}}\n    ]}));\n  } catch (error) {\n    if (error.name === "TransactionCanceledException") {\n      const latestAssets = await scanType(TYPES.ASSET);\n      if (latestAssets.some(a => String(a.assetTag || "").toUpperCase() === assetTag)) {\n        const duplicate = new Error("An asset with this asset tag already exists.");\n        duplicate.code = "ASSET_TAG_EXISTS";\n        throw duplicate;\n      }\n    }\n    throw error;\n  }\n  await audit(assetId,"ASSET_CREATED",actor,{assetTag});return publicAsset(item);
}
export async function updateAssetRecord(assetId,changes,actor) {
  const [assets]=await Promise.all([scanType(TYPES.ASSET)]);const current=assets.find(a=>a.assetId===assetId);if(!current)return null;
  if(current.status==="RETIRED"){const e=new Error("Retired assets cannot be edited.");e.code="ASSET_INVALID_STATE";throw e;}
  const allowed=["name","category","manufacturer","model","serialNumber","purchaseDate","warrantyExpiresAt","location","notes"],clean={};
  for(const field of allowed)if(changes[field]!==undefined)clean[field]=typeof changes[field]==="string"?changes[field].trim():changes[field];
  if(clean.category!==undefined&&!["LAPTOP","DESKTOP","MONITOR","PRINTER","NETWORK","MOBILE","PERIPHERAL","OTHER"].includes(clean.category)){const e=new Error("Invalid asset category.");e.code="ASSET_VALIDATION_ERROR";throw e;}
  for(const field of ["purchaseDate","warrantyExpiresAt"])if(clean[field]!==undefined&&clean[field]!==null&&(typeof clean[field]!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(clean[field]))){const e=new Error(`Invalid ${field}.`);e.code="ASSET_VALIDATION_ERROR";throw e;}
  if(!Object.keys(clean).length){const e=new Error("No editable fields were supplied.");e.code="ASSET_VALIDATION_ERROR";throw e;}
  if(clean.assetTag!==undefined){
    clean.assetTag=String(clean.assetTag).trim().toUpperCase();
    if(!clean.assetTag || clean.assetTag.length>40){const e=new Error("Invalid asset tag.");e.code="ASSET_VALIDATION_ERROR";throw e;}
    const duplicate=(await scanType(TYPES.ASSET)).some(a=>a.assetId!==assetId&&String(a.assetTag||"").toUpperCase()===String(clean.assetTag).toUpperCase());
    if(duplicate){const e=new Error("An asset with this asset tag already exists.");e.code="ASSET_TAG_EXISTS";throw e;}
  }
  const updated={...current,...clean,version:Number(current.version||0)+1,updatedAt:new Date().toISOString()};
  await dynamoDB.send(new PutCommand({TableName:TABLE_NAME,Item:updated,ConditionExpression:"#recordType = :type AND #version = :version",ExpressionAttributeNames:{"#recordType":"recordType","#version":"version"},ExpressionAttributeValues:{":type":TYPES.ASSET,":version":current.version}}));
  await audit(assetId,"ASSET_UPDATED",actor,{fields:Object.keys(clean)});return getAsset(assetId);
}
export async function assignAssetRecord(assetId,user,actor) {
  const [assets,assignments]=await Promise.all([scanType(TYPES.ASSET),scanType(TYPES.ASSIGNMENT)]);
  const current=assets.find(a=>a.assetId===assetId);if(!current)return null;
  if(current.status!=="AVAILABLE"||assignments.some(a=>a.assetId===assetId&&!a.returnedAt)){const e=new Error("Only available, unassigned assets can be assigned.");e.code="ASSET_NOT_AVAILABLE";throw e;}
  if(Number(user.is_active)!==1||!["EMPLOYEE","SUPPORT_ENGINEER","ADMIN"].includes(user.role)){const e=new Error("The selected user is not an active eligible account.");e.code="ASSET_USER_INVALID";throw e;}
  const now=new Date().toISOString(),assignmentId=randomUUID();
  const assignmentItem={recordType:TYPES.ASSIGNMENT,assignmentId,assetId,userId:user.userId,userEmail:user.email,userName:user.name,assignedAt:now,assignedBy:actor.id,version:1};
  const assignmentIdKey=numericId(`asset-assignment:${assignmentId}`);
  const updated={...current,status:"ASSIGNED",version:Number(current.version||0)+1,updatedAt:now};
  await dynamoDB.send(new TransactWriteCommand({TransactItems:[
    {Put:{TableName:TABLE_NAME,Item:{...assignmentItem,id:assignmentIdKey},ConditionExpression:"attribute_not_exists(id)"}},
    {Put:{TableName:TABLE_NAME,Item:updated,ConditionExpression:"#recordType = :type AND #version = :version AND #status = :available",ExpressionAttributeNames:{"#recordType":"recordType","#version":"version","#status":"status"},ExpressionAttributeValues:{":type":TYPES.ASSET,":version":current.version,":available":"AVAILABLE"}}}
  ]}));
  await audit(assetId,"ASSET_ASSIGNED",actor,{assignmentId,userId:user.userId,userEmail:user.email});
  return {assignment:{assignmentId,userId:user.userId,userName:user.name,userEmail:user.email,assignedAt:now},asset:await getAsset(assetId)};
}
export async function returnAssetRecord(assetId,actor,notes="") {
  const current=await getAsset(assetId);if(!current)return null;
  if(!current.currentAssignment||current.status!=="ASSIGNED"){const e=new Error("This asset has no active assignment.");e.code="ASSET_NOT_ASSIGNED";throw e;}
  const assignments=await scanType(TYPES.ASSIGNMENT),assignment=assignments.find(a=>a.assignmentId===current.currentAssignment.assignmentId);
  if(!assignment)return null;
  const now=new Date().toISOString();
  const rawAsset=(await scanType(TYPES.ASSET)).find(a=>a.assetId===assetId);
  const assignmentUpdated={...assignment,returnedAt:now,returnedBy:actor.id,returnNotes:notes,version:Number(assignment.version||0)+1};
  const updated={...rawAsset,status:"AVAILABLE",version:Number(current.version||0)+1,updatedAt:now};
  await dynamoDB.send(new TransactWriteCommand({TransactItems:[
    {Put:{TableName:TABLE_NAME,Item:assignmentUpdated,ConditionExpression:"#recordType = :type AND attribute_not_exists(#returnedAt) AND #version = :assignmentVersion",ExpressionAttributeNames:{"#recordType":"recordType","#returnedAt":"returnedAt","#version":"version"},ExpressionAttributeValues:{":type":TYPES.ASSIGNMENT,":assignmentVersion":assignment.version}}},
    {Put:{TableName:TABLE_NAME,Item:updated,ConditionExpression:"#recordType = :type AND #version = :version AND #status = :assigned",ExpressionAttributeNames:{"#recordType":"recordType","#version":"version","#status":"status"},ExpressionAttributeValues:{":type":TYPES.ASSET,":version":current.version,":assigned":"ASSIGNED"}}}
  ]}));
  await audit(assetId,"ASSET_RETURNED",actor,{assignmentId:assignment.assignmentId,notes});return getAsset(assetId);
}
export async function addMaintenanceRecord(assetId,input,actor) {
  const asset=(await scanType(TYPES.ASSET)).find(a=>a.assetId===assetId);if(!asset)return null;
  if(asset.status==="RETIRED"){const e=new Error("Maintenance cannot be added to a retired asset.");e.code="ASSET_INVALID_STATE";throw e;}
  const maintenanceId=randomUUID(),now=new Date().toISOString();
  const record=await insert({recordType:TYPES.MAINTENANCE,maintenanceId,assetId,type:input.type,description:input.description.trim(),status:input.status||"SCHEDULED",scheduledFor:input.scheduledFor||null,completedAt:input.status==="COMPLETED"?now:null,performedBy:actor.id,createdAt:now},`asset-maintenance:${maintenanceId}`);
  await audit(assetId,"MAINTENANCE_ADDED",actor,{maintenanceId,type:input.type});const {id,recordType,...publicRecord}=record;return publicRecord;
}
export async function listMyAssets(userId) {
  const [assignments,assets]=await Promise.all([scanType(TYPES.ASSIGNMENT),scanType(TYPES.ASSET)]);
  return assignments.filter(a=>a.userId===userId&&!a.returnedAt).map(a=>({...publicAsset(assets.find(x=>x.assetId===a.assetId)||{}),assignment:{assignmentId:a.assignmentId,assignedAt:a.assignedAt,userName:a.userName,userEmail:a.userEmail}})).filter(a=>a.assetId);
}
export async function retireAssetRecord(assetId,actor,reason) {
  const current=await getAsset(assetId);if(!current)return null;
  if(current.currentAssignment||current.status!=="AVAILABLE"){const e=new Error("Only available, unassigned assets can be retired.");e.code="ASSET_NOT_AVAILABLE";throw e;}
  const raw=(await scanType(TYPES.ASSET)).find(a=>a.assetId===assetId),now=new Date().toISOString();
  const updated={...raw,status:"RETIRED",retiredAt:now,retirementReason:reason.trim(),version:Number(raw.version||0)+1,updatedAt:now};
  await dynamoDB.send(new PutCommand({TableName:TABLE_NAME,Item:updated,ConditionExpression:"#recordType = :type AND #version = :version AND #status = :available",ExpressionAttributeNames:{"#recordType":"recordType","#version":"version","#status":"status"},ExpressionAttributeValues:{":type":TYPES.ASSET,":version":raw.version,":available":"AVAILABLE"}}));
  await audit(assetId,"ASSET_RETIRED",actor,{reason:reason.trim()});return getAsset(assetId);
}
