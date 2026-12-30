// Static smoke contract only; no provider credentials, network or live inference.
import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalText,taskPrompt,smokeArgs} from './oracle-live-codex-smoke.mjs';
import {smokeSourceAllowed,knownGood,wrong} from './oracle-independent-qa-preflight.mjs';
test('one fixed synthetic task requires explicit cost attestation and no tools',()=>{
 assert.equal(approvalText,'OFF SMOKE');
 assert.match(taskPrompt,/2 times n plus 1/);
 const args=smokeArgs('/tmp/isolated');
 assert.equal(args[0],'app-server');assert.ok(args.includes('stdio://'));
 for(const setting of ['forced_login_method="chatgpt"','model_provider="openai"','approval_policy="never"','default_permissions="fixture-only"','permissions.fixture-only.network.enabled=false','features.shell_tool=false','features.hooks=false','features.plugins=false','features.apps=false','features.multi_agent_v2=false','features.unified_exec=false','features.tool_search=false','web_search="disabled"','mcp_servers={}','service_tier="default"'])assert.ok(args.includes(setting),setting);
});
test('only the single tiny source grammar is accepted',()=>{
 assert.equal(smokeSourceAllowed(knownGood),true);
 assert.equal(smokeSourceAllowed('export function solve(n) { return 2 * n + 1; }'),true);
 for(const s of [wrong,knownGood+'; console.log(1)', 'export function solve(n){return n*2+1;process.exit(0)}','import fs from "node:fs";'+knownGood,'export function solve(n){return eval("n*2+1")}'])assert.equal(smokeSourceAllowed(s),false);
});
