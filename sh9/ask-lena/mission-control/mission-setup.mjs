import {engineEligibility} from './engine-policy.mjs';
const $=id=>document.getElementById(id);
const form=$('mission'),list=$('milestones');
const labels=['Tervezés','Megvalósítás','Teszt és validáció'];
const maxMilestones=24;
let nextId=0;
function invalidate(){ $('preview').hidden=true;$('preview').textContent='';$('result').textContent='A tervezet ellenőrzése szükséges.'; }
function addMilestone(title=''){
 if(list.children.length>=maxMilestones)return;
 const id=++nextId,row=document.createElement('div');row.className='milestone';
 const nameLabel=document.createElement('label'),name=document.createElement('input');name.id='ms-name-'+id;name.required=true;name.maxLength=160;name.value=title;nameLabel.textContent='Mérföldkő neve';nameLabel.append(name);
 const outcomeLabel=document.createElement('label'),outcome=document.createElement('textarea');outcome.id='ms-outcome-'+id;outcome.required=true;outcome.maxLength=8000;outcome.placeholder='Várt eredmény és kilépési feltétel';outcomeLabel.textContent='Várt eredmény';outcomeLabel.append(outcome);
 const remove=document.createElement('button');remove.type='button';remove.textContent='Eltávolítás';remove.addEventListener('click',()=>{if(list.children.length>1){row.remove();refresh();invalidate();}});
 row.append(nameLabel,outcomeLabel,remove);list.append(row);refresh();
}
function refresh(){for(const row of list.children)row.querySelector('button').disabled=list.children.length<=1;$('add').disabled=list.children.length>=maxMilestones;}
function showEngine(){const mode=form.elements.engine.value;const result=engineEligibility(mode,{});$('engine-status').textContent=mode.toUpperCase()+': '+(result.allowed?'Igazolt':'Nem igazolt; futtatás tiltott. Hitelesítés, jogosultság, költség és élő teszt hiányzik.');}
function values(){const value=id=>$(id).value.trim();return {project:value('project'),name:value('name'),expectedOutcome:value('objective'),inScope:value('scope'),outOfScope:value('excluded'),acceptanceCriteria:value('criteria'),specialInstructions:value('instructions'),engine:form.elements.engine.value,thinkingEffort:value('effort'),executionProfile:value('profile'),milestones:Array.from(list.children,row=>({name:row.querySelector('input').value.trim(),expectedOutcome:row.querySelector('textarea').value.trim()})),scopeControl:'strict',extraBudgetHuf:0};}
for(const label of labels)addMilestone(label);
$('theme').addEventListener('change',()=>document.body.dataset.theme=$('theme').value);
$('add').addEventListener('click',()=>{addMilestone();invalidate();});
form.addEventListener('input',invalidate);
form.addEventListener('change',showEngine);
form.addEventListener('submit',event=>{event.preventDefault();const fields=Array.from(form.querySelectorAll('input[required],textarea[required]'));for(const field of fields){field.setCustomValidity(field.value.trim()?'':'Kérlek töltsd ki ezt a mezőt.');}if(!form.reportValidity())return;const draft=values();$('preview').textContent=JSON.stringify(draft,null,2);$('preview').hidden=false;$('result').textContent='Tervezet ellenőrizve. Nincs mentés, scope-zárolás vagy szerveroldali indítás.'; $('result').scrollIntoView({block:'nearest'});});
form.addEventListener('input',event=>{if(typeof event.target.setCustomValidity==='function')event.target.setCustomValidity('');});
$('review').disabled=false;showEngine();
