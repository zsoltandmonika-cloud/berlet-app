// Portable SAMPLE widget preferences only; never export account identities, credentials or content.
// The five positions correspond to the identical synthetic accounts in both pilot UIs.
import {createWidgetConfig,WIDGET_TYPES} from './widget-model.mjs';
const prefix='SHOCO1:';
const color=/^#[0-9A-Fa-f]{6}$/;
function sampleAccounts(profile,accounts){
 const ordered=['gmail','outlook','m365','gmail','gmail'].map((provider,i)=>accounts.find(a=>a.profile===profile&&a.provider===provider&&a.id==='demo-'+i));
 if(ordered.some(a=>!a||!color.test(a.color)))throw Error('sample_accounts_required');
 return ordered;
}
export function exportWidgetSample(profile,accounts,input){
 const aa=sampleAccounts(profile,accounts),c=createWidgetConfig(profile,aa,input);
 const mask=aa.reduce((n,a,i)=>n|((c.accountKeys===null||c.accountKeys.includes(a.key))?1<<i:0),0);
 const parts=[WIDGET_TYPES.indexOf(c.type),profile==='m'?1:0,c.opacity,c.font,c.maxRows,c.days,mask,c.showTitles?1:0,c.firstDay==='mon'?1:0,c.unreadOnly?1:0,c.showFrame?1:0,...aa.map(a=>(c.accountColors[a.key]??a.color).toUpperCase())];
 return prefix+parts.join(',');
}
export function importWidgetSample(profile,accounts,id,raw){
 const aa=sampleAccounts(profile,accounts);
 if(typeof raw!=='string'||raw.length>512||!raw.startsWith(prefix))throw Error('invalid_widget_transfer');
 const p=raw.slice(prefix.length).split(',');
 if(p.length!==16||p.slice(0,11).some(v=>! /^(0|[1-9][0-9]{0,2})$/.test(v))||p.slice(11).some(v=>!color.test(v)))throw Error('invalid_widget_transfer');
 const [type,rose,opacity,font,maxRows,days,mask,titles,monday,unread,frame]=p.slice(0,11).map(Number);
 if(type>3||rose>1||opacity>100||font<85||font>130||maxRows<2||maxRows>12||days<1||days>31||mask>31||[titles,monday,unread,frame].some(v=>v>1))throw Error('invalid_widget_transfer');
 if(rose!==(profile==='m'?1:0))throw Error('widget_profile_mismatch');
 return createWidgetConfig(profile,aa,{id,profile,type:WIDGET_TYPES[type],accountKeys:aa.filter((_,i)=>mask&(1<<i)).map(a=>a.key),opacity,font,maxRows,days,showTitles:!!titles,firstDay:monday?'mon':'sun',unreadOnly:!!unread,showFrame:!!frame,accountColors:Object.fromEntries(aa.map((a,i)=>[a.key,p[11+i].toUpperCase()]))});
}
