const $=id=>document.getElementById(id);
let lang='hu';try{lang=localStorage.getItem('sho-mission-control-language')==='en'?'en':'hu';}catch{}
const copy={hu:['Elkülönített navigációs előnézet','Beszélgetés','Szia! Miben segíthetek?','Ez az Ask Léna 2 izolált navigációs előnézete, nem az éles beszélgetési felület. Nincs AI-kapcsolat vagy személyes adat.'],en:['Isolated navigation preview','Conversation','Hi! How can I help?','This is an isolated Ask Léna 2 navigation preview, not the live conversation interface. No AI connection or personal data.']};
function render(){document.documentElement.lang=lang;$('language').value=lang;const c=copy[lang];$('preview-label').textContent=c[0];$('conversation').textContent=c[1];$('composer').placeholder=c[2];$('notice').textContent=c[3];try{localStorage.setItem('sho-mission-control-language',lang);}catch{}}
$('language').addEventListener('change',()=>{lang=$('language').value;render()});render();
