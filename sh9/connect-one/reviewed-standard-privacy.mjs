// Conservative screening for the reviewed-standard route, not a DLP guarantee.
export const REVIEWED_STANDARD='reviewed_standard';
export const REVIEWED_CONSENT='reviewed_standard_v1';
const category=/(?:medical|diagnos|prescription|medication|lab result|health record|patient|kórház|orvos|lelet|betegség|diagnóz|gyógyszer|betegadat|taj.szám|card number|bank account|bank statement|iban|password|passcode|secret key|api.key|social security|passport|tax return|legal advice|lawsuit|confidential|non.disclosure|salary|payroll|bankszámla|bankkártya|jelszó|titkos|adóbevallás|fizetési jegyzék|munkabér|útlevél|személyi igazolvány|ügyvédi|bíróság|bizalmas|egészségügyi)/iu;
const identifying=/(?:@|https?:|www\.|\b\d{5,}\b|\+?\d[\d ()-]{8,}\d|\b[A-Z]{2}\d{2}[A-Z0-9 ]{12,}\b)/u;
const normalize=s=>s.normalize('NFKC').replace(/\s+/gu,' ').trim();
export function reviewedStandardPayload(request,source=request?.untrusted?.message){
 const excerpt=request?.untrusted?.message,instruction=request?.instruction,preview=request?.preview;
 if(typeof source!=='string'||typeof excerpt!=='string'||!excerpt.trim()||excerpt.length>2000||
    typeof instruction!=='string'||!instruction.trim()||instruction.length>1200||
    !(preview===null||typeof preview==='string'&&preview.length<=2000)||!source.includes(excerpt))return false;
 // Screen likely sensitive categories in the complete canonical opened text;
 // reject obvious identifiers in all fields actually sent to the provider.
 return !category.test(normalize(source))&&[excerpt,instruction,preview??''].every(v=>!category.test(normalize(v))&&!identifying.test(normalize(v)));
}
