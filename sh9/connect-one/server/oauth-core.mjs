import {G_CONTACT_SCOPE} from './recipient-contacts.mjs';
import {G_CALENDAR_WRITE_SCOPE} from './calendar-reminder-write.mjs';
import {GMAIL_SEND_SCOPE,GMAIL_MODIFY_SCOPE} from './gmail-write.mjs';
// Server-only OAuth transaction core. Do not import into the PWA.
// Requires trusted server configuration, authenticated owner/profile authorization,
// atomic expiring transaction store, verified provider identity, and encrypted vault.
import {randomBytes,createHash} from 'node:crypto';
import {MAIL_WRITE_SCOPES} from './mail-write.mjs';
const GOOGLE='https://www.googleapis.com/auth/';
const configs=Object.freeze({
 gmail:{authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scopes:['openid','email',GOOGLE+'gmail.readonly',GOOGLE+'calendar.readonly'],required:[GOOGLE+'gmail.readonly',GOOGLE+'calendar.readonly']},
 outlook:{authorize:'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',scopes:['openid','profile','offline_access','User.Read','Mail.Read','Calendars.Read'],required:['User.Read','Mail.Read','Calendars.Read']},
 m365:{authorize:'https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/organizations/oauth2/v2.0/token',scopes:['openid','profile','offline_access','User.Read','Mail.Read','Calendars.Read'],required:['User.Read','Mail.Read','Calendars.Read']}
});
const opaque=()=>randomBytes(32).toString('base64url');
const digest=v=>createHash('sha256').update(v).digest('base64url');
const validOpaque=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
function configFor(provider,registrations){
 const base=Object.hasOwn(configs,provider)?configs[provider]:null,reg=registrations[provider];
 const mailWrite=reg?.mailWrite===true,mailDelete=reg?.mailDelete===true;
 let config=base;
 if(base&&(mailWrite||mailDelete)){
  if(provider==='gmail'){
   const extra=[...(mailWrite?[GMAIL_SEND_SCOPE]:[]),...(mailDelete||mailWrite&&reg.markRead===true?[GMAIL_MODIFY_SCOPE]:[])];
   config={...base,scopes:[...base.scopes,...extra],required:[...base.required,...extra]};
  }else{
   const extra=mailWrite?MAIL_WRITE_SCOPES:mailDelete?['Mail.ReadWrite']:[];
   config={...base,scopes:[...base.scopes,...extra],required:[...base.required,...extra]};
  }
 }
 if(config&&reg?.calendarWrite===true)config={...config,scopes:[...config.scopes,provider==='gmail'?G_CALENDAR_WRITE_SCOPE:'Calendars.ReadWrite']};
 // Optional delegated consent; not a required login scope.
 if(config&&reg?.contactsRead===true)config={...config,scopes:[...config.scopes,provider==='gmail'?G_CONTACT_SCOPE:'Contacts.Read']};
 if(!config||!reg||typeof reg.clientId!=='string'||!reg.clientId||typeof reg.redirectUri!=='string')throw Error('oauth_not_configured');
 const url=new URL(reg.redirectUri);
 if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw Error('invalid_redirect_uri');
 return {config,reg};
}
function scopeSet(raw,provider){
 if(typeof raw!=='string')throw Error('missing_granted_scopes');
 return new Set(raw.split(/\s+/).filter(Boolean).map(s=>provider==='gmail'?s:s.replace(/^https:\/\/graph\.microsoft\.com\//i,'').toLowerCase()));
}
export function createOAuthCore({registrations,transactions,authorizeProfile,exchange,verifyIdentity,vault,now=Date.now}){
 if(!registrations||typeof transactions?.put!=='function'||typeof transactions?.take!=='function'||typeof authorizeProfile!=='function'||typeof exchange!=='function'||typeof verifyIdentity!=='function'||typeof vault?.save!=='function')throw Error('invalid_oauth_dependencies');
 async function requireOwner(session,profile){
  if(!['z','m'].includes(profile))throw Error('invalid_profile');
  const owner=await authorizeProfile(session,profile);
  if(typeof owner?.id!=='string'||!owner.id||typeof owner.sessionId!=='string'||!owner.sessionId)throw Error('unauthorized_profile');
  return owner;
 }
 return Object.freeze({
  async begin({session,profile,provider}){
   const owner=await requireOwner(session,profile),{config,reg}=configFor(provider,registrations);
   const state=opaque(),verifier=opaque(),nonce=opaque();
   await transactions.put(digest(state),{ownerId:owner.id,sessionId:owner.sessionId,profile,provider,verifier,nonce,redirectUri:reg.redirectUri,clientId:reg.clientId,expiresAt:now()+600000});
   const u=new URL(config.authorize);
   for(const [k,v] of Object.entries({client_id:reg.clientId,redirect_uri:reg.redirectUri,response_type:'code',scope:config.scopes.join(' '),state,nonce,code_challenge:digest(verifier),code_challenge_method:'S256',prompt:provider==='gmail'?'consent select_account':'select_account',...(provider==='gmail'?{access_type:'offline'}:{})}))u.searchParams.set(k,v);
   return {authorizationUrl:u.href};
  },
  async complete({session,profile,provider,state,code}){
   const owner=await requireOwner(session,profile);
   if(!validOpaque(state)||typeof code!=='string'||!code||code.length>8192)throw Error('invalid_callback');
   // take must atomically match owner/session/profile/provider and expiry, then consume once.
   const tx=await transactions.take(digest(state),{ownerId:owner.id,sessionId:owner.sessionId,profile,provider,now:now()});
   if(!tx||tx.ownerId!==owner.id||tx.sessionId!==owner.sessionId||tx.profile!==profile||tx.provider!==provider||!Number.isFinite(tx.expiresAt)||tx.expiresAt<=now())throw Error('invalid_or_expired_state');
   const {config,reg}=configFor(provider,registrations);
   if(tx.redirectUri!==reg.redirectUri||tx.clientId!==reg.clientId)throw Error('registration_changed');
   const grant=await exchange({provider,endpoint:config.token,clientId:reg.clientId,redirectUri:reg.redirectUri,code,verifier:tx.verifier});
   if(typeof grant?.accessToken!=='string'||!grant.accessToken||typeof grant.refreshToken!=='string'||!grant.refreshToken||typeof grant.idToken!=='string'||!grant.idToken||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('incomplete_token_grant');
   const granted=scopeSet(grant.scope,provider);
   if(config.required.some(s=>!granted.has(provider==='gmail'?s:s.toLowerCase())&&!(provider==='gmail'&&granted.has(GMAIL_MODIFY_SCOPE)&&[GOOGLE+'gmail.readonly',GMAIL_SEND_SCOPE].includes(s))&&!(provider==='gmail'&&s===GOOGLE+'calendar.readonly'&&granted.has(G_CALENDAR_WRITE_SCOPE))&&!(provider!=='gmail'&&s.toLowerCase()==='calendars.read'&&granted.has('calendars.readwrite'))))throw Error('insufficient_granted_scopes');
   // Verifier must cryptographically validate ID-token issuer, audience, signature,
   // nonce, expiry and tenant type against provider metadata, and return stable subject.
   const identity=await verifyIdentity({provider,idToken:grant.idToken,accessToken:grant.accessToken,nonce:tx.nonce,clientId:reg.clientId});
   if(typeof identity?.issuer!=='string'||!identity.issuer||typeof identity.subject!=='string'||!identity.subject)throw Error('unverified_provider_identity');
   const saved=await vault.save({ownerId:owner.id,profile,provider,issuer:identity.issuer,subject:identity.subject,accessToken:grant.accessToken,refreshToken:grant.refreshToken,expiresAt:grant.expiresAt,scopes:[...granted]});
   if(typeof saved?.connectionId!=='string'||!saved.connectionId)throw Error('connection_storage_failed');
   return {connectionId:saved.connectionId,provider,profile};
  }
 });
}
