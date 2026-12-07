(function(){
"use strict";
const api=window.SHO_THEME_STUDIO_V1, el=id=>document.getElementById(id), frame=el("preview"), state=api.open(window.localStorage), source=new URL("../index.html",location.href), forceOriginal=new URLSearchParams(location.search).get("escape")==="1";
let draft=JSON.parse(JSON.stringify(api.candidate)), imported=false, sourceHTML=null, request=0, renderedOriginal=false;
const msg=s=>el("status").textContent=s;
const clone=x=>JSON.parse(JSON.stringify(x));
const cssKeys={background:"bg",surface:"surface",primary:"primary",highlight:"highlight",edge:"edge",glow:"glow",text:"text",muted:"muted"};
const origin=location.origin;
function renderColors(){const box=el("colors");box.replaceChildren();for(const f of api.fields){const label=document.createElement("label"), input=document.createElement("input");label.textContent=f;input.type="color";input.value=draft.profiles[el("profile").value][f];input.addEventListener("input",()=>{draft.profiles[el("profile").value][f]=input.value});label.append(input);box.append(label)}}
function refresh(){const s=state.read();el("baseline").textContent=s.baseline?"Original saved · "+(s.restoreVerified?"Restore confirmed":"Restore ellenőrzés szükséges"):"Original még nincs mentve";el("save").disabled=!imported||!!s.baseline||forceOriginal;el("verify").disabled=!s.baseline||!s.restoreAttempted||s.active!=="original"||!renderedOriginal||forceOriginal;el("saveDraft").disabled=!s.baseline||forceOriginal;el("deploy").disabled=!s.restoreVerified||!s.revisions.length||forceOriginal;const select=el("revision"),prior=select.value;select.replaceChildren();s.revisions.forEach((p,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent="v"+(i+1)+" · "+p.name;select.append(o)});if([...select.options].some(o=>o.value===prior))select.value=prior;el("active").textContent="Preview: "+(forceOriginal?"Original Safe Mode":state.getActive().name);frame.style.width=el("size").value+"px";frame.style.height=el("size").value==="412"?"900px":"800px"}
async function getSource(){if(sourceHTML!==null)return sourceHTML;const r=await fetch(source,{cache:"no-store",credentials:"omit"});if(!r.ok)throw Error("Startpage source HTTP "+r.status);const bytes=new Uint8Array(await r.arrayBuffer()),header=new TextEncoder().encode("blob "+bytes.length+"\0"),gitBlob=new Uint8Array(header.length+bytes.length);gitBlob.set(header);gitBlob.set(bytes,header.length);const digest=[...new Uint8Array(await crypto.subtle.digest("SHA-1",gitBlob))].map(x=>x.toString(16).padStart(2,"0")).join("");if(digest!=="9b7cd2cb7d34c2a5ba4e7a702c1adb6c8c3ddc08")throw Error("A Startpage eltér a mentett Git baseline-tól; preview letiltva.");const raw=new TextDecoder().decode(bytes);sourceHTML=raw;return raw}
async function preview(){const serial=++request;renderedOriginal=false;refresh();const p=forceOriginal?api.original:state.getActive();try{const raw=await getSource();if(serial!==request)return;const doc=new DOMParser().parseFromString(raw,"text/html");
doc.querySelectorAll("script,iframe,object,embed,base,meta[http-equiv],link:not([rel=stylesheet]),form").forEach(n=>n.remove());
for(const n of doc.querySelectorAll("*"))for(const at of [...n.attributes])if(/^on/i.test(at.name)||["srcdoc","action","formaction","ping","autofocus"].includes(at.name)||n.tagName==="A"&&at.name==="href")n.removeAttribute(at.name);
for(const n of doc.querySelectorAll("[src],[href]"))for(const attr of ["src","href"]){const v=n.getAttribute(attr);if(!v)continue;const u=new URL(v,source);if(u.origin!==origin&&u.protocol!=="data:")n.removeAttribute(attr);else if(u.origin===origin&&v.startsWith("/berlet-app/"))n.setAttribute(attr,new URL("../../"+v.slice("/berlet-app/".length),location.href).href)}
const base=doc.createElement("base");base.href=source.href;doc.head.prepend(base);
const csp=doc.createElement("meta");csp.httpEquiv="Content-Security-Policy";csp.content="default-src 'none'; script-src 'none'; connect-src 'none'; form-action 'none'; frame-src 'none'; style-src 'unsafe-inline' "+origin+"; img-src "+origin+" data:; font-src "+origin+" data:; base-uri "+origin;doc.head.prepend(csp);
const root=doc.documentElement;delete root.dataset.shoQuietLuxury;root.dataset.sh9GoldenProfile=el("profile").value;root.dataset.lpvOwner=el("profile").value;
if(p.id!=="original"){root.dataset.shoQuietLuxury="on";for(const f of api.fields)root.style.setProperty("--ql-"+cssKeys[f],p.profiles[el("profile").value][f]);}
const safe=doc.createElement("style");safe.textContent="body{pointer-events:none!important}";doc.head.append(safe);
frame.onload=()=>{if(serial!==request)return;renderedOriginal=p.id==="original";refresh();msg("Statikus preview betöltve: "+p.name)};frame.srcdoc="<!doctype html>"+root.outerHTML;
}catch(e){msg("Preview hiba: "+e.message);refresh()}}
function action(fn){try{fn();refresh()}catch(e){msg(e.message);refresh()}}
function exportJSON(name,p){const u=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
el("commit").textContent=api.original.sourceCommit;
el("import").onclick=async()=>{try{await getSource();imported=true;msg("Main baseline azonosítva; Save Original elérhető.");refresh()}catch(e){msg(e.message)}};
el("save").onclick=()=>action(()=>{state.saveOriginal();msg("Original mentve és visszaolvasva.");preview()});
el("restore").onclick=()=>action(()=>{state.restore();msg("Original visszaállítva a preview-ban; ellenőrizd a képet.");preview()});
el("escape").onclick=()=>{try{state.restore()}catch(_){}location.replace("original-safe.html")};
el("verify").onclick=()=>action(()=>{if(!renderedOriginal)throw Error("Original preview még nem töltődött be");state.verifyRestore();msg("Vizuális visszaállítás admin által megerősítve.")});
el("saveDraft").onclick=()=>action(()=>{const s=state.saveDraft(clone(draft));msg("Draft v"+s.revisions.length+" mentve.");refresh();el("revision").value=String(s.revisions.length-1)});
el("deploy").onclick=()=>action(()=>{state.activate(Number(el("revision").value));preview()});
el("exportOriginal").onclick=()=>action(()=>{const s=state.read();if(!s.baseline)throw Error("Original még nincs mentve");exportJSON("sho-original-standard.json",s.baseline)});
el("exportDraft").onclick=()=>exportJSON("sho-quiet-luxury-draft.json",draft);
el("profile").onchange=()=>{renderColors();preview()};el("size").onchange=refresh;
if(forceOriginal)for(const id of ["import","save","restore","verify","saveDraft","deploy"])el(id).disabled=true;
renderColors();refresh();preview();
})();