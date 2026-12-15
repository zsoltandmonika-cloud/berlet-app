import {createClient} from "npm:@supabase/supabase-js@2.57.2";
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
function huf(input:unknown) {
 const s=String(input??'').replace(/[\u00a0\u202f]/g,' ').trim();
 const m=s.match(/^(?:HUF\s*)?(\d{1,3}(?:[ .]\d{3})+|\d+)(?:,00)?\s*(?:Ft|HUF)?$/i);
 if(!m||!/(?:Ft|HUF)/i.test(s))return null;
 const n=Number(m[1].replace(/[ .]/g,''));
 return Number.isSafeInteger(n)&&n<=1000000000?n:null;
}
function shipping(v:unknown){
 const s=String(v??'').trim();
 if(/^(?:ingyenes (?:házhoz )?szállítás|díjmentes szállítás|free (?:shipping|delivery))$/i.test(s))return 0;
 return huf(s.replace(/^\+?\s*(?:(?:szállítás(?:i díj)?|delivery)\s*:?\s*)?/i,'').replace(/\s+(?:szállítás|delivery|shipping)$/i,''));
}
function link(v:unknown){
 try{const u=new URL(String(v));if(u.protocol==='https:'&&!u.username&&!u.password&&!u.searchParams.has('api_key'))return u.href}catch{}
 return '';
}
function offers(rows:any[]){
 const seen=new Set<string>(),out=[];
 for(const r of rows.slice(0,100)){
  if(!r||!r.title||!r.source)continue;
  const price=huf(r.price),url=link(r.product_link)||link(r.link);
  if(!price||!url||/\b(?:monthly|used|refurbished|használt|felújított)\b/i.test(r.title))continue;
  const delivery=r.multiple_sources?null:shipping(r.delivery);
  const title=String(r.title).slice(0,180),shop=String(r.source).slice(0,80);
  const key=JSON.stringify([title,shop,price,delivery]);if(seen.has(key))continue;seen.add(key);
  out.push({title,shop,price,delivery,total:delivery===null?null:price+delivery,url,image:link(r.thumbnail),icon:link(r.source_icon),multiple:!!r.multiple_sources});
 }
 return out.sort((a,b)=>Number(a.total===null)-Number(b.total===null)||(a.total??a.price)-(b.total??b.price)||a.price-b.price);
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204});
 const key=Deno.env.get('SERPAPI_KEY')?.trim();
 if(req.method==='GET')return reply({configured:!!key});
 if(req.method!=='POST')return reply({},405);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return reply({},401);
 try{
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user}}=await db.auth.getUser(auth.slice(7));
 if(!user)return reply({},401);
 const {data}=await db.from('hh_profile_access').select('profile_key').eq('user_id',user.id).in('profile_key',['monika','zsolt']).limit(1);
 if(!data?.length)return reply({},403);
 if(!key)return reply({status:'unconfigured'});
 const q=(await req.json().catch(()=>null))?.q;
 if(typeof q!=='string'||q.trim().length<3||q.length>72)return reply({},400);
 const url=new URL('https://serpapi.com/search.json');
 url.search=new URLSearchParams({engine:'google_shopping',gl:'hu',hl:'hu',location:'Budapest, Hungary',q:q.trim(),api_key:key}).toString();
 const r=await fetch(url,{signal:AbortSignal.timeout(14000),redirect:'error'});
 if(!r.ok)return reply({status:r.status===429?'quota':'unavailable'});
 const payload=await r.json();
 if(payload.error)return reply({status:'unavailable'});
 return reply({status:'ok',rows:offers(payload.shopping_results||[])});
 }catch{return reply({status:'unavailable'})}
});
