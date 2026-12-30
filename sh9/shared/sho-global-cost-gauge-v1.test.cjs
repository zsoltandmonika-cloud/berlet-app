const test=require('node:test'),assert=require('node:assert/strict');
require('./sho-global-cost-gauge-v1.js');
const {model}=globalThis.SHOCostGauge;
const now=Date.parse('2026-12-30T06:00:00Z');
const data=n=>({creditStatus:'ESTIMATED',estimatedRemainingNano:n,checkedAt:new Date(now).toISOString()});
test('same 5 USD reference and fixed Hungarian two-decimal display',()=>{assert.equal(model(data(1842000000),now).label,'≈36,84%');assert.equal(model(data(1840000000),now).label,'≈36,80%');assert.equal(model(data(0),now).label,'≈0,00%');assert.equal(model(data(6000000000),now).percent,100);assert.equal(model(data(6000000000),now).label,'≈120,00%')});
test('same semantic thresholds and fail closed',()=>{assert.equal(model(data(500000000),now).rag,'red');assert.equal(model(data(1500000000),now).rag,'amber');assert.equal(model(data(1500000001),now).rag,'green');for(const d of [null,data(-1),data(1.2),{...data(1),creditStatus:'UNKNOWN'},{...data(1),checkedAt:'invalid'}])assert.equal(model(d,now),null);assert.equal(model(data(1),now+360000),null);assert.equal(model(data(1),now-30001),null)});
