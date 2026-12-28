import test from 'node:test';
import assert from 'node:assert/strict';
import {orderAccounts,moveAccountOrder} from './account-order.mjs';
const rows=[{key:'m-gmail'},{key:'m-outlook-1'},{key:'m-outlook-2'}];
const keyOf=row=>row.key;
test('saved order applies; stale keys are ignored and new accounts append',()=>{
 assert.deepEqual(orderAccounts(rows,['m-outlook-2','stale','m-gmail'],keyOf).map(keyOf),['m-outlook-2','m-gmail','m-outlook-1']);
});
test('up and down moves swap adjacent accounts only',()=>{
 assert.deepEqual(moveAccountOrder(rows,'m-gmail',1,keyOf),['m-outlook-1','m-gmail','m-outlook-2']);
 assert.deepEqual(moveAccountOrder(rows,'m-outlook-2',-1,keyOf),['m-gmail','m-outlook-2','m-outlook-1']);
});
test('top and bottom boundaries remain stable',()=>{
 assert.deepEqual(moveAccountOrder(rows,'m-gmail',-1,keyOf),['m-gmail','m-outlook-1','m-outlook-2']);
 assert.deepEqual(moveAccountOrder(rows,'m-outlook-2',1,keyOf),['m-gmail','m-outlook-1','m-outlook-2']);
});
