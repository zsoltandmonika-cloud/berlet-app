// Public query policy only. The service keeps its native adaptive reasoning by default.
function normalizedQuestion(question){return String(question||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()}
export function mediaIntent(question){
 const q=normalizedQuestion(question);
 if(/\b(?:kep(?:ek)? nelkul|foto(?:k)? nelkul|ne (?:keress|mutass|tegyel|hasznalj) kep(?:et|eket)?|no (?:images|photos|pictures)|without (?:images|photos|pictures))\b/.test(q))return 'off';
 if(/\b(?:kep(?:et|ek|ekkel|ekkel is)?|foto(?:kat|kkal|k|t)?|illusztral\w*|galeria|images?|photos?|pictures?|gallery|visual|illustrat\w*)\b/.test(q))return 'rich';
 return 'auto';
}
export function reasoningFor(question){
 const q=normalizedQuestion(question);
 if(/\b(?:mely(?:elemzes|rehato)|audit|validal\w*|optimalizal\w*|architektura|bizonyit\w*|deep research|thorough|complex|gyokerok|root cause|reszletes szakmai)\b/.test(q))return 'high';
 if(/\b(?:gyorsan|roviden|quick answer|briefly)\b/.test(q))return 'low';
 return 'auto';
}
