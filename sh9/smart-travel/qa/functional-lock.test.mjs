import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

// MC-002 visual-only redesign: reject changes to the observed behavior contract.
// Pinned pre-redesign source, not a moving baseline. This is a conservative static
// gate for the inventoried routes; it complements, never replaces browser QA.
const baseline='f07c30807445a6758601441c352f1dbbecf540e8';
const root='sh9/smart-travel/';
const routes=[
 'index.html','public-transport/index.html','public-transport/smart-trip/index.html',
 'taxi/index.html','my-trips/index.html','public-transport/bkk/grand-concept/index.html',
 'public-transport/mav/index.html','public-transport/volan/index.html'
];
const interactive=new Set(['a','button','input','select','option','textarea','form','dialog','iframe']);
const behavior=new Set(['id','name','href','action','method','type','target','rel','value','disabled','checked','selected','required','multiple','readonly','min','max','step','pattern','accept','form','formaction','formmethod','tabindex','contenteditable','role','download','hidden','open','srcdoc','sandbox','allow','for']);
const norm=s=>s.replace(/\r\n/g,'\n');
const attrs=s=>{
 const a=[];
 for(const m of s.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))
  a.push([m[1].toLowerCase(),m[2]??m[3]??m[4]??true]);
 return a.sort((x,y)=>x[0].localeCompare(y[0]));
};
function contract(html){
 const scripts=[];
 let clean=norm(html).replace(/<!--[\s\S]*?-->/g,'').replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,(_,attr,body)=>{
  scripts.push([attrs(attr),body]);return '';
 }).replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'');
 const controls=[];
 for(const m of clean.matchAll(/<([a-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)){
  const tag=m[1].toLowerCase();
  const a=attrs(m[2]).filter(([k])=>behavior.has(k)||k.startsWith('on')||(k.startsWith('data-')&&!k.startsWith('data-i18n'))||(k==='src'&&tag==='iframe'));
  if(interactive.has(tag)||a.some(([k])=>k==='id'||k.startsWith('on')||k.startsWith('data-')))controls.push(JSON.stringify([tag,a]));
 }
 return {scripts,controls:controls.sort()};
}
test('visual-only change accepted; changed behavior rejected',()=>{
 const old='<style>.a{color:red}</style><button id="go" class="a" data-href="./trips/" onclick="openTrip()">Go</button><script>window.openTrip=()=>1;</script>';
 assert.deepEqual(contract(old),contract(old.replace('color:red','color:blue').replace('class="a"','class="b"').replace('>Go<','>Utazás<')));
 for(const changed of [old.replace('./trips/','./other/'),old.replace('onclick="openTrip()"','onclick="noop()"'),old.replace('id="go"','id="gone"'),old.replace('()=>1','()=>2'),old.replace(/<button.*?<\/button>/,'')])assert.notDeepEqual(contract(old),contract(changed));
});
for(const route of routes)test('MC-002 behavior lock: '+route,()=>{
 const file=root+route;
 const before=execFileSync('git',['show',baseline+':'+file],{encoding:'utf8',maxBuffer:8*1024*1024});
 const after=readFileSync(file,'utf8');
 assert.deepEqual(contract(after),contract(before),'Protected route, control, or script changed; require explicit review.');
});
