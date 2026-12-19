// Native route is cosmetic navigation only. Alpha stays at its separate origin.
const nativePath='/berlet-app/sh9/ask-lena/mission-control/index.html';
export function nativeNavigation(path){
 return path===nativePath||path===nativePath.replace('index.html','');
}
export function nativeBack(theme){
 return '../index.html'+(theme==='rose'?'#m':'#z');
}
if(nativeNavigation(location.pathname)){
 const back=document.querySelector('.global-nav a');
 const update=()=>{if(back)back.href=nativeBack(document.body.dataset.theme)};
 update();window.addEventListener('hashchange',()=>queueMicrotask(update));
 const link=document.createElement('link');link.rel='manifest';link.href='../../manifest.webmanifest';document.head.append(link);
}
