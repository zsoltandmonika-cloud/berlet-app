(()=>{
 const by=id=>document.getElementById(id);
 const dialog=by('roseSearch'),field=dialog.querySelector('input'),list=dialog.querySelector('div');
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function results(){
  list.replaceChildren();
  for(const item of document.querySelectorAll('#roseHub a:not(.wide),.mc-feature-card,.books-promo,.card')){
   const link=item.matches('a')?item:item.querySelector('a[href]');
   const label=item.querySelector('h3')?.textContent||link?.getAttribute('aria-label')||item.querySelector('strong')?.textContent;
   if(!link||!label||!normalize(label+' '+item.textContent).includes(normalize(field.value.trim()))) continue;
   const a=document.createElement('a');a.textContent=label;a.href=link.href;a.target=link.target;a.rel='noopener';a.onclick=()=>dialog.close();list.append(a);
  }
  if(!list.childElementCount)list.textContent='Nincs találat.';
 }
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();dialog.close()}});
 field.oninput=results;
 by('roseFind').onclick=()=>{field.value='';results();dialog.showModal();field.focus()};
 dialog.querySelector('button').onclick=()=>dialog.close();
 by('roseTickets').onclick=()=>by('upEdit').click();
 function showPrograms(){document.querySelector('.sh9-program-feature').scrollIntoView()}
 by('rosePrograms').onclick=showPrograms;
 by('roseFav').onclick=()=>{
  by('favoritesToggle').click();
  const on=by('favoritesToggle').getAttribute('aria-pressed');
  if(on==='true'&&!document.querySelector('.card:not(.hidden)')){by('favoritesToggle').click();field.value='';list.textContent='Még nincs kedvenc. A program szív ikonjával mentheted el.';dialog.showModal();return}
  by('roseFav').setAttribute('aria-pressed',on);
  by('roseFav').querySelector('svg').style.fill=on==='true'?'currentColor':'none';
  (document.querySelector('.card:not(.hidden)')?.closest('section')||by('mozi')).scrollIntoView()
 };
 by('roseAudio').onclick=()=>{by('soundToggle').click();by('roseAudio').textContent=by('soundToggle').textContent};
 by('roseAudio').textContent=by('soundToggle').textContent;
})();
