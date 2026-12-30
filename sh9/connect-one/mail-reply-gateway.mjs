import {makeRequest, checkResponse, VERSION} from './mail-assisted-reply-v1.mjs?v=1446-rc2';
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

// currentBinding reads the active, authenticated reply view, never mailbox APIs.
// The trusted authorizer must independently verify the full scope and issue a
// single-use, draft-only grant. It never receives the email body or instruction.
export function createReplyGateway({config, currentBinding, authorize = approvedAuthorizer, timeoutMs = 15000}) {
  const scope = binding(currentBinding());
  const matches = value => JSON.stringify(scope) === JSON.stringify(binding(value));
  let running = false;
  function current() {
    try { return pilotEnabled(config, scope.profile) && matches(currentBinding()); }
    catch { return false; }
  }
  function available() { return current() && typeof authorize === 'function'; }

  async function generate(input, signal) {
    if (!available()) throw Error('unavailable');
    if (running) throw Error('busy');
    if (signal.aborted) throw Error('cancelled');
    const request = makeRequest({...input, requestId:crypto.randomUUID()});
    const controller = new AbortController();
    const cancel = () => controller.abort('cancelled');
    const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
    signal.addEventListener('abort',cancel,{once:true});
    const stopped = new Promise((_,reject) => controller.signal.addEventListener('abort',
      () => reject(Error(controller.signal.reason)), {once:true}));
    function guard() {
      if (controller.signal.aborted) throw Error(controller.signal.reason);
      if (!current()) throw Error('reply_mismatch');
    }
    async function run() {
      const grant = await authorize({version:VERSION, requestId:request.requestId, binding:scope, signal:controller.signal});
      guard();
      if (!grant || grant.version !== VERSION || grant.requestId !== request.requestId || !matches(grant.binding))
        throw Error('reply_mismatch');
      if (grant.draftOnly !== true || grant.permitted !== true || grant.generationEntitled !== true ||
          grant.budgetAuthorized !== true || grant.maxCostFt !== 0 || grant.paidFallback !== false ||
          grant.retries !== 0 || typeof grant.generate !== 'function') throw Error('unavailable');
      const result = await grant.generate(request, controller.signal);
      guard();
      if (!matches(grant.binding)) throw Error('reply_mismatch');
      return checkResponse(result,request);
    }
    running = true;
    try {
      return await Promise.race([run(),stopped]);
    } catch (error) {
      // Never forward provider messages, which could contain mail or credentials.
      const safe = ['timeout','cancelled','reply_mismatch','unavailable','unsupported_fact','unsupported_commitment','unsafe_content'];
      throw Error(safe.includes(error?.message) ? error.message : 'unavailable');
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      running = false;
    }
  }
  return Object.freeze({generate,available,current});
}
