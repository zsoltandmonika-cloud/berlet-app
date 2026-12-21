import test from 'node:test';
import assert from 'node:assert/strict';
import {remoteCommand} from './owner-console.mjs';
test('only explicit fixed remote actions, version and target; no shell interpolation',()=>{
 assert.match(remoteCommand('code','start',3),/--start-plan-only 3$/);
 assert.match(remoteCommand('pilot','status'),/--status$/);
 assert.throws(()=>remoteCommand('pilot','start',3));
 assert.throws(()=>remoteCommand('code','start','3; ls'));
 assert.throws(()=>remoteCommand('code','start; ls',3));
 assert.throws(()=>remoteCommand('constructor','status'));
});
