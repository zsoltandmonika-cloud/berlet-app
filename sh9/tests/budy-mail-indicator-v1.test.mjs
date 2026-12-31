import test from 'node:test';
import assert from 'node:assert/strict';
import {projectBudyPush,createBudyBatch} from '../shared/budy-mail-indicator-v1.mjs';
const t=100000;
const fixture={kind:'sho-connect-one-mail-v1',eventId:'12345678-1234-4234-8234-123456789abc',expiresAt:t+10000,silent:false,vibration:true};
test('valid opaque push only; privacy, TTL, and silent rules',()=>{
 assert.equal(projectBudyPush(fixture,t).eventId,fixture.eventId);
 for(const x of [{...fixture,subject:'private'},{...fixture,eventId:'not-id'},{...fixture,expiresAt:t},{...fixture,expiresAt:t+60001},{...fixture,silent:true},{...fixture,silent:0},null,[]])assert.equal(projectBudyPush(x,t),null);
});
test('deduplication and latest event / batch sound state',()=>{
 const q=createBudyBatch({now:()=>t});assert.equal(q.offer(fixture,'z').count,1);q.markSound();assert.equal(q.offer(fixture,'z'),null);
 const second={...fixture,eventId:'22345678-1234-4234-8234-123456789abc'};
 const b=q.offer(second,'z');assert.equal(b.count,2);assert.equal(b.latest.eventId,second.eventId);assert.equal(b.soundPlayed,true);
 q.clear();assert.equal(q.current(),null);assert.equal(q.offer(second,'z'),null);
});
test('reject invalid profile and reset batch across profiles',()=>{
 const q=createBudyBatch({now:()=>t});assert.equal(q.offer(fixture,'x'),null);q.offer(fixture,'z');q.markSound();const b=q.offer(fixture,'m');assert.equal(b.count,1);assert.equal(b.profile,'m');assert.equal(b.soundPlayed,false);
});
test('expired IDs are pruned and cannot replay as expired',()=>{
 let now=t;const q=createBudyBatch({now:()=>now});q.offer(fixture,'z');now=t+10001;assert.equal(q.offer(fixture,'z'),null);q.clear();assert.equal(q.offer({...fixture,expiresAt:now+1000},'z').count,1);
});
