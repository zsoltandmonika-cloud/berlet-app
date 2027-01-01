import {accountKey,normalizeRecord} from './account-model.mjs';
import {validReadableMailFolder} from './mail-folders.mjs';
import {validGmailLabel} from './gmail-folders.mjs';
import {validGraphMessageId} from './mail-detail.mjs';
import {validGmailMessageId} from './gmail-detail.mjs';

export const MAIL_PAGE_SIZE=50;
export function validMailPageToken(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)}
export function validMailSearchQuery(v){return typeof v==='string'&&v===v.trim()&&v.length>=2&&v.length<=200&&!/[\x00-\x1f\x7f]/.test(v)}
export function projectMailSearchRow(account,row){
 const key=accountKey(account.profile,account.provider,account.id);
 if(row?.accountKey!==key||row.profile!==account.profile||row.kind!=='mail'||row.key!==JSON.stringify([key,'mail',row.id]))throw Error('invalid_live_response');
 const record=normalizeRecord(account,'mail',row);
 if(account.provider==='gmail'){
  if(!validGmailMessageId(row.id)||!validGmailLabel(row.gmailLabel)||row.folder!==undefined)throw Error('invalid_live_response');
  return {...record,gmailLabel:row.gmailLabel};
 }
 if(!validGraphMessageId(row.id)||!validReadableMailFolder(row.folder)||row.gmailLabel!==undefined)throw Error('invalid_live_response');
 return {...record,folder:row.folder};
}
