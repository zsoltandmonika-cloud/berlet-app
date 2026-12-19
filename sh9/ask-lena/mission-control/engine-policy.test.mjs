import {test} from 'node:test';
import assert from 'node:assert/strict';
import {engineEligibility} from './engine-policy.mjs';
const cases=[
  [
    "no evidence",
    "chatgpt",
    {},
    false
  ],
  [
    "unknown mode",
    "__proto__",
    {},
    false
  ],
  [
    "codex verified",
    "codex",
    {
      "codex": {
        "authenticated": true,
        "supportedRuntime": true,
        "planEntitlement": true,
        "zeroExtraCost": true,
        "liveTestPassed": true
      }
    },
    true
  ],
  [
    "hybrid partially verified",
    "hybrid",
    {
      "codex": {
        "authenticated": true,
        "supportedRuntime": true,
        "planEntitlement": true,
        "zeroExtraCost": true,
        "liveTestPassed": true
      }
    },
    false
  ],
  [
    "hybrid verified",
    "hybrid",
    {
      "codex": {
        "authenticated": true,
        "supportedRuntime": true,
        "planEntitlement": true,
        "zeroExtraCost": true,
        "liveTestPassed": true
      },
      "chatgpt": {
        "authenticated": true,
        "supportedRuntime": true,
        "planEntitlement": true,
        "zeroExtraCost": true,
        "liveTestPassed": true
      }
    },
    true
  ],
  [
    "cost unknown",
    "chatgpt",
    {
      "chatgpt": {
        "authenticated": true,
        "supportedRuntime": true,
        "planEntitlement": true,
        "liveTestPassed": true
      }
    },
    false
  ],
  [
    "live test failed",
    "chatgpt",
    {
      "chatgpt": {
        "authenticated": true,
        "supportedRuntime": true,
        "planEntitlement": true,
        "zeroExtraCost": true,
        "liveTestPassed": false
      }
    },
    false
  ],
  [
    "truthy string rejected",
    "codex",
    {
      "codex": {
        "authenticated": "true",
        "supportedRuntime": true,
        "planEntitlement": true,
        "zeroExtraCost": true,
        "liveTestPassed": true
      }
    },
    false
  ],
  [
    "missing evidence",
    "codex",
    null,
    false
  ],
  [
    "wrong mode case",
    "ChatGPT",
    {
      "chatgpt": {
        "authenticated": true,
        "supportedRuntime": true,
        "planEntitlement": true,
        "zeroExtraCost": true,
        "liveTestPassed": true
      }
    },
    false
  ]
];
for(const [name,mode,evidence,expected] of cases) test(name,()=>assert.equal(engineEligibility(mode,evidence).allowed,expected));
