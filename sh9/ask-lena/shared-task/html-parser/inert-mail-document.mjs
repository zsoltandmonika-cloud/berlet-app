// Inert AST-only adapter for the existing openedText contract.
// Deliberately exposes only the small DOM subset that contract uses.
// No browser emulation, CSS engine, resource loading, serialization or scripts.
import {parseFragment,defaultTreeAdapter} from 'parse5';
const HTML='http://www.w3.org/1999/xhtml';
const tagSet=/^[a-z][a-z0-9]*$/i;
const attrs=new Set(['hidden','aria-hidden','type','style','class','id']);
function wrap(n){
 if(n.nodeName==='#text')return Object.freeze({nodeType:3,data:n.value});
 if(!n.tagName)return Object.freeze({nodeType:8});
 const a=Object.fromEntries((n.attrs??[]).filter(x=>!x.namespace&&attrs.has(x.name)).map(x=>[x.name,x.value]));
 const getAttribute=k=>Object.hasOwn(a,k)?a[k]:null;
 function matches(selector){
  return selector.split(',').some(s=>{
   if(s.startsWith('.'))return (getAttribute('class')??'').split(/[\t\n\f\r ]+/).includes(s.slice(1));
   if(s.startsWith('#'))return getAttribute('id')===s.slice(1);
   if(s==='[hidden]')return getAttribute('hidden')!==null;
   if(s==='[aria-hidden="true"]')return getAttribute('aria-hidden')==='true';
   if(s==='[type="cite"]')return (getAttribute('type')??'').toLowerCase()==='cite';
   if(tagSet.test(s))return n.tagName===s;
   throw Error('unsupported_selector');
  });
 }
 // Lazy traversal: the shared extractor enforces its own depth limit, and
 // skipped subtrees are never recursively converted.
 return Object.freeze({nodeType:1,getAttribute,matches,get childNodes(){return (n.childNodes??[]).map(wrap)}});
}
export function createInertMailDocument(){
 return Object.freeze({createElement(tag){
  if(tag!=='template')throw Error('unsupported_element');
  let fragment=null;
  return {set innerHTML(html){
   if(typeof html!=='string'||html.length>200000||!html.isWellFormed())throw Error('invalid_text');
   const context=defaultTreeAdapter.createElement('template',HTML,[]);
   defaultTreeAdapter.setTemplateContent(context,defaultTreeAdapter.createDocumentFragment());
   fragment=parseFragment(context,html,{scriptingEnabled:true});
  },get content(){
   if(!fragment)throw Error('missing_fragment');
   return Object.freeze({childNodes:fragment.childNodes.map(wrap)});
  }};
 }});
}
