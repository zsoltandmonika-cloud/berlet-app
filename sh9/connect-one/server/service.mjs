// Composition root. Server runtime supplies a dedicated PostgreSQL pool,
// configured secrets, verified SHO owner/profile authorization and OIDC verifier.
// No HTTP endpoint or public token-returning API is created here.
import {createOAuthCore} from './oauth-core.mjs';
import {createTokenEnvelope} from './token-envelope.mjs';
import {createProviderTokenClient} from './provider-token-client.mjs';
import {createConnectionBroker} from './connection-broker.mjs';
import {createPostgresRepository} from './postgres-repository.mjs';
import {createAccountTransport} from '../account-transport.mjs';
import {createReadAdapter} from '../provider-read.mjs';
import {collectSnapshot} from '../snapshot-sync.mjs';
import {accountKey} from '../account-model.mjs';
export function createConnectOneService({pool,registrations,keys,activeKeyId,authorizeProfile,verifyIdentity,fetcher=globalThis.fetch,now=Date.now}){
 const envelope=createTokenEnvelope({keys,activeKeyId});
 const stores=createPostgresRepository({pool,envelope});
 const tokenClient=createProviderTokenClient({registrations,fetcher,now});
 const oauth=createOAuthCore({registrations,transactions:stores.transactions,authorizeProfile,verifyIdentity,exchange:tokenClient.exchange,vault:stores.vault,now});
 const broker=createConnectionBroker({authorizeProfile,repository:stores.repository,envelope,tokenClient,now});
 return Object.freeze({
  begin:oauth.begin,
  complete:oauth.complete,
  async snapshot({session,profile,provider,connectionId,kind,window,maxPages,signal}){
   const account={profile,provider,id:connectionId,key:accountKey(profile,provider,connectionId)};
   const getJson=createAccountTransport({account,authorize:()=>broker.grant({session,profile,provider,connectionId}),fetcher,now});
   const adapter=createReadAdapter({provider,getJson});
   const result=await collectSnapshot({account,adapter,kind,window,maxPages,signal});
   if(!await authorizeProfile(session,profile))throw Error('unauthorized_profile');
   return result;
  },
  purgeExpiredTransactions:stores.transactions.purgeExpired
 });
}
