import {translate,applyLanguage} from './i18n.mjs';
import {engineEligibility} from './engine-policy.mjs';
const $=id=>document.getElementById(id);
const form=$('mission'),list=$('milestones');
let lang='hu',draftKind=null;
function updateKind(){ $('draft-kind').textContent=draftKind?t(draftKind):''; }
function setView(view){
 if(view==='improve'||view==='create'){if(draftKind!==view){draftKind=view;invalidate();}view='draft';if(draftKind==='improve'&&!$('project').value.trim())$('project').value='SHO';updateKind();}
 for(const name of ['home','active','draft','projects','history','lapview','testsview','logview','lenaview','settingsview'])$(name+'-view').hidden=name!==view;
 $('create-menu').hidden=true;$('open-create').setAttribute('aria-expanded','false');
 for(const button of document.querySelectorAll('.global-nav button'))button.classList.toggle('selected',button.dataset.view===view||(button.dataset.view==='home'&&['active','lapview','testsview','logview','draft'].includes(view)));
 $('return-draft').hidden=!draftKind;
 const heading=$(view+'-title');heading.focus({preventScroll:true});window.scrollTo(0,0);
}

try{if(localStorage.getItem('sho-mission-control-language')==='en')lang='en';}catch{}
const t=key=>translate(lang,key);
const labels=['planning','implementation','validation'];
function status(key){$('result').dataset.state=key;$('result').textContent=t(key);}
function changeLanguage(next){lang=next==='en'?'en':'hu';document.documentElement.lang=lang;$('language').value=lang;try{localStorage.setItem('sho-mission-control-language',lang);}catch{}applyLanguage(document,lang);updateKind();status($('result').dataset.state||'noDraft');showEngine();for(const field of form.querySelectorAll('input[required],textarea[required]'))if(field.validity.customError)field.setCustomValidity(field.value.trim()?'':t('required'));}

const maxMilestones=24;
let nextId=0;
function invalidate(){ $('preview').hidden=true;$('preview').textContent='';status('reviewNeeded'); }
function addMilestone(title=''){
 if(list.children.length>=maxMilestones)return;
 const id=++nextId,row=document.createElement('div');row.className='milestone';
 const nameLabel=document.createElement('label'),name=document.createElement('input');name.id='ms-name-'+id;name.required=true;name.maxLength=160;name.value=title;const nameText=document.createElement('span');nameText.dataset.i18n='milestoneName';nameText.textContent=t('milestoneName');nameLabel.append(nameText,name);
 const outcomeLabel=document.createElement('label'),outcome=document.createElement('textarea');outcome.id='ms-outcome-'+id;outcome.required=true;outcome.maxLength=8000;outcome.dataset.i18nPlaceholder='milestoneOutcomePh';outcome.placeholder=t('milestoneOutcomePh');const outcomeText=document.createElement('span');outcomeText.dataset.i18n='objective';outcomeText.textContent=t('objective');outcomeLabel.append(outcomeText,outcome);
 const remove=document.createElement('button');remove.type='button';remove.dataset.i18n='remove';remove.textContent=t('remove');remove.addEventListener('click',()=>{if(list.children.length>1){row.remove();refresh();invalidate();}});
 row.append(nameLabel,outcomeLabel,remove);list.append(row);refresh();
}
function refresh(){for(const row of list.children)row.querySelector('button').disabled=list.children.length<=1;$('add').disabled=list.children.length>=maxMilestones;}
function showEngine(){const mode=form.elements.engine.value;const result=engineEligibility(mode,{});$('engine-status').textContent=mode.toUpperCase()+': '+(result.allowed?t('verified'):t('engineBlocked'));}
function values(){const value=id=>$(id).value.trim();return {missionType:draftKind,project:value('project'),name:value('name'),expectedOutcome:value('objective'),inScope:value('scope'),outOfScope:value('excluded'),acceptanceCriteria:value('criteria'),specialInstructions:value('instructions'),engine:form.elements.engine.value,thinkingEffort:value('effort'),executionProfile:value('profile'),milestones:Array.from(list.children,row=>({name:row.querySelector('input').value.trim(),expectedOutcome:row.querySelector('textarea').value.trim()})),scopeControl:'strict',extraBudgetHuf:0};}
for(const label of labels)addMilestone(t(label));
$('language').addEventListener('change',()=>changeLanguage($('language').value));
function setTheme(value){const theme=value==='rose'?'rose':'silver';document.body.dataset.theme=theme;$('theme').value=theme;try{localStorage.setItem('sho-mission-control-theme',theme)}catch{}}
try{setTheme(localStorage.getItem('sho-mission-control-theme'))}catch{setTheme('silver')}
$('theme').addEventListener('change',()=>setTheme($('theme').value));
$('add').addEventListener('click',()=>{addMilestone();invalidate();});
form.addEventListener('input',invalidate);
form.addEventListener('change',showEngine);
form.addEventListener('submit',event=>{event.preventDefault();const fields=Array.from(form.querySelectorAll('input[required],textarea[required]'));for(const field of fields){field.setCustomValidity(field.value.trim()?'':t('required'));}const invalid=fields.filter(field=>!field.validity.valid);for(const field of invalid){for(let node=field.parentElement;node&&node!==form;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;}if(!form.reportValidity())return;const draft=values();$('preview').textContent=JSON.stringify(draft,null,2);$('preview').hidden=false;status('reviewed'); $('result').scrollIntoView({block:'nearest'});});
form.addEventListener('input',event=>{if(typeof event.target.setCustomValidity==='function')event.target.setCustomValidity('');});
for(const button of document.querySelectorAll('[data-view]'))button.addEventListener('click',()=>setView(button.dataset.view));
$('open-create').addEventListener('click',()=>{const menu=$('create-menu');menu.hidden=!menu.hidden;$('open-create').setAttribute('aria-expanded',String(!menu.hidden));});
$('close-create').addEventListener('click',()=>{$('create-menu').hidden=true;$('open-create').setAttribute('aria-expanded','false');$('open-create').focus();});
$('return-draft').addEventListener('click',()=>setView('draft'));
$('review').disabled=false;changeLanguage(lang);
