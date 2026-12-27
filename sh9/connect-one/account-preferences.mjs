import {projectMailNotifications} from './mail-notification-preferences.mjs';
// Account-scoped preferences: plain text only, strict shape, no provider credentials.
export const DEFAULT_ACCOUNT_PREFERENCES=Object.freeze({name:'',color:'',signature:''});
export function projectAccountPreferences(value=DEFAULT_ACCOUNT_PREFERENCES){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['name','color','signature','notifications'].includes(k)))throw Error('invalid_account_preferences');
 const {name,color,signature}=value;
 if(typeof name!=='string'||name.length>80||/[\x00-\x1f\x7f]/.test(name)||typeof color!=='string'||color!==''&&!/^#[0-9a-f]{6}$/i.test(color)||typeof signature!=='string'||signature.length>2000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(signature))throw Error('invalid_account_preferences');
 return {name:name.trim(),color:color.toLowerCase(),signature:signature.replace(/\r\n?|\n/g,'\n'),...(value.notifications===undefined?{}:{notifications:projectMailNotifications(value.notifications)})};
}
export function initialComposeBody(signature=''){
 const value=projectAccountPreferences({...DEFAULT_ACCOUNT_PREFERENCES,signature}).signature;
 return value.trim()?' \n\n-- \n'+value:'';
}
