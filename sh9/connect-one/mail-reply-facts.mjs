// Closed HU/EN vocabulary for advisory checks, never a general translator.
// Each row identifies the same day. No inferred calendar date, time or recurrence.
const weekdays = [
  ['monday','hétfő','hétfőn','hétfőt','hétfői','hétfőre'],
  ['tuesday','kedd','kedden','keddet','keddi','keddre'],
  ['wednesday','szerda','szerdán','szerdát','szerdai','szerdára'],
  ['thursday','csütörtök','csütörtökön','csütörtököt','csütörtöki','csütörtökre'],
  ['friday','péntek','pénteken','pénteket','pénteki','péntekre'],
  ['saturday','szombat','szombaton','szombatot','szombati','szombatra'],
  ['sunday','vasárnap','vasárnapon','vasárnapot','vasárnapi','vasárnapra']
];
const calendar = [...weekdays, ['tomorrow','holnap'], ['today','ma'], ['tonight','ma este'],
  ['january','január'],['february','február'],['march','március'],['april','április'],
  ['may','május'],['june','június'],['july','július'],['august','augusztus'],
  ['september','szeptember'],['october','október'],['november'],['december']];
const normalized = value => value.normalize('NFKC').toLowerCase().replace(/’/g,"'").trim();
const unique = items => [...new Set(items)];
const aliases = new Map(calendar.flatMap(row => row.map(word => [word,row[0]])));
const dayNames = new Set(weekdays.map(row => row[0]));
const datePattern = /(?<!\p{L})(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|tonight|january|february|march|april|may(?!\s+(?:i|we|you)\b)|june|july|august|september|october|november|december|ma este|ma|(?:hétfő|kedd|szerd[aá]|csütörtök|péntek|szombat|vasárnap|holnap|január|február|március|április|május|június|július|augusztus|szeptember|október|november|december)\p{L}*)(?!\p{L})/gu;
// Bind numbers to their units. Spaced thousands are one token, so a count
// elsewhere in the message cannot supply a different leading group.
const units = new Map([
  ['€','eur'],['euró','eur'],['eurót','eur'],['euros','eur'],['euro','eur'],['£','gbp'],
  ['ft','huf'],['forint','huf'],['forintot','huf'],['dollars','dollar'],['dollár','dollar'],['dollárt','dollar']
]);
const unit = '(?:eurót?|euros?|dollars?|dollárt?|forint(?:ot)?|eur|usd|gbp|cad|aud|chf|huf|ft|pln|czk|ron|jpy|cny|inr|nok|sek|dkk|nzd|hkd|sgd|brl|mxn|[%€$£¥])';
const quantity = new RegExp(
  '(?:(?<!\\p{L})('+unit+')[ \\t]*)?'+
  '([+-]?\\d+(?:[ \\t]\\d{3}(?!\\d))*(?:[.,:/-]\\d+)*)'+
  '(?:[ \\t]*('+unit+'|[ap]\\.?m\\.?)(?!\\p{L}))?', 'gu');

// Retain adjacent calendar pairs so two real alternatives cannot be spliced
// into a new date. Unknown inflections stay literal rather than being guessed.
function calendarFacts(source) {
  const dates = [], pairs = [];
  for (const match of source.matchAll(datePattern)) {
    const name = aliases.get(match[0]) || match[0];
    dates.push(name);
    const after = source.slice(match.index+match[0].length,match.index+match[0].length+30);
    const before = source.slice(Math.max(0,match.index-18),match.index);
    const following = after.match(/^(?:,?\s+)(?:at )?(\d+(?::\d+)?)/u);
    const preceding = before.match(/(\d{1,2})(?:st|nd|rd|th)?\s+(?:of )?$/u);
    for (const adjacent of [following,preceding]) if (adjacent) pairs.push(name+' '+adjacent[1]);
  }
  return {dates:unique(dates),pairs:unique(pairs)};
}

export function extractFacts(value) {
  const source = normalized(value);
  const quantities = [], numbers = [];
  for (const [,prefix,amount,suffix] of source.matchAll(quantity)) {
    const raw = amount.replace(/[ \t]/gu,'');
    // Normalize only one or two fractional currency digits, never ambiguous
    // punctuation such as 1,000 vs 1.000, dates or arbitrary identifiers.
    const n = prefix || suffix ? raw.replace(/^([+-]?\d+),(\d{1,2})$/, '$1.$2') : raw;
    numbers.push(n);
    const labels = [prefix,suffix].filter(Boolean).map(u => units.get(u) || u.replaceAll('.',''));
    quantities.push([...labels,n].join(' '));
  }
  return {...calendarFacts(source),numbers:unique(numbers),quantities:unique(quantities)};
}

// Match a whole, affirmative clause in one of two distinct categories. No
// substring match, translation supplied by a model, or inference from a sender.
const availability = [
  /^@ (?:works(?: (?:well )?for me)?|suits me|is (?:fine|good|suitable|perfect)(?: for me)?)$/u,
  /^(?:i can make it|i am available|i'm available) (?:on )?@$/u,
  /^(?:nekem )?(?:a |az )?@(?: időpont)? (?:megfelel|megfelelő|jó|alkalmas)(?: (?:nekem|számomra))?$/u,
  /^(?:megfelel|jó) (?:nekem )?(?:a |az )?@$/u
];
const attendance = [
  /^i(?: will|'ll) (?:attend(?: the meeting)?|be there) (?:on )?@$/u,
  /^@ (?:ott leszek|részt veszek(?: a találkozón)?)$/u,
  /^(?:ott leszek @|részt veszek az? @ találkozón)$/u
];

function schedule(value, owner) {
  let phrase = normalized(value).replace(/[.!]+$/u,'').replace(/\s+/gu,' ');
  if (phrase.includes('@')) return null;
  const days = [];
  phrase = phrase.replace(datePattern, token => {
    days.push(aliases.get(token));
    return '@';
  });
  if (days.length !== 1 || !dayNames.has(days[0])) return null;
  if (owner) {
    phrase = phrase.replace(/^(?:please |kérlek,? )/u,'');
    if (/^(?:confirm @|(?:erősítsd meg|igazold vissza) (?:a |az )?@(?: időpontot| találkozót)?)$/u.test(phrase))
      return {kind:'availability',day:days[0]};
    phrase = phrase.replace(/^(?:confirm|say|tell them|let them know)(?: that)? |^(?:erősítsd meg|igazold vissza|írd meg|jelezd)(?:,? hogy)? /u,'');
  } else {
    if (/^(?:i (?:can )?confirm @|megerősítem (?:a |az )?@)$/u.test(phrase))
      return {kind:'availability',day:days[0]};
    phrase = phrase.replace(/^(?:i (?:can )?confirm(?: that)? |megerősítem,? hogy )/u,'');
  }
  if (availability.some(pattern => pattern.test(phrase))) return {kind:'availability',day:days[0]};
  if (attendance.some(pattern => pattern.test(phrase))) return {kind:'attendance',day:days[0]};
  return null;
}

const commitments = /\b(?:will|shall|promise|guarantee|accepted|accept|agreed|agree|approved|approve|confirmed|confirm|commit|definitely|(?:i|we) can|attending|(?:payment|transfer) is complete|count on me|have paid|have sent|booked|paid|transferred|works for me|available|see you|i am in|i'm in|i am going|i'm going|can make it)\b|'ll\b|vállal|ígér|elfogad|jóváhagy|megerősít|fizet|utal[otn]|küld[öetj]|ott leszek|részt veszek|megfelel|garantál|számíthat|biztosítom|fogok|megyek|megoldom|érkezem|találkozunk|rendben van/iu;

function statements(value) {
  return normalized(value).split(/(?:[.!](?!\d)|\n|(?<=\?))/u).map(line => line.trim()).filter(Boolean);
}
// A narrowly bounded request addressed to the recipient is not an owner's
// commitment. Match the entire clause, never a substring or arbitrary object.
// Other dates, amounts, promises and mixed clauses still go through review.
const huRecipientRequest = /^(?:(?:kérlek,? |kérem,? )?(?:küldd|küldje|küldjétek|küldjék) el|(?:kérlek,? |kérem,? )?(?:el tudnád|el tudná|el tudnátok|el tudnák|el tudod|el tudja) küldeni) (?:a |az )?(?:találkozó |megbeszélés |értekezlet )?(?:napirend(?:et|jét)|részlete(?:ket|it)|időpont(?:ot|ját))\??$/u;
// Conditional request to the recipient, including the actual v2 model output.
// First-person forms and ambiguous "elküldenék" remain subject to review.
const huConditionalRecipientRequest = /^(?:(?:kérlek,? |kérem,? )?elkülden(?:éd|é|étek)(?:,? (?:kérlek|kérem),?)?) (?:a |az )?(?:találkozó |megbeszélés |értekezlet )?(?:napirend(?:et|jét)|részlete(?:ket|it)|időpont(?:ot|ját))\?$/u;
// A whole, stand-alone acknowledgement or recipient-directed request is not a promise.
// Keep money, acceptance, dates, mixed clauses and first-person undertakings in review.
const neutralAcknowledgement = /^(?:rendben,? köszönöm(?: a tájékoztatást| az üzenetet| a visszajelzést)?|köszönöm,? hogy jelezte|noted,? thank you|thank you,? understood)$/u;
const neutralRecipientQuestion = /^(?:(?:could|would|can) you (?:please )?(?:send|share|provide|clarify) (?:the |your )?(?:details|agenda|information|document|documents|feedback|next steps|proposed schedule)|(?:kérlek,? |kérem,? )?(?:küldd|küldje|küldjétek|küldjék) el (?:a |az )?(?:dokumentumot|dokumentumokat|tájékoztatót|információkat|ütemezést|következő lépéseket)|elkülden(?:éd|é|étek)(?:,? (?:kérlek|kérem),?)? (?:a |az )?(?:dokumentumot|dokumentumokat|tájékoztatót|információkat|ütemezést|következő lépéseket))\?$/u;
function requiresApproval(sentence) {
  if (neutralAcknowledgement.test(sentence)||neutralRecipientQuestion.test(sentence)) return false;
  if (huRecipientRequest.test(sentence)||huConditionalRecipientRequest.test(sentence)) return false;
  if (/^(?:can|could|would) you (?:please )?confirm (?:the )?(?:time|date|details|agenda)\?$/u.test(sentence)) return false;
  if (/\b(?:count me in|i(?: am|'m) (?:coming|happy to join)|i plan to attend)\b|jövök|ott vagyok|ott leszünk|érkezünk/u.test(sentence)) return true;
  return /^(?:yes|agreed|igen|rendben)(?:$|[ ,])/u.test(sentence) || commitments.test(sentence) ||
    (calendarFacts(sentence).dates.length > 0 && /\b(?:work|works|fine|good|suitable|great|perfect|suits|not|cannot)\b|jó|alkalmas|tökéletes|nem|felel meg/u.test(sentence));
}

// No arithmetic or conversion of scale, frequency or unit prices. A number
// without its qualifier is not evidence for a total (or the reverse).
const qualified = /(?<!\p{L})(?:hundreds?|thousands?|millions?|billions?|trillions?|ezer\p{L}*|millió\p{L}*|milliárd\p{L}*|per|each|hourly|daily|weekly|monthly|yearly|annually|total|összesen|óránként|naponta|havonta|évente|darabonként)(?!\p{L})|\/\s*\p{L}/u;
const negative = /\b(?:no|not|never|cannot|ne|nem|semmiképp|tilos|without|omit|exclude)\b|n't\b/u;

export function reviewFacts(draft, message, instruction) {
  const authorized = schedule(instruction,true);
  const literal = statements(instruction);
  const confirmations = [];
  for (const sentence of statements(draft)) {
    const proposal = schedule(sentence,false);
    if (!proposal && !requiresApproval(sentence)) continue;
    if (proposal && authorized && proposal.day === authorized.day && proposal.kind === authorized.kind) {
      confirmations.push(Object.freeze(proposal));
    } else if (literal.length === 1 && literal[0] === sentence && !sentence.includes('?')) {
      // Unclassified commitments (including money) retain the exact-word rule.
      confirmations.push(Object.freeze({kind:'literal',statement:sentence}));
    } else throw Error('unsupported_commitment');
  }
  if (confirmations.length > 1) throw Error('unsupported_commitment');
  const owner = extractFacts(instruction), source = extractFacts(message), reply = extractFacts(draft);
  if ((reply.dates.length || reply.quantities.length) && negative.test(normalized(instruction)))
    throw Error('unsupported_commitment');
  if (reply.quantities.length) {
    const evidence = owner.quantities.length ? instruction : message;
    if ((qualified.test(normalized(evidence)) || qualified.test(normalized(draft))) &&
        normalized(draft) !== normalized(instruction)) throw Error('unsupported_fact');
  }
  for (const key of ['dates','pairs','quantities']) {
    // When the owner specifies a value the sender cannot supply an alternative.
    const evidence = owner[key].length ? owner[key] : source[key];
    if (reply[key].some(item => !evidence.includes(item))) throw Error('unsupported_fact');
  }
  return confirmations[0] || null;
}

export function confirmationLabel(proposal,en) {
  if (proposal.kind === 'literal') return en ? 'I approve this exact commitment.' : 'Jóváhagyom ezt a pontos vállalást.';
  const row = weekdays.find(([name]) => name === proposal.day);
  const day = row[0][0].toUpperCase()+row[0].slice(1);
  if (proposal.kind === 'attendance')
    return en ? 'I will attend on '+day+'.' : 'Ott leszek '+row[2]+'.';
  return en ? day+' works for me.' : 'Megfelel nekem a '+row[1]+'.';
}
