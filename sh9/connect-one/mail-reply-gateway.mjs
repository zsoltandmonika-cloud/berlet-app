import {REVIEWED_STANDARD,REVIEWED_CONSENT,reviewedStandardPayload} from './reviewed-standard-privacy.mjs';
import {requiredReplyPolicy,matchesReplyPolicy} from './mail-reply-policy.mjs';
import {makeRequest, checkResponse, VERSION} from './mail-assisted-reply-v1.mjs?v=20270102-rebel1';
import {validMailFolder} from './mail-folders.mjs';
import {validGraphMessageId} from './mail-detail.mjs';
import {validGmailMessageId} from './gmail-detail.mjs';

// Trusted build-time integration point only. No deployment currently provides an
// approved inference capability. Never source one from a URL, storage or window.
const approvedAuthorizer = null;

export function pilotEnabled(config, profile) {
  return config.mailAssistedReplyEnabled === true && config.mailWriteEnabled === true &&
    (profile === 'z' || (profile === 'm' && config.mailAssistedReplyZsoltAccepted === true &&
      config.mailAssistedReplyMonikaOptIn === true));
}

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const email = value => typeof value === 'string' && value.length <= 254 && /^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(value);
function binding(value) {
  if (!value) throw Error('reply_mismatch');
  const {profile,ownerId,sessionId,provider,connectionId,messageId,folder,sender,targets} = value;
  if (!['z','m'].includes(profile) || !['gmail','outlook','m365'].includes(provider) ||
      ![ownerId,sessionId,connectionId].every(id => typeof id === 'string' && uuid.test(id)) ||
      (provider === 'gmail' ? !validGmailMessageId(messageId) || folder !== undefined :
        !validGraphMessageId(messageId) || !validMailFolder(folder) || folder === 'drafts') ||
      !email(sender) || !Array.isArray(targets) || !targets.length || targets.length > 50 || !targets.every(email))
    throw Error('reply_mismatch');
  return Object.freeze({profile,ownerId,sessionId,provider,connectionId,messageId,folder,sender,
    targets:Object.freeze([...targets])});
}

// These are mandatory attestations from the trusted mail authority. The
// authority and isolated worker must enforce them independently of this UI.
const consumed = new WeakSet();

// Never pass a grant as the receiver of the inference call or expose an
// adapter's exception (including one imitating a local validation error).
async function callAdapter(fn, ...args) {
  try { return await fn(...args); }
  catch { throw Error('unavailable'); }
}

// currentBinding reads the active, authenticated reply view, never mailbox APIs.
// Only the authority sees scope. At consume it must atomically recheck scope,
// entitlement and policy, spend the one-use grant and return the draft worker.
export function createReplyGateway({config, currentBinding, authorize = approvedAuthorizer, timeoutMs = 15000, billingMode='zero_credit', serverDraft=null,privacyMode='zero_data_retention'}) {
  const requiredPolicy=requiredReplyPolicy(billingMode,'browser',privacyMode);
  const requiredFields=['version','requestId','operation','binding','expiresAt','revocation','consume',...Object.keys(requiredPolicy??{})];
  const scope = binding(currentBinding());
  const matches = value => JSON.stringify(scope) === JSON.stringify(binding(value));
  let running = false;
  function current() {
    try { return pilotEnabled(config, scope.profile) && matches(currentBinding()); }
    catch { return false; }
  }
  function available() { return !!requiredPolicy && current() && (typeof authorize === 'function'||billingMode==='existing_pool'&&typeof serverDraft==='function'); }

  async function generate(input, signal, privacyConsent) {
    if (!available()) throw Error('unavailable');
    if (running) throw Error('busy');
    if (signal.aborted) throw Error('cancelled');
    const request = makeRequest({...input, requestId:crypto.randomUUID()});
    if(privacyMode===REVIEWED_STANDARD&&(typeof serverDraft!=='function'||privacyConsent!==REVIEWED_CONSENT||!reviewedStandardPayload(request)))throw Error('unsafe_content');
    // Keep even the cancellation objects separate. The authority may have
    // attached request tracing metadata to its own signal.
    const controller = new AbortController(), worker = new AbortController();
    function stop(reason) {
      controller.abort(reason);
      worker.abort(reason);
    }
    const cancel = () => stop('cancelled');
    const revoke = () => stop('revoked');
    const start = Date.now(), tick = performance.now(), deadline = start + timeoutMs;
    const now = () => Math.max(Date.now(),start + (performance.now() - tick));
    const timer = setTimeout(() => stop('timeout'), timeoutMs);
    let revoked, expiryTimer;
    signal.addEventListener('abort',cancel,{once:true});
    const stopped = new Promise((_,reject) => controller.signal.addEventListener('abort',
      () => reject(Error(controller.signal.reason)), {once:true}));
    function guard() {
      // A suspended tab can resume with a result queued ahead of the timer.
      if (now() >= deadline) stop('timeout');
      if (controller.signal.aborted) throw Error(controller.signal.reason);
      if (!current()) throw Error('reply_mismatch');
    }
    async function run() {
      if(billingMode==='existing_pool'&&typeof serverDraft==='function'){
        // The server issues and redeems the real grant in one transaction flow.
        // No local policy attestation, token, or simulated grant is accepted.
        let result;
        try{result=await serverDraft(scope,request,deadline,worker.signal,privacyConsent)}catch(e){throw Error(['busy','cancelled','session_changed','denied','invalid_request','invalid_response','terminal_unverified','coordinator_unknown'].includes(e?.message)?(e.message==='session_changed'?'reply_mismatch':e.message):'unavailable')}
        guard();const answer=checkResponse(result,request);guard();
        // Local preview isolation; server-side post-generation revocation
        // must be checked before activation of this route.
        return Object.freeze({...answer,revocation:signal});
      }
      const {requestId,operation} = request;
      const grant = await callAdapter(authorize, Object.freeze({
        version:VERSION, requestId, operation, binding:scope, deadline, signal:controller.signal
      }));
      guard();
      if (!grant || typeof grant !== 'object' || consumed.has(grant)) throw Error('unavailable');
      const {expiresAt,revocation,consume} = grant;
      if (!Number.isSafeInteger(expiresAt) || expiresAt > deadline ||
          !(revocation instanceof AbortSignal) || revocation === controller.signal ||
          typeof consume !== 'function') throw Error('unavailable');

      function checkGrant() {
        guard();
        if (!requiredFields.every(key => Object.hasOwn(grant,key))) throw Error('unavailable');
        if (grant.version !== VERSION || grant.requestId !== requestId || grant.operation !== operation ||
            !matches(grant.binding)) throw Error('reply_mismatch');
        if (revocation.aborted) throw Error('revoked');
        if (now() >= expiresAt || grant.expiresAt !== expiresAt || grant.revocation !== revocation ||
            !matchesReplyPolicy(grant,requiredPolicy)) throw Error('unavailable');
      }
      checkGrant();
      revoked = revocation;
      revoked.addEventListener('abort',revoke,{once:true});
      if (expiresAt < deadline) expiryTimer = setTimeout(() => stop('unavailable'), expiresAt - now());
      consumed.add(grant);
      const generate = await callAdapter(consume, controller.signal);
      checkGrant();
      if (typeof generate !== 'function') throw Error('unavailable');
      const result = await callAdapter(generate, request, worker.signal);
      checkGrant();
      const answer = checkResponse(result,request);
      checkGrant();
      // The short deadline covers dispatch and response. Local editing takes
      // no further inference time, but the preview remains revocable.
      return Object.freeze({...answer,revocation});
    }
    running = true;
    try {
      return await Promise.race([run(),stopped]);
    } catch (error) {
      // Never forward provider messages, which could contain mail or credentials.
      const safe = ['busy','timeout','cancelled','revoked','reply_mismatch','unavailable','unsupported_fact','unsupported_commitment','unsafe_content','denied','invalid_request','invalid_response','terminal_unverified','coordinator_unknown'];
      throw Error(safe.includes(error?.message) ? error.message : 'unavailable');
    } finally {
      clearTimeout(timer);
      clearTimeout(expiryTimer);
      revoked?.removeEventListener('abort',revoke);
      signal.removeEventListener('abort',cancel);
      running = false;
    }
  }
  return Object.freeze({generate,available,current});
}
