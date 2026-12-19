import {createRegistry} from './project-registry.mjs';
import {effectiveAccess} from './access-policy.mjs';
import {translate} from './i18n.mjs';
const $=id=>document.getElementById(id);
const registry=createRegistry();
const select=$('registry-project'),requests=$('registry-requests');
const t=k=>translate(document.documentElement.lang,k);
let msg='';
function render(){
 const old=select.value,projects=registry.list();
 select.replaceChildren();
 if(!projects.length){const option=document.createElement('option');option.value='';option.textContent=t('registryNone');select.append(option)}
 for(const p of projects){const option=document.createElement('option');option.value=p.id;option.textContent=p.name;select.append(option)}
 if(projects.some(p=>p.id===old))select.value=old;
 select.disabled=!projects.length;$('registry-save').disabled=!projects.length;
 requests.replaceChildren();const project=projects.find(p=>p.id===select.value);
 if(!project?.requests.length){const empty=document.createElement('p');empty.className='empty-note';empty.textContent=t('registryEmpty');requests.append(empty)}
 for(const r of project?.requests??[]){
  const row=document.createElement('div');row.className='card fields';row.style.overflowWrap='anywhere';
  const title=document.createElement('strong');title.textContent=r.provider+' · '+r.resourceId;
  const requested=document.createElement('small');requested.textContent=t('registryRequested')+': '+[r.read?t('registryReadLabel'):'',r.write?t('registryWriteLabel'):''].filter(Boolean).join(' / ');
  const actual=effectiveAccess(r,null,Date.now());const effective=document.createElement('small');effective.className='status';effective.textContent=t('registryEffective')+': '+(!actual.read&&!actual.write?t('registryDenied'):'—');
  const remove=document.createElement('button');remove.type='button';remove.textContent=t('registryRemove');remove.addEventListener('click',()=>{registry.remove(project.id,r.provider,r.resourceId);msg='registryAdded';render()});
  row.append(title,requested,effective,remove);requests.append(row);
 }
 $('registry-message').textContent=msg?t(msg):'';
}
$('registry-add').addEventListener('click',()=>{try{const p=registry.add($('registry-name').value);$('registry-name').value='';msg='registryAdded';render();select.value=p.id;render()}catch{msg='registryInvalid';render()}});
$('registry-save').addEventListener('click',()=>{try{registry.request(select.value,$('registry-provider').value,$('registry-resource').value.trim(),$('registry-read').checked,$('registry-write').checked);msg='registryAdded';$('registry-resource').value='';render()}catch{msg='registryInvalid';render()}});
select.addEventListener('change',()=>{msg='';render()});
$('language').addEventListener('change',render);
render();
