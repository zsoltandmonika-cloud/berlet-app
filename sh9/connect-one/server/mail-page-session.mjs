import {randomBytes} from 'node:crypto';
import {validMailPageToken} from '../mail-search-model.mjs';

// Process-local, short-lived, read-only continuation. No browser-supplied
// provider URL, query token or cross-profile cursor is ever trusted.
export function createMailPageSessions({now=Date.now,maxEntries=256,ttlMs=600000}={}){
 const entries=new Map();
 function prune(){for(const [k,v] of entries)if(v.expires<=now())entries.delete(k);}
 return Object.freeze({
  read(token,binding){
   prune();const v=validMailPageToken(token)?entries.get(token):undefined;
   if(!v||v.binding!==binding)throw Error('mail_page_expired');
   return {cursor:v.cursor,mailSince:v.mailSince};
  },
  issue(binding,cursor,mailSince){
   if(cursor===null)return null;
   if(typeof cursor!=='string'||!cursor||cursor.length>20000)throw Error('invalid_snapshot_page');
   prune();while(entries.size>=maxEntries)entries.delete(entries.keys().next().value);
   const token=randomBytes(16).toString('hex');
   entries.set(token,{binding,cursor,mailSince,expires:now()+ttlMs});
   return token;
  }
 });
}
