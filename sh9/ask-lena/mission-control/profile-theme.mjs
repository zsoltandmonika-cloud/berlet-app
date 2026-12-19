// Cosmetic context only. Never use this value for identity or authorization.
export function resolveTheme(fragment,stored){
 const value=fragment==='#theme=rose'?'rose':fragment==='#theme=silver'?'silver':null;
 return value||(stored==='rose'?'rose':'silver');
}
export function applyProfileTheme(){
 let stored=null;try{stored=sessionStorage.getItem('sho-mission-control-profile-theme')}catch{}
 const theme=resolveTheme(location.hash,stored);
 document.body.dataset.theme=theme;
 try{sessionStorage.setItem('sho-mission-control-profile-theme',theme)}catch{}
 return theme;
}
applyProfileTheme();
window.addEventListener('hashchange',applyProfileTheme);
