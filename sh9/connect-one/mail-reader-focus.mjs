// Presentation-only switch. Never recreate, move or reload the mail body.
export function createMailReaderFocus(detail,{en=false,doc=detail.ownerDocument}={}){
 const b=doc.createElement('button');b.type='button';b.className='co-mail-focus-toggle';
 const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),path=doc.createElementNS('http://www.w3.org/2000/svg','path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.append(path);b.append(svg);
 const sync=()=>{
  const expanded=detail.dataset.coReaderExpanded==='true';
  const label=expanded?(en?'Normal view':'Normál nézet'):(en?'Full screen reader':'Teljes képernyős olvasás');
  b.setAttribute('aria-pressed',String(expanded));b.setAttribute('aria-label',label);b.title=label;
  path.setAttribute('d',expanded?'M4 9h5V4 M20 9h-5V4 M4 15h5v5 M20 15h-5v5':'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5');
 };
 b.addEventListener('click',()=>{if(!detail.isConnected)return;if(detail.dataset.coReaderExpanded==='true')delete detail.dataset.coReaderExpanded;else detail.dataset.coReaderExpanded='true';sync()});
 sync();return b;
}
