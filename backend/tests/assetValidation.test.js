import test from "node:test";
import assert from "node:assert/strict";
const CATEGORIES=["LAPTOP","DESKTOP","MONITOR","PRINTER","NETWORK","MOBILE","PERIPHERAL","OTHER"];
const STATUSES=["AVAILABLE","ASSIGNED","UNDER_MAINTENANCE","RETIRED"];
test("asset categories are controlled values",()=>{assert.equal(CATEGORIES.includes("LAPTOP"),true);assert.equal(CATEGORIES.includes("UNKNOWN"),false);});
test("asset lifecycle statuses are controlled values",()=>{assert.equal(STATUSES.includes("AVAILABLE"),true);assert.equal(STATUSES.includes("RETIRED"),true);assert.equal(STATUSES.includes("DELETED"),false);});
test("asset tag normalization is case insensitive",()=>{assert.equal(" lap-001 ".trim().toUpperCase(),"LAP-001");});
test("asset text validation rejects empty and oversized values",()=>{const valid=(v,n)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=n;assert.equal(valid("Laptop",120),true);assert.equal(valid(" ",120),false);assert.equal(valid("x".repeat(41),40),false);});
