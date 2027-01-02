import {createAiPresenceWave} from './mail-ai-presence-wave.mjs?v=20270102-glass3';
import {createReplyCompletion} from './mail-reply-completion.mjs?v=20270102-rebel1';
import {REVIEWED_STANDARD,REVIEWED_CONSENT,reviewedStandardPayload} from './reviewed-standard-privacy.mjs';
import {createReplyGateway} from './mail-reply-gateway.mjs?v=20270101-send-response-recovery-1501';
import {confirmationLabel} from './mail-reply-facts.mjs?v=1446-rc2';
import {LIMIT, openedText, reviewPreview} from './mail-assisted-reply-v1.mjs?v=1446-rc2';
import {attachNativeDictation} from './mail-native-dictation-v1.mjs?v=20261230-2';
export {pilotEnabled} from './mail-reply-gateway.mjs?v=20270101-send-response-recovery-1501';
export const spark = 'M10 3Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3ZM19 1v7m-3.5-3.5h7';

export function attachReplyDialog({root, canEdit, insert, config, currentBinding, message, signal, en, smartAnswer=null,canAutoInsert=()=>false,onVisibilityChange=()=>{}}) {
  if(root.querySelector('dialog.co-reply-dialog'))throw Error('assistant_already_attached');
  const doc = root.ownerDocument, win = doc.defaultView;
  const reviewedStandard=typeof smartAnswer==='function'&&config.mailAssistedReplyPrivacyMode===REVIEWED_STANDARD;
  const gateway = createReplyGateway({config,currentBinding,...(typeof smartAnswer==='function'?{billingMode:'existing_pool',serverDraft:smartAnswer,privacyMode:reviewedStandard?REVIEWED_STANDARD:'zero_data_retention'}:{})});
  const tr = (hu,english) => en ? english : hu;
  function element(tag, value = '', cls = '') {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    node.textContent = value;
    return node;
  }
  function button(action,label) {
    const node = element('button',label);
    node.type = 'button';
    node.dataset.replyAction = action;
    return node;
  }
  function icon(d) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg','svg');
    const path = doc.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',d);
    svg.append(path);
    return svg;
  }

  const launch = button('open',tr('Válasz Lénával','Reply with Léna'));
  launch.className = 'co-reply-launch';
  launch.prepend(icon(spark));
  launch.setAttribute('aria-haspopup','dialog');
  const dialog = element('dialog','','co-reply-dialog co-ai-dialog');
  dialog.dataset.aiMode='reply';
  if (typeof dialog.showModal !== 'function') throw Error('unavailable');
  dialog.setAttribute('aria-labelledby','co-reply-heading');
  const header = element('header'), brand = element('div');
  const heading = element('h2','Smart Reply by Léna');
  heading.id = 'co-reply-heading';
  brand.append(heading,element('small',tr('Csak javaslat. A levelet te küldöd el.','Draft only. You decide when to send.')));
  brand.className='co-ai-brand';
  const uiVersion=element('span','UI 2.0','co-ai-version');
  uiVersion.title=tr('A kezelőfelület verziója','Interface version');
  const aiMark=icon(spark);aiMark.classList.add('co-ai-mark');
  const titleRow=element('div','','co-ai-title-row');
  heading.before(titleRow);titleRow.append(heading,createAiPresenceWave(doc));
  header.append(aiMark,brand,uiVersion);
  const panel = element('div','','co-reply-panel');
  const status = element('p','','co-reply-status');
  status.setAttribute('role','status');

  function textarea(name,caption,max,rows) {
    const label = element('label',caption), field = element('textarea');
    field.name = name;
    field.maxLength = max;
    field.rows = rows;
    field.autocomplete = 'off';
    label.append(field);
    return {label,field};
  }
  const {label:prompt,field:instruction} = textarea('instruction',tr('Mit válaszoljunk?','What would you like to say?'),LIMIT.instruction,3);
  instruction.placeholder = tr('Mit válaszoljunk?','What would you like to say?');
  const source = element('details','','co-reply-source');
  const excerpt = element('p');
  source.append(element('summary',tr('Felhasznált levélszöveg','Review message context')),excerpt);
  const {label:excerptLabel,field:excerptField}=textarea('reviewedExcerpt',tr('Ellenőrizhető levélrészlet (max. 2000 karakter)','Review excerpt (max. 2000 characters)'),2000,4);
  const privacyInfo=element('details','','co-reply-source');
  privacyInfo.append(element('summary',tr('Adatkezelési információ','Privacy information')),element('p',tr('A Készítés vagy Finomítás gombbal jóváhagyod az ellenőrizhető szöveg és utasítás OpenAI API-feldolgozását. Érzékeny vagy azonosító adatot ne adj meg. A biztonsági célú adatmegőrzés általában legfeljebb 30 nap lehet.','Generate or Refine authorizes OpenAI API processing of the reviewable text and instruction. Do not enter sensitive or identifying data. Abuse-monitoring retention may generally be up to 30 days.')));
  const processingNotice=element('small',tr('Készítés: a levélrészlet AI-feldolgozásának jóváhagyása.','Generate authorizes AI processing of the excerpt.'));
  if(reviewedStandard){excerpt.hidden=true;source.append(excerptLabel);}
  const settings = element('div','','co-reply-settings');
  function option(name,label,choices) {
    const wrap = element('label',label), select = element('select');
    select.name = name;
    for (const [value,hu,english] of choices) {
      const row = element('option',tr(hu,english));
      row.value = value;
      select.append(row);
    }
    wrap.append(select);
    settings.append(wrap);
    return select;
  }
  const language = option('language',tr('Nyelv','Language'),[['auto','Automatikus','Auto'],['hu','Magyar','Hungarian'],['en','Angol','English']]);
  const tone = option('tone',tr('Hangnem','Tone'),[['neutral','Automatikus · Rebel','Auto · Rebel'],['warm','Kedves','Warm'],['formal','Hivatalos','Formal']]);
  // Keep the existing wire value for compatibility; the model chooses the actual length.
  const adaptiveLength='standard';
  const {label:review,field:preview} = textarea('preview',tr('Szerkeszthető válasz','Editable preview'),LIMIT.draft,5);
  const warnings = element('aside','','co-reply-warnings');
  const hint = element('small',tr('A finomítás a fenti utasítást és ezt a változatot használja. A beillesztés a meglévő szöveg elé kerül.',
    'Refine uses your instruction and this preview. Insert adds it before your existing text.'));
  const result = element('section','','co-reply-result');
  const approval = element('label','','co-reply-confirmation');
  const confirm = element('input'), summary = element('span');
  confirm.type = 'checkbox';
  confirm.name = 'confirmCommitment';
  confirm.autocomplete = 'off';
  approval.append(confirm,summary);
  result.append(review,warnings,approval,hint);
  const footer = element('footer');
  const cancel = button('cancel',tr('Mégse','Cancel')), generate = button('generate',''), apply = button('insert',tr('Beillesztés','Insert'));
  const generateLabel=element('span');generate.append(icon(spark),generateLabel);
  footer.append(cancel,generate,apply);
  panel.append(source,prompt,...(reviewedStandard?[privacyInfo,processingNotice]:[]),settings,result,status);
  dialog.append(header,panel,footer);
  root.querySelector('form').before(launch);
  root.append(dialog);

  let mismatch = false, context = '', fullContext='', turn = null, pending = false, listening = false, voice = null;
  const active = () => dialog.open && turn && !turn.signal.aborted && canEdit() && gateway.current();
  // Local review only. Bind the gesture to this exact set of inputs and
  // preview, never to a provider field, stored preference or send checkbox.
  const settingsKey = () => JSON.stringify([instruction.value,language.value,tone.value,adaptiveLength,...(reviewedStandard?[context]:[])]);
  let generatedFor = null, reviewed = null, approved = null, revocation = null;
  function resetReview() {
    reviewed = approved = null;
    confirm.checked = false;
    approval.hidden = true;
    summary.textContent = '';
  }
  function reviewEdits() {
    resetReview();
    if (result.hidden || mismatch || pending) return;
    if (settingsKey() !== generatedFor) {
      status.textContent = tr('A módosításokhoz finomítsd a választ.','Refine to apply your changes.');
      return;
    }
    try {
      const {confirmation} = reviewPreview(preview.value,context,instruction.value);
      reviewed = {value:preview.value,confirmation};
      if (confirmation) {
        summary.textContent = confirmationLabel(confirmation,en);
        approval.hidden = false;
      }
      status.textContent = '';
    } catch {
      status.textContent = tr('Ellenőrizd a tényeket és a vállalásokat, vagy válaszolj kézzel.',
        'Check the facts and commitments, or reply manually.');
    }
  }
  function verifiedCurrent() {
    return revocation && !revocation.aborted && reviewed && reviewed.value === preview.value && generatedFor === settingsKey();
  }
  function canInsert() {
    return verifiedCurrent() && (!reviewed.confirmation || (approved === reviewed && confirm.checked));
  }
  function sync() {
    launch.disabled = mismatch || !canEdit() || !gateway.current();
    dialog.dataset.aiBusy=String(pending);
    const refining = !result.hidden;
    generateLabel.textContent = pending ? tr('Készül…','Drafting…') : refining ? tr('Finomítás','Refine') : tr('Készítés','Generate');
    const privacyAllowed=!reviewedStandard||reviewedStandardPayload({untrusted:{message:context.trim()},instruction:instruction.value,preview:refining?preview.value:null},fullContext);
    generate.disabled = !privacyAllowed || mismatch || !active() || !gateway.available() || pending || listening || !instruction.value.trim() ||
      !context || (refining && !preview.value.trim());
    apply.hidden = !refining;
    apply.disabled = mismatch || !active() || pending || listening || !canInsert();
    confirm.disabled = mismatch || !active() || pending || listening || !reviewed?.confirmation;
    for (const field of [language,tone,instruction,preview]) field.disabled = pending || !turn;
    if(reviewedStandard){excerptField.disabled=pending||!turn;}
    voice?.sync();
  }

  if (win.SpeechRecognition || win.webkitSpeechRecognition) {
    const row = element('div','','co-reply-speech');
    const mic = button('dictate',tr('Diktálás','Dictate')), lang = button('dictation-language','');
    mic.prepend(icon('M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3ZM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8'));
    const feedback = element('small');
    feedback.setAttribute('role','status');
    row.append(mic,lang,element('small',tr('A böngésző szolgáltatója feldolgozhatja a hangot.','Your browser’s provider may process audio.')));
    prompt.after(row,feedback);
    voice = attachNativeDictation({input:instruction,button:mic,languageButton:lang,status:feedback,root:dialog,en,
      isActive:active,canStart:()=>active() && !pending,onBusy:value=>{listening=value;sync()}});
    dialog.addEventListener('close',()=>{feedback.textContent=''});
  }
  const unavailable = tr('A válaszkészítés jelenleg nem elérhető. Folytasd kézzel a szerkesztőben.',
    'Draft generation is currently unavailable. Continue manually in Reply.');
  const observer = new win.MutationObserver(()=>{if (!root.isConnected || !gateway.current()) close()});
  function clearTurn() {
    revocation?.removeEventListener('abort',revokePreview);
    revocation = null;
    turn?.abort();
    turn = null;
    voice?.cancel();
    result.hidden = true;
    preview.value = '';
    warnings.replaceChildren();
    generatedFor = null;
    resetReview();
    pending = false;
    if(reviewedStandard){excerptField.value='';fullContext='';}
  }
  function revokePreview() {
    // This also cancels a pending refinement that used the withdrawn preview.
    clearTurn();
    status.textContent = tr('A válaszkészítési engedélyt visszavonták. Folytasd kézzel a szerkesztőben.',
      'Drafting permission was withdrawn. Continue manually in Reply.');
    status.scrollIntoView({block:'nearest'});
    sync();
    cancel.focus({preventScroll:true});
  }
  function close() {
    clearTurn();
    observer.disconnect();
    dialog.close();
    context = instruction.value = excerpt.textContent = status.textContent = '';
    sync();
    onVisibilityChange();
  }
  function open() {
    if (mismatch || !canEdit() || !gateway.current() || dialog.open || signal.aborted || doc.querySelector('dialog.co-reply-dialog[open]')) return;
    turn = new AbortController();
    result.hidden = true;
    source.open = false;
    privacyInfo.open=false;
    if(reviewedStandard)instruction.value=tr('Értelmezd az üzenet szándékát, és fogalmazz természetes, helyzethez illő, tartalmas választ. Ha szükséges, kérdezz vissza.','Understand the sender’s intent and write a natural, substantive reply appropriate to the situation. Ask a focused question if needed.');
    if(reviewedStandard){excerptField.value='';fullContext='';}
    language.value = 'auto'; tone.value = 'neutral';
    if (!gateway.available()) status.textContent = unavailable;
    else {
      try { fullContext=openedText(message,doc); if(reviewedStandard){const candidate=fullContext.slice(0,2000).trim();context=reviewedStandardPayload({untrusted:{message:candidate},instruction:instruction.value,preview:null},fullContext)?candidate:'';excerptField.value=context;excerpt.textContent='';excerpt.hidden=true;source.open=!context;}else context=excerpt.textContent=fullContext; }
      catch { status.textContent = tr('A levél üres, hiányos vagy túl hosszú. Válaszolj kézzel.','Empty, incomplete or oversized message. Reply manually.'); }
    }
    source.hidden = reviewedStandard?!fullContext:!context;
    dialog.showModal();
    panel.scrollTop = 0;
    observer.observe(doc.body,{childList:true,subtree:true});
    sync();
    onVisibilityChange();
  }

  function showWarnings(codes) {
    const labels = {
      date:tr('Pontos időpont','Exact date and time'),amount:tr('Összeg','Amount'),
      decision:tr('A kért döntés vagy válasz','Requested decision or answer'),
      details:tr('Hiányzó részletek','Missing details'),verification:tr('Dátumok és számok','Dates and numbers')
    };
    warnings.replaceChildren();
    warnings.hidden = !codes.length;
    if (codes.length) warnings.append(element('strong',tr('Lilli · Ellenőrizendő','Lilli · Check before sending')),
      element('span',codes.map(c=>labels[c]).join(' · ')));
  }
  generate.onclick = async () => {
    if (!active() || generate.disabled || pending) return;
    const run = turn, inputs = settingsKey();
    const completion=createReplyCompletion({win,profile:currentBinding()?.profile,isActive:()=>turn===run&&active()});
    let completionDone=false;
    completion.prepare();
    const consent=reviewedStandard?REVIEWED_CONSENT:undefined;
    generatedFor = null;
    resetReview();
    pending = true;
    status.textContent = tr('Léna fogalmaz · Lilli ellenőriz…','Léna drafts · Lilli reviews…');
    sync();
    try {
      const answer = await gateway.generate({message:context,instruction:instruction.value,
        language:language.value,tone:tone.value,length:adaptiveLength,preview:result.hidden?null:preview.value},run.signal,consent);
      if (turn !== run || !active()) return;
      revocation?.removeEventListener('abort',revokePreview);
      revocation = answer.revocation;
      if (revocation.aborted) return revokePreview();
      revocation.addEventListener('abort',revokePreview,{once:true});
      generatedFor = inputs;
      preview.value = answer.draft;
      result.hidden = false;
      showWarnings(answer.missingFacts);
      status.textContent = '';
      review.scrollIntoView({block:'nearest'});
    } catch (error) {
      if (turn !== run || !active()) return;
      if (error.message === 'revoked') return revokePreview();
      // Invalidate even an earlier preview until a new reply is verified.
      if (error.message === 'reply_mismatch') mismatch = true;
      status.textContent = ({
        busy:tr('Léna és Lilli másik feladaton dolgoznak. Próbáld újra később.','Léna and Lilli are working on another task. Try again later.'),
        timeout:tr('Lejárt az idő. A leveled nem változott.','Timed out. Your reply is unchanged.'),
        unavailable,denied:tr('A szerver elutasította a levél vagy munkamenet ellenőrzését (SA-DENIED).','The server rejected the message or session verification (SA-DENIED).'),
        invalid_request:tr('A kérés formátuma nem megfelelő (SA-REQUEST).','Request format rejected (SA-REQUEST).'),
        invalid_response:tr('A generált válasz nem ment át az ellenőrzésen (SA-RESPONSE).','Generated draft failed verification (SA-RESPONSE).'),
        terminal_unverified:tr('Az AI-hívás eredménye nem igazolható (SA-TERMINAL). Nincs automatikus ismétlés.','AI call outcome unverified (SA-TERMINAL). No automatic retry.'),
        coordinator_unknown:tr('A központi AI-feladat állapota nem igazolható (SA-COORDINATOR).','AI task state unverified (SA-COORDINATOR).'),reply_mismatch:tr('A fiók vagy a címzett nem egyezik. Nyisd meg újra a levelet.','Account or recipient mismatch. Reopen this message.'),
        unsafe_content:tr('Gyanús utasítás vagy nem biztonságos tartalom. Válaszolj kézzel.','Suspicious instructions or unsafe content. Reply manually.')
      })[error.message] || tr('A válasz nem ellenőrizhető. Pontosítsd a tényeket és a vállalásokat.','Could not verify the draft. Clarify facts and commitments.');
      status.scrollIntoView({block:'nearest'});
    } finally {
      try {
        if (turn === run) {
          pending = false;
          if (active()) {
            if (generatedFor !== null) reviewEdits();
            // The feedback belongs to the validated draft, not to sending mail.
            if(reviewedStandard&&canAutoInsert()&&verifiedCurrent()&&insert(preview.value,{warning:warnings.hidden?'':warnings.querySelector('span')?.textContent??'',commitment:reviewed.confirmation?confirmationLabel(reviewed.confirmation,en):''})==='inserted'){
              completionDone=completion.complete();close();return;
            }
            sync();
            if(generatedFor!==null&&verifiedCurrent()&&!result.hidden)completionDone=completion.complete();
          } else close();
        }
      } finally {if(!completionDone)completion.dispose()}
    }
  };
  apply.onclick = () => {
    if (!active() || apply.disabled || mismatch || pending || listening || !canInsert()) return;
    const outcome = insert(preview.value);
    if (outcome === 'inserted') { close(); return; }
    status.textContent = outcome === 'signature' ? tr('Töröld az aláírást a javaslatból.','Remove the signature from the preview.') :
      outcome === 'too_long' ? tr('A válasz túl hosszú. Rövidítsd le.','The combined reply is too long. Shorten it.') :
      tr('Ez a szöveg már szerepel a válaszban.','This text is already in your reply.');
    status.scrollIntoView({block:'nearest'});
  };
  launch.onclick = open;
  cancel.onclick = close;
  dialog.oncancel = event => {event.preventDefault();close()};
  dialog.oninput = event => {
    if(reviewedStandard&&event.target===excerptField)context=excerptField.value.trim();
    if (event.target === confirm) approved = confirm.checked ? reviewed : null;
    else if (!result.hidden) reviewEdits();
    sync();
  };
  signal.addEventListener('abort',close,{once:true});
  sync();
  return {open,sync,isOpen:()=>dialog.open};
}
