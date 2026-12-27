// Strict Connect One notification settings. Generic notification content only.
import {notificationPreference} from './notification-policy.mjs';
export const DEFAULT_MAIL_NOTIFICATIONS=notificationPreference();
export function projectMailNotifications(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['enabled','sound','vibration','quiet','start','end','showContent'].includes(k))||
 !['enabled','vibration','quiet'].every(k=>typeof value[k]==='boolean')||
 !['system','silent'].includes(value.sound)||!['start','end'].every(k=>typeof value[k]==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value[k]))||
 value.showContent!==false)throw Error('invalid_mail_notifications');
 return notificationPreference(value);
}
