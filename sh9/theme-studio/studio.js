(function(){
"use strict";
const api=window.SHO_THEME_STUDIO_V1, el=id=>document.getElementById(id), frame=el("preview"), state=api.open(window.localStorage), source=new URL("../index.html",location.href), forceOriginal=new URLSearchParams(location.search).get("escape")==="1";
const draftKey="sho-theme-studio-live-draft-v1",viewOnly=new URLSearchParams(location.search).get("view")==="1";
let mode="saved", draft=JSON.parse(JSON.stringify(api.candidate)), imported=false, sourceHTML=null, request=0, renderedOriginal=false;
const msg=s=>el("status").textContent=s;
const clone=x=>JSON.parse(JSON.stringify(x));
const cssKeys={background:"bg",surface:"surface",primary:"primary",highlight:"highlight",edge:"edge",glow:"glow",text:"text",muted:"muted"};
const origin=location.origin;
function currentPack(){return forceOriginal||mode==="original"?api.original:mode==="draft"?draft:state.getActive()}
function effects(){const profile=draft.profiles[el("profile").value];return profile.effects||(profile.effects={glow:35,glass:40})}
function readLive(){mode="saved";try{const x=JSON.parse(localStorage.getItem(draftKey));if(x&&api.validPack(x.draft)){draft=x.draft;mode=["saved","original","draft"].includes(x.mode)?x.mode:"saved";if(["m","z"].includes(x.profile))el("profile").value=x.profile;if(["412","768","1200"].includes(x.size))el("size").value=x.size}}catch(_){}}
function publishLive(){if(viewOnly)return;try{localStorage.setItem(draftKey,JSON.stringify({draft,mode,profile:el("profile").value,size:el("size").value}))}catch(_){}}
let pendingPreview;
function live(){mode="draft";publishLive();clearTimeout(pendingPreview);pendingPreview=setTimeout(preview,70)}
function clearLive(){clearTimeout(pendingPreview);mode="saved";publishLive()}
function renderEffects(){const x=effects();for(const k of ["glow","glass"]){el(k).value=x[k];el(k+"Value").textContent=x[k]+"%"}}

function renderColors(){const box=el("colors");box.replaceChildren();for(const f of api.fields){const label=document.createElement("label"), input=document.createElement("input");label.textContent=f;input.type="color";input.value=draft.profiles[el("profile").value][f];input.addEventListener("input",()=>{draft.profiles[el("profile").value][f]=input.value;live()});label.append(input);box.append(label)}}
function refresh(){const s=state.read();el("baseline").textContent=s.baseline?"Original saved · "+(s.restoreVerified?"Restore confirmed":"Restore ellenőrzés szükséges"):"Original még nincs mentve";el("save").disabled=!imported||!!s.baseline||forceOriginal;el("verify").disabled=!s.baseline||!s.restoreAttempted||s.active!=="original"||!renderedOriginal||mode==="draft"||forceOriginal;el("saveDraft").disabled=!s.baseline||forceOriginal;el("deploy").disabled=!s.restoreVerified||!s.revisions.length||forceOriginal;const select=el("revision"),prior=select.value;select.replaceChildren();s.revisions.forEach((p,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent="v"+(i+1)+" · "+p.name;select.append(o)});if([...select.options].some(o=>o.value===prior))select.value=prior;el("active").textContent="Preview: "+(forceOriginal?"Original Safe Mode":currentPack().name+(mode==="draft"?" · unsaved live":""));el("device").dataset.wide=el("size").value==="412"?"no":"yes";frame.style.width=el("size").value+"px";frame.style.height=el("size").value==="412"?"915px":el("size").value==="768"?"1024px":"800px"}
async function getSource(){if(sourceHTML!==null)return sourceHTML;const r=await fetch(source,{cache:"no-store",credentials:"omit"});if(!r.ok)throw Error("Startpage source HTTP "+r.status);const bytes=new Uint8Array(await r.arrayBuffer()),header=new TextEncoder().encode("blob "+bytes.length+"\0"),gitBlob=new Uint8Array(header.length+bytes.length);gitBlob.set(header);gitBlob.set(bytes,header.length);const digest=[...new Uint8Array(await crypto.subtle.digest("SHA-1",gitBlob))].map(x=>x.toString(16).padStart(2,"0")).join("");if(digest!=="9b7cd2cb7d34c2a5ba4e7a702c1adb6c8c3ddc08")throw Error("A Startpage eltér a mentett Git baseline-tól; preview letiltva.");const raw=new TextDecoder().decode(bytes);sourceHTML=raw;return raw}
async function preview(){const serial=++request;renderedOriginal=false;refresh();const p=currentPack();try{const raw=await getSource();if(serial!==request)return;const doc=new DOMParser().parseFromString(raw,"text/html");
doc.querySelectorAll("script,iframe,object,embed,base,meta[http-equiv],link:not([rel=stylesheet]),form").forEach(n=>n.remove());
for(const n of doc.querySelectorAll("*"))for(const at of [...n.attributes])if(/^on/i.test(at.name)||["srcdoc","action","formaction","ping","autofocus"].includes(at.name)||n.tagName==="A"&&at.name==="href")n.removeAttribute(at.name);
for(const n of doc.querySelectorAll("[src],[href]"))for(const attr of ["src","href"]){const v=n.getAttribute(attr);if(!v)continue;const u=new URL(v,source);if(u.origin!==origin&&u.protocol!=="data:")n.removeAttribute(attr);else if(u.origin===origin&&v.startsWith("/berlet-app/"))n.setAttribute(attr,new URL("../../"+v.slice("/berlet-app/".length),location.href).href)}
const base=doc.createElement("base");base.href=source.href;doc.head.prepend(base);
const csp=doc.createElement("meta");csp.httpEquiv="Content-Security-Policy";csp.content="default-src 'none'; script-src 'none'; connect-src 'none'; form-action 'none'; frame-src 'none'; style-src 'unsafe-inline' "+origin+"; img-src "+origin+" data:; font-src "+origin+" data:; base-uri "+origin;doc.head.prepend(csp);
const root=doc.documentElement;delete root.dataset.shoQuietLuxury;root.dataset.sh9GoldenProfile=el("profile").value;root.dataset.lpvOwner=el("profile").value;
if(p.id!=="original"){root.dataset.shoQuietLuxury="on";for(const f of api.fields)root.style.setProperty("--ql-"+cssKeys[f],p.profiles[el("profile").value][f]);const e=p.profiles[el("profile").value].effects;if(e){const g=e.glow, opacity=100-e.glass;root.style.setProperty("--ql-glass","linear-gradient(145deg,color-mix(in srgb,var(--ql-highlight) "+Math.round(opacity*.4)+"%,transparent),color-mix(in srgb,var(--ql-surface) "+opacity+"%,transparent) 35%,color-mix(in srgb,var(--ql-bg) "+opacity+"%,transparent) 83%,color-mix(in srgb,var(--ql-primary) "+Math.round(opacity*.4)+"%,transparent))");root.style.setProperty("--ql-shadow","inset 0 1px 2px #ffffff65,inset 0 -2px 6px #0008,0 5px 14px #0006,0 0 "+Math.round(g*.4)+"px color-mix(in srgb,var(--ql-glow) "+g+"%,transparent)")};}
const safe=doc.createElement("style");safe.textContent="body{pointer-events:none!important}";doc.head.append(safe);
frame.onload=()=>{if(serial!==request)return;renderedOriginal=p.id==="original"&&state.getActive().id==="original";refresh();msg("Statikus preview betöltve: "+p.name)};frame.srcdoc="<!doctype html>"+root.outerHTML;
}catch(e){msg("Preview hiba: "+e.message);refresh()}}
function action(fn){try{fn();refresh()}catch(e){msg(e.message);refresh()}}
function exportJSON(name,p){const u=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
el("commit").textContent=api.original.sourceCommit;
el("import").onclick=async()=>{try{await getSource();imported=true;msg("Main baseline azonosítva; Save Original elérhető.");refresh()}catch(e){msg(e.message)}};
el("save").onclick=()=>action(()=>{state.saveOriginal();clearLive();msg("Original mentve és visszaolvasva.");preview()});
el("restore").onclick=()=>action(()=>{state.restore();clearLive();msg("Original visszaállítva a preview-ban; ellenőrizd a képet.");preview()});
el("escape").onclick=()=>{clearTimeout(pendingPreview);try{state.restore()}catch(_){}mode="original";try{localStorage.setItem(draftKey,JSON.stringify({draft,mode,profile:el("profile").value,size:el("size").value}))}catch(_){}location.replace("original-safe.html")};
el("verify").onclick=()=>action(()=>{if(!renderedOriginal)throw Error("Original preview még nem töltődött be");state.verifyRestore();msg("Vizuális visszaállítás admin által megerősítve.")});
el("saveDraft").onclick=()=>action(()=>{const s=state.saveDraft(clone(draft));msg("Draft v"+s.revisions.length+" mentve.");refresh();el("revision").value=String(s.revisions.length-1)});
el("deploy").onclick=()=>action(()=>{state.activate(Number(el("revision").value));clearLive();preview()});
el("exportOriginal").onclick=()=>action(()=>{const s=state.read();if(!s.baseline)throw Error("Original még nincs mentve");exportJSON("sho-original-standard.json",s.baseline)});
el("exportDraft").onclick=()=>exportJSON("sho-quiet-luxury-draft.json",draft);
el("profile").onchange=()=>{renderColors();renderEffects();publishLive();preview()};el("size").onchange=()=>{publishLive();refresh()};
for(const k of ["glow","glass"])el(k).oninput=()=>{effects()[k]=Number(el(k).value);el(k+"Value").textContent=el(k).value+"%";live()};
el("liveDraft").onclick=()=>{mode="draft";publishLive();preview()};
el("showOriginal").onclick=()=>{mode="original";publishLive();preview()};
el("full").onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await el("previewPanel").requestFullscreen()}catch(e){msg("Fullscreen unavailable: "+e.message)}};
el("external").onclick=()=>{publishLive();window.open(new URL("?view=1",location.href).href,"_blank","noopener")};
window.addEventListener("storage",e=>{if(viewOnly&&(e.key===draftKey||e.key===api.key)){readLive();renderColors();renderEffects();preview()}});
if(viewOnly)document.body.dataset.previewOnly="yes";
readLive();renderEffects();
if(forceOriginal)for(const id of ["import","save","restore","verify","saveDraft","deploy"])el(id).disabled=true;
renderColors();refresh();preview();
})();