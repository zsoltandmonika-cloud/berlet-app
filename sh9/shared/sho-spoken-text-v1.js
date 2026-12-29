/* Ask Léna narration source preparation. The visual answer is never modified.
 * Not a summarizer, TTS engine or document reader. Keep this separate from exact e-book reading. */
(function(root){
'use strict';
const fold=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const sourceHeading=s=>/^(?:\d+[.)]\s*)?(?:🔎\s*)?(?:(?:felhasznalt |felhasznált )?forrasok|hivatkozasok|sources|references|supporting evidence)(?:\s|:|$)/u.test(fold(s).trim());
function inline(text){
 return String(text??'').replace(/\[(?:F|Forrás\s+)\d{1,4}(?::[^\]\r\n]*)?\](?:\(https?:\/\/[^\s)]+\))?/giu,'')
  .replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/gu,'$1')
  .replace(/https?:\/\/[^\s<>()]+/gu,'')
  .replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/gu,(_,a,b)=>a??b)
  .replace(/\*([^*\n]+)\*/gu,'$1')
  .replace(/[\x60]/gu,'').replace(/[ \t]+/gu,' ').trim();
}
function sentence(value){
 const t=inline(value);return t?(/[.!?;:]$/u.test(t)?t:t+'.'):'';
}
function prepare(answer){
 const lines=String(answer??'').replace(/\r\n?/g,'\n').split('\n'),out=[],omitted={sources:0,images:0,code:0};
 let sourceLevel=0;
 const cells=l=>l.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(inline);
 const isTable=i=>i+1<lines.length&&lines[i].includes('|')&&cells(lines[i]).length>1&&cells(lines[i+1]).length===cells(lines[i]).length&&cells(lines[i+1]).every(x=>/^:?-{3,}:?$/u.test(x));
 for(let i=0;i<lines.length;i++){
  const line=lines[i],heading=line.match(/^\s*(#{1,6})\s+(.+)$/u);
  if(heading&&sourceHeading(heading[2])){sourceLevel=heading[1].length;omitted.sources++;continue}
  if(sourceLevel){if(!heading||heading[1].length>sourceLevel)continue;sourceLevel=0}
  if(/^\s*\[\[photo(?:-search)?:[^\]\r\n]+\]\]\s*$/u.test(line)){omitted.images++;continue}
  const fence=line.match(/^\s*\x60{3}\s*([\w-]*)\s*$/u);
  if(fence){
   const block=[];while(++i<lines.length&&!/^\s*\x60{3}\s*$/u.test(lines[i]))block.push(lines[i]);
   if(['chart','kpi'].includes(fence[1])){
    try{
     const d=JSON.parse(block.join('\n'));
     if(d.title)out.push(sentence(d.title));
     if(!Array.isArray(d.items))throw Error('invalid_visual');
     for(const x of d.items){
      if(typeof x.label!=='string'||!['string','number'].includes(typeof x.value))throw Error('invalid_value');
      out.push(sentence(x.label+': '+x.value+(d.unit?' '+d.unit:'')+(x.note?'. '+x.note:'')));
     }
     if(d.note)out.push(sentence(d.note));
    }catch{omitted.code++}
   }else omitted.code++;
   continue;
  }
  if(isTable(i)){
   const labels=cells(line);i+=2;
   while(i<lines.length&&lines[i].trim()&&lines[i].includes('|')){
    const row=cells(lines[i]);if(row.length!==labels.length)break;
    out.push(sentence(row.map((v,j)=>labels[j]?labels[j]+': '+v:v).join('; ')));i++;
   }
   i--;continue;
  }
  if(heading){out.push(sentence(heading[2]),'');continue}
  if(/^\s*(?:-{3,}|\*{3,})\s*$/u.test(line))continue;
  if(!line.trim()){out.push('');continue}
  const bullet=line.match(/^\s*(?:[-+*]|\d+[.)])\s+(.+)$/u);
  out.push(bullet?sentence(bullet[1]):inline(line));
 }
 return {text:out.join('\n').replace(/\n{3,}/g,'\n\n').trim(),omitted};
}
root.SHOSpokenText=Object.freeze({prepare});
})(typeof window==='undefined'?globalThis:window);
