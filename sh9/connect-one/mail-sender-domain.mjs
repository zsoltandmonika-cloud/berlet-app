// Optional browser mail-list metadata, never a trust or authentication signal.
// Do not forward the mailbox local-part or extract from an arbitrary display name.
export function validSenderDomain(value){
 if(typeof value!=='string'||value.length>253||!value.includes('.'))return null;
 const s=value.toLowerCase(),labels=s.split('.');
 if(!labels.every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))||!/[a-z]/.test(labels.at(-1)))return null;
 return s;
}
export function senderDomainFields(address){
 if(typeof address!=='string'||address.length>254||/[\x00-\x20\x7f]/.test(address))return {};
 const m=/^([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64})@([^@]+)$/.exec(address);
 if(!m||m[1].startsWith('.')||m[1].endsWith('.')||m[1].includes('..'))return {};
 const domain=validSenderDomain(m[2]);
 return domain?{senderDomain:domain,...(address.toLowerCase()==='adopraxis@menedzserpraxis.hu'?{senderBrandHint:'adopraxis'}:{})}:{};
}

// Narrow decorative hint only; never export the underlying mailbox or infer from display names.
export function validSenderBrandHint(value,domain){return value==='adopraxis'&&validSenderDomain(domain)==='menedzserpraxis.hu'?'adopraxis':null;}
