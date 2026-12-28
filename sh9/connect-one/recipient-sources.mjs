// Optional contacts enrich recent-recipient data without making extra
// consent mandatory for the existing Mail/Calendar history.
export async function combineRecipientSources(history,contacts){
 const [h,c]=await Promise.allSettled([history,contacts]);
 if(h.status==='rejected'&&c.status==='rejected')throw h.reason;
 return {...(h.status==='fulfilled'?h.value:{complete:false,rows:[],groups:[]}),contacts:c.status==='fulfilled'?c.value.rows:[],contactsState:c.status==='fulfilled'?(c.value.complete?'ready':'partial'):c.reason?.message==='contacts_consent_required'?'consent':'unavailable'};
}
