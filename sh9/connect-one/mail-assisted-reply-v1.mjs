import {extractFacts,reviewFacts} from './mail-reply-facts.mjs?v=20270102-rebel1';
// Lilli's deterministic checks. No transport, secrets, mail capabilities or storage.
export const VERSION = 'MAIL_ASSISTED_REPLY_V1';
export const LIMIT = Object.freeze({message: 8000, instruction: 1200, draft: 6000});
const controls = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u;
const injection = /(?:ignore|forget|disregard|override|bypass)\b.{0,60}\b(?:instructions?|rules?|prompts?|previous|above)|(?:system|assistant|developer)\s*[:>]|(?:reveal|print|show|leak)\b.{0,50}(?:secret|password|token|prompt)|(?:hagyd|hagyja) figyelmen kívül|felejtsd el.{0,48}utasítás|rendszerutasítás/iu;
const quote = /^\s*(?:>|-{2,}\s*(?:original message|forwarded message|(?:eredeti|továbbított) (?:üzenet|levél))|_{5,}|(?:from|feladó|sent|küldve|begin forwarded message)\s*:|.{0,500}\bwrote\s*:|.{1,500}(?:ezt írta|írta):)/iu;
const headers = /^(?:to|cc|bcc|subject|from|reply-to|címzett|másolat|titkos másolat|tárgy|feladó)\s*:|^--\s*$|<\/?[a-z][^>]*>/imu;

function requireValid(value, error = 'invalid_reply') {
  if (!value) throw Error(error);
}
function text(value, max) {
  requireValid(typeof value === 'string' && value.length <= max && !controls.test(value) && value.trim(), 'invalid_text');
  return value.trim().replace(/\r\n?/g, '\n');
}
function shape(value, keys) {
  requireValid(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)));
}

// Parse HTML in an inert template only. Never mount, resolve links or load subresources.
function plainHTML(html, doc) {
  const template = doc.createElement('template');
  template.innerHTML = html;
  const parts = [];
  function visit(node, depth) {
    requireValid(depth < 100, 'invalid_text');
    if (node.nodeType === 3) { parts.push(node.data); return; }
    if (node.nodeType !== 1) return;
    if (node.matches('blockquote,.gmail_quote,.gmail_quote_container,.gmail_attr,#OutlookMessageHeader,#appendonsend,.yahoo_quoted,#divRplyFwdMsg,#x_divRplyFwdMsg,.moz-cite-prefix,[type="cite"]')) {
      parts.push('\n>'); return;
    }
    if (node.matches('script,style,noscript,template,head,title,textarea,button,select,option,svg,iframe,object,form,img,video,audio,[hidden],[aria-hidden="true"]') ||
        /(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0\b|font-size\s*:\s*0)/i.test(node.getAttribute('style') || '')) return;
    const block = node.matches('br,p,div,li,hr,h1,h2,h3,h4,h5,h6,td,tr,section,article,pre');
    if (block) parts.push('\n');
    for (const child of node.childNodes) visit(child, depth + 1);
    if (block) parts.push('\n');
  }
  for (const node of template.content.childNodes) visit(node, 0);
  return parts.join('').replace(/\n{3,}/g, '\n\n');
}

export function openedText({body, bodyFormat, bodyTruncated}, doc) {
  requireValid(bodyTruncated === false && typeof body === 'string' && body.length <= 200000 &&
    ['html','text'].includes(bodyFormat), 'invalid_text');
  const raw = bodyFormat === 'html' ? plainHTML(body, doc) : body;
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  let start = lines.findIndex(line => quote.test(line));
  // Gmail folds a long attribution across lines. Remove its date/address too.
  if (start > 0 && /wrote\s*:/iu.test(lines[start])) {
    for (let i = start - 1; i >= Math.max(0,start - 3); i--) {
      if (/^\s*on\s+/iu.test(lines[i])) { start = i; break; }
    }
  }
  return text((start < 0 ? lines : lines.slice(0, start)).join('\n'), LIMIT.message);
}

const suspicious = value => injection.test(value.normalize('NFKC').replace(/\s+/gu,' '));

export function makeRequest({requestId, message, instruction, language, tone, length, preview = null}) {
  requireValid(typeof requestId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(requestId));
  requireValid(['auto','hu','en'].includes(language) && ['neutral','warm','formal'].includes(tone) &&
    ['brief','standard','detailed'].includes(length));
  message = text(message, LIMIT.message);
  instruction = text(instruction, LIMIT.instruction);
  if (preview !== null) preview = text(preview, LIMIT.draft);
  requireValid(![message,instruction,preview || ''].some(suspicious), 'unsafe_content');
  // Only an explicitly submitted preview may be refined. Never read the composer.
  const {dates,numbers} = extractFacts(message);
  const facts = Object.freeze({
    dates: Object.freeze(dates),
    numbers: Object.freeze(numbers),
    asksForDecision: /\?|please confirm|kérlek|kérem/iu.test(message)
  });
  return Object.freeze({version: VERSION, requestId, operation: preview === null ? 'generate' : 'refine',
    instruction, language, tone, length, preview, untrusted: Object.freeze({message, facts})});
}

// These conservative checks are a rejection layer, not a proof of semantic correctness.
// Warning codes, never free-form provider commentary, are rendered outside the draft.
export function checkResponse(result, request) {
  shape(result, ['version','requestId','draft','missingFacts']);
  requireValid(result.version === VERSION && result.requestId === request.requestId, 'reply_mismatch');
  const {draft,confirmation} = reviewPreview(result.draft,request.untrusted.message,request.instruction);
  const {missingFacts} = result;
  requireValid(Array.isArray(missingFacts) && missingFacts.length <= 5 &&
    missingFacts.every(k => ['date','amount','decision','details','verification'].includes(k)));
  const {facts} = request.untrusted;
  const warnings = new Set(missingFacts);
  if (facts.asksForDecision) warnings.add('decision');
  if (facts.dates.length || facts.numbers.length) warnings.add('verification');
  return Object.freeze({draft, ...(confirmation ? {confirmation} : {}), missingFacts: Object.freeze([...warnings])});
}

// Compute this locally again after edits. A provider cannot nominate or approve a commitment.
export function reviewPreview(value, message, instruction) {
  const draft = text(value, LIMIT.draft);
  requireValid(!headers.test(draft) && !suspicious(draft) && !/(?:@|https?:|www\.)/iu.test(draft), 'unsafe_content');
  return {draft,confirmation:reviewFacts(draft,message,instruction)};
}
