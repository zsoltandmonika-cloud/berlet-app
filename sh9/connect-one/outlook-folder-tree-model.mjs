// Real Graph folder IDs are tagged separately from built-in aliases.
import {isProviderMailFolder,validGraphFolderId} from './mail-folders.mjs?v=20261228-bootfix-2';
export const MAX_FOLDER_ROWS=1000;
export function validateFolderTreeAction(a){
 if(!a||!['list','create'].includes(a.action)||a.parent!==null&&!isProviderMailFolder(a.parent))throw Error('invalid_folder_tree_action');
 const allowed=a.action==='list'?['action','parent']:['action','parent','name','confirmed'];
 if(Object.keys(a).some(k=>!allowed.includes(k)))throw Error('invalid_folder_tree_action');
 if(a.action==='create'&&(a.confirmed!==true||typeof a.name!=='string'||a.name!==a.name.trim()||!a.name||a.name.length>255||/[\x00-\x1f\x7f]/.test(a.name)))throw Error('invalid_folder_tree_action');
 return a;
}
export function projectFolderTreeRow(r){
 if(!isProviderMailFolder(r?.folder)||typeof r.name!=='string'||!r.name.trim()||r.name.length>255||/[\x00-\x1f\x7f]/.test(r.name)||!Number.isSafeInteger(r.unread)||r.unread<0||!Number.isSafeInteger(r.children)||r.children<0)throw Error('invalid_folder_tree_response');
 return {folder:r.folder,name:r.name,unread:r.unread,children:r.children};
}
export function projectFolderTreeResult(a,data){
 if(a.action==='create'){
  if(data?.accepted!==true)throw Error('folder_create_outcome_unknown');
  return {accepted:true,row:projectFolderTreeRow(data.row)};
 }
 if(typeof data?.complete!=='boolean'||!Array.isArray(data.rows)||data.rows.length>MAX_FOLDER_ROWS)throw Error('invalid_folder_tree_response');
 const rows=data.rows.map(projectFolderTreeRow);
 if(new Set(rows.map(r=>r.folder)).size!==rows.length)throw Error('invalid_folder_tree_response');
 return {complete:data.complete,rows};
}
export function normalizeProviderFolder(r){
 if(!validGraphFolderId(r?.id)||r.isHidden===true)throw Error('invalid_folder_tree_response');
 return projectFolderTreeRow({folder:'id:'+r.id,name:r.displayName,unread:r.unreadItemCount,children:r.childFolderCount});
}
