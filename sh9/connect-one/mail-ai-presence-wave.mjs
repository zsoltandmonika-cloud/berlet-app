// Decorative presence wave, not a microphone or a signal of live inference.
export function createAiPresenceWave(doc){
 const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 42 20');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.classList.add('co-ai-wave');
 const path=doc.createElementNS(ns,'path');path.setAttribute('d','M2 10H7L11 7L15 14L20 3L25 17L30 7L34 10H40');svg.append(path);return svg;
}
