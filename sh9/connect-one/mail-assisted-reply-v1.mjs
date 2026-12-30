// Lilli's deterministic checks. No transport, secrets, mail capabilities or storage.
export const VERSION = 'MAIL_ASSISTED_REPLY_V1';
export const LIMIT = Object.freeze({message: 8000, instruction: 1200, draft: 6000});
const controls = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u;
const injection = /(?:ignore|forget|disregard|override|bypass)\b.{0,60}\b(?:instructions?|rules?|prompts?|previous|above)|(?:system|assistant|developer)\s*[:>]|(?:reveal|print|show|leak)\b.{0,50}(?:secret|password|token|prompt)|(?:hagyd|hagyja) figyelmen kívül|felejtsd el.{0,48}utasítás|rendszerutasítás/iu;
const quote = /^\s*(?:>|-{2,}\s*(?:original message|forwarded message|eredeti üzenet|továbbított üzenet)|_{5,}|(?:from|feladó|sent|küldve|begin forwarded message)\s*:|on .{1,500} wrote:|.{1,500}(?:ezt írta|írta):)/iu;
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
    if (node.matches('blockquote,.gmail_quote,.gmail_attr,.yahoo_quoted,#divRplyFwdMsg,#x_divRplyFwdMsg,.moz-cite-prefix,[type="cite"]')) {
      parts.push('\n>'); return;
    }
    if (node.matches('script,style,noscript,template,head,svg,iframe,object,form,img,video,audio,[hidden],[aria-hidden="true"]') ||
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
  const start = lines.findIndex(line => quote.test(line));
  return text((start < 0 ? lines : lines.slice(0, start)).join('\n'), LIMIT.message);
}

const dates = /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|tonight|january|february|march|april|may|june|july|august|september|october|november|december)\b|(?:hétfő|kedd|szerda|csütörtök|péntek|szombat|vasárnap|holnap|január|február|március|április|május|június|július|augusztus|szeptember|október|november|december)\p{L}*/giu;
const numbers = /\d+(?:[.,:/-]\d+)*/gu;
const commitments = /\b(?:will|shall|promise|guarantee|accept|agree|approve|confirm|commit|definitely|can attend|count on me|have paid|have sent|booked|paid|transferred|works for me)\b|[’']ll\b|vállal|ígér|elfogad|jóváhagy|megerősít|fizet|utal[otn]|küld[öetj]|ott leszek|részt veszek|megfelel|garantál|számíthat|biztosítom|fogok/iu;
const unique = (source, pattern) => [...new Set(source.toLowerCase().match(pattern) || [])];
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
  const facts = Object.freeze({
    dates: Object.freeze(unique(message, dates)),
    numbers: Object.freeze(unique(message, numbers)),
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
  const draft = text(result.draft, LIMIT.draft);
  requireValid(!headers.test(draft) && !suspicious(draft) && !/(?:@|https?:|www\.)/iu.test(draft), 'unsafe_content');
  const {missingFacts} = result;
  requireValid(Array.isArray(missingFacts) && missingFacts.length <= 5 &&
    missingFacts.every(k => ['date','amount','decision','details','verification'].includes(k)));
  const {instruction,untrusted:{message,facts}} = request;
  for (const pattern of [numbers, dates]) {
    const evidence = new Set(unique(message + '\n' + instruction, pattern));
    requireValid(unique(draft, pattern).every(item => evidence.has(item)), 'unsupported_fact');
  }
  // An incoming request, or a previous suggestion, never authorizes a promise.
  for (const sentence of draft.split(/[.!?;\n]+/u)) {
    if (commitments.test(sentence)) {
      requireValid(instruction.split(/[.!?;\n]+/u).some(line =>
        line.trim().toLowerCase() === sentence.trim().toLowerCase()), 'unsupported_commitment');
    }
  }
  const warnings = new Set(missingFacts);
  if (facts.asksForDecision) warnings.add('decision');
  if (facts.dates.length || facts.numbers.length) warnings.add('verification');
  return Object.freeze({draft, missingFacts: Object.freeze([...warnings])});
}
