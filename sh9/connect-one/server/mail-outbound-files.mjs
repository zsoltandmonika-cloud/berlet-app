// Outbound binary files only, no shared/reference links.
export const MAIL_FILE_MAX=2*1024*1024,MAIL_BODY_MAX=3*1024*1024;
export function validateOutboundFiles(rows=[]){
 if(!Array.isArray(rows)||rows.length>10)throw Error('invalid_mail_attachment');
 let total=0;
 return rows.map(f=>{
  if(!f||Object.keys(f).sort().join(',')!=='contentBytes,name,size'||!Number.isSafeInteger(f.size)||f.size<1||typeof f.name!=='string'||!f.name.trim()||f.name.length>180||/[\x00-\x1f\x7f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(f.name)||/^[. ]|[. ]$/.test(f.name))throw Error('invalid_mail_attachment');
  total+=f.size;if(total>MAIL_FILE_MAX)throw Error('attachment_too_large');
  if(typeof f.contentBytes!=='string'||f.contentBytes.length>Math.ceil(MAIL_FILE_MAX/3)*4||f.contentBytes.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(f.contentBytes))throw Error('invalid_mail_attachment');
  const bytes=Buffer.from(f.contentBytes,'base64');
  if(bytes.length!==f.size||bytes.toString('base64')!==f.contentBytes)throw Error('invalid_mail_attachment');
  return {name:f.name,size:f.size,contentBytes:f.contentBytes};
 });
}
export function graphOutboundFiles(rows){return validateOutboundFiles(rows).map(f=>({'@odata.type':'#microsoft.graph.fileAttachment',name:f.name,contentType:'application/octet-stream',contentBytes:f.contentBytes}));}
export function mimeOutboundFile(f){
 const name=encodeURIComponent(f.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 // RFC 2231 encoding, split into continuations without splitting %XX.
 const pieces=name.match(/(?:%[0-9A-F]{2}|[^%]){1,40}/g);
 const params=pieces.map((p,i)=>' filename*'+i+'*='+ (i===0?"UTF-8''":'')+p).join(';\r\n');
 return ['Content-Type: application/octet-stream','Content-Disposition: attachment;\r\n'+params,'Content-Transfer-Encoding: base64','',f.contentBytes.match(/.{1,76}/g).join('\r\n')].join('\r\n');
}
