'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const source=read('sh9/family-hub/family-tasks-v880.js');
const html=read('sh9/family-hub/index.html');
const css=read('sh9/family-hub/family-status-note-v882.css');
test('existing microphone remains beside optional note and uses shared voice and gauge',()=>{
 assert.match(html,/id="fhStatusNoteVoice"[^>]*aria-pressed="false"/);
 assert.match(html,/id="fhStatusNoteVoiceStatus"[^>]*aria-live="polite"/);
 assert.match(html,/id="fhStatusNoteText"[^>]*maxlength="500"/);
 assert.match(html,/family-tasks-v880\.js\?v=1069-hero-layer/);
 assert.match(html,/family-status-note-v882\.css\?v=883-dictation/);
 assert.match(css,/\.fh-status-note-microphone\.listening/);
 assert.match(css,/width:48px;height:48px/);
 assert.match(html,/sho-global-cost-gauge-v1\.js/);
 assert.match(html,/sho-field-voice-v1\.js/);
 new vm.Script(source);
});
test('both task fields retain explicit save and authenticated scope',()=>{
 const statusBinding=source.split('\n').find(x=>x.includes('statusVoiceControl=w.SHOFieldVoice'));
 const titleBinding=source.split('\n').find(x=>x.includes('titleVoiceControl=w.SHOFieldVoice'));
 assert.ok(statusBinding&&titleBinding);
 assert.match(statusBinding,/input:\$\('fhStatusNoteText'\)/);
 assert.match(statusBinding,/max:500/);
 assert.match(statusBinding,/statusNoteContext&&!statusNoteSaving/);
 assert.match(titleBinding,/input:\$\('fhTitle'\)/);
 for(const line of [statusBinding,titleBinding]){
  assert.match(line,/allowed:\(\)=>!!user&&authorized\.includes\(self\(\)\)/);
  assert.doesNotMatch(line,/\.update\(|\.insert\(|save\(|requestSubmit/);
 }
 assert.doesNotMatch(source,/webkitSpeechRecognition/);
 assert.match(source,/function closeStatusNote\(\)\{[\s\S]*?stopStatusNoteDictation\(\)/);
 assert.match(source,/async function saveStatusNote\(e\)\{[\s\S]*?stopStatusNoteDictation\(\)/);
 assert.match(source,/function hideSheet\(\)\{\s*titleVoiceControl\?\.cancel\(\)/);
});
