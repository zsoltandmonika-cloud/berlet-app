import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('./deploy-owner-session-fix.sh',import.meta.url),'utf8');

test('pins the exact installed baseline and owner-approved candidate',()=>{
 assert.match(source,/installed_base_blob='51b60676084b3aefe8aace6af78ea7e5eb8e0eff'/);
 assert.match(source,/candidate_server_commit='86c77bd7983077ff0501227977ceb653031dd137'/);
 assert.match(source,/candidate_server_blob='3d448b2fbf3a79c2cdd05b4222f1ee4bcf343fe0'/);
 assert.match(source,/candidate_head='efeebd83e69fe35819517ecb88bd69e004a11d29'/);
 assert.match(source,/INSTALLED_SERVER_BASELINE_MISMATCH/);
});

test('is limited to the dynamic service and one installed server file',()=>{
 assert.match(source,/readonly service='sho-mc-dynamic-v1'/);
 assert.match(source,/readonly server_rel='sh9\/ask-lena\/mission-control\/personal-mission-server\.mjs'/);
 assert.match(source,/install -m 600 "\$tmp\/personal-mission-server\.mjs" "\$root\/personal-mission-server\.mjs"/);
 assert.doesNotMatch(source,/systemctl (?:stop|restart|start) ["']?sho-(?:native-gateway-v2|mc-worker-v1|mc-code-v1)/);
});

test('backs up the installed file and has an automatic rollback path',()=>{
 assert.match(source,/personal-mission-server\.pre-session-fix\./);
 assert.match(source,/rollback\(\)/);
 assert.match(source,/SESSION_FIX=ROLLED_BACK/);
 assert.match(source,/SERVICE_START_FAILED/);
});

test('requires the private tailnet route, exact PWA origin and inactive mission state',()=>{
 assert.match(source,/SHO_MC_TAILNET_HOST/);
 assert.match(source,/SHO_MC_TAILNET_OWNER/);
 assert.match(source,/SHO_MC_PWA_ORIGIN/);
 assert.match(source,/TAILSCALE_SERVE_SCOPE_INVALID/);
 assert.match(source,/ACTIVE_OR_UNVERIFIED_MISSION_STATE/);
 assert.match(source,/PWA_CORS_PREFLIGHT_FAILED/);
});

test('does not perform login, inference, Codex execution or print credentials',()=>{
 assert.doesNotMatch(source,/(?:-X|--request)\s+POST[\s\S]{0,300}pwa-api\/login/);
 assert.doesNotMatch(source,/codex\s+exec|ACCESS_TOKEN|sessionToken|Bearer\s+[A-Za-z0-9_-]{20,}/i);
 assert.doesNotMatch(source,/printf[^\n]*(?:\$host|\$owner|\$token|Environment=)/i);
 assert.match(source,/OWNER_BROWSER_LOGIN=NOT_RUN/);
 assert.match(source,/AI_CALLS=NOT_STARTED/);
});
