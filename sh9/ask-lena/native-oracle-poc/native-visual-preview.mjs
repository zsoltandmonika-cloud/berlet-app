import {nativeUnifiedResponse} from './native-unified-response-adapter.mjs';

const $=id=>document.getElementById(id);
let selected='visual',running=false;
const illustration='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="#dbe9f5"/><circle cx="500" cy="85" r="44" fill="#fff5ce"/><path d="M0 350L210 105 320 245 415 38 640 355V400H0" fill="#62758d"/><path d="M153 171L210 105 263 176 211 155 193 184ZM342 146L415 38 490 149 424 114 391 157Z" fill="#fff"/><path d="M0 340L150 285 290 348 460 260 640 340V400H0" fill="#809d92"/><text x="320" y="376" text-anchor="middle" fill="#243745" font-size="21" font-family="sans-serif">Szintetikus illusztráció</text></svg>');
const fixture={
  text:'Szia! Ez egy offline, magyar nyelvű streaming bemutató. A szöveg fokozatosan jelenik meg.',
  web:'A Matterhorn a svájci–olasz határ ikonikus hegycsúcsa. A bemutatóban a válasz után külön forráslista jelenik meg.',
  visual:'A Matterhorn jellegzetes piramis alakja az Alpok egyik legismertebb látványossága. Ez a felületi próba szintetikus képet és forrásmintát mutat.'
};
function makeResponse(mode,missing){
  const words=fixture[mode].match(/\S+\s*/gu)??[];
  const sources=mode==='text'?[]:[{url:'https://example.org/',title:'Forrásminta (nem valódi keresés)'}];
  const media=mode==='visual'&&!missing?[{image:'https://example.org/demo.jpg',source:'https://example.org/',caption:'Szintetikus Matterhorn-illusztráció'}]:[];
  const ev={type:'evidence',mode,sources,media,webCalls:mode==='text'?0:1,searchStatus:mode==='text'?'not_requested':'verified_events',mediaStatus:mode==='visual'?(media.length?'available':'missing'):'not_requested'};
  const rows=[...words.map(text=>({type:'delta',text})),ev,{type:'done',mode,answerReady:true,chars:fixture[mode].length,searchStatus:ev.searchStatus,mediaStatus:ev.mediaStatus,ttft_ms:40,total_ms:words.length*40}];
  let i=0;
  return new Response(new ReadableStream({async pull(controller){if(i===rows.length){controller.close();return;}await new Promise(r=>setTimeout(r,40));controller.enqueue(new TextEncoder().encode(JSON.stringify(rows[i++])+'\n'));}}),{headers:{'Content-Type':'application/x-ndjson'}});
}
function clear(){
  for(const id of ['pictures','missing','citations','metrics'])$(id).hidden=true;
  $('media').replaceChildren();$('sources').replaceChildren();
}
function render(result){
  $('answer').textContent=result.answer;
  if(result.media.length){
    $('pictures').hidden=false;
    for(const media of result.media){
      const fig=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');
      // Deliberately use local synthetic art, never a remote URL in this disconnected preview.
      img.src=illustration;img.alt=media.caption||'Szintetikus képminta';caption.textContent=img.alt;
      fig.append(img,caption);$('media').append(fig);
    }
  }
  $('missing').hidden=result.mediaStatus!=='missing';
  if(result.sources.length){
    $('citations').hidden=false;
    for(const source of result.sources){
      const a=document.createElement('a');a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=source.title||source.url;$('sources').append(a);
    }
  }
  $('metrics').hidden=false;
  $('metrics').textContent='Szimulált válaszidő: '+(result.nativeTiming.total_ms/1000).toFixed(2)+' mp · nincs élő AI-hívás';
}
for(const button of document.querySelectorAll('[data-mode]'))button.addEventListener('click',()=>{
  if(running)return;selected=button.dataset.mode;
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b===button));
  clear();$('answer').textContent='Indítsd a kiválasztott tesztet.';$('status').textContent='Készen áll';
});
$('theme').addEventListener('click',()=>{$('theme').textContent=document.body.classList.toggle('silver')?'Rosegold':'Silver';});
$('run').addEventListener('click',async()=>{
  if(running)return;running=true;$('run').disabled=true;clear();$('answer').textContent='';$('status').textContent='Streaming…';
  const mode=selected==='missing'?'visual':selected;
  try{
    const result=await nativeUnifiedResponse(makeResponse(mode,selected==='missing'),{mode,onPreview:answer=>{$('answer').textContent=answer;}});
    render(result);$('status').textContent='Offline teszt kész';
  }catch{$('status').textContent='Teszt hiba';}
  finally{running=false;$('run').disabled=false;}
});
