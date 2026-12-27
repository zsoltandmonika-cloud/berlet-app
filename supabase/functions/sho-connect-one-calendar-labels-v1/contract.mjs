const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX=/^#[0-9a-f]{6}$/i;
const PROVIDERS=new Set(["gmail","outlook","m365"]);
const ASSIGNEES=new Set(["zsolt","monika","shared"]);
const exact=(value,keys)=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).sort().join(",")===keys.slice().sort().join(",");

export function validWidgetSecret(secret){
  return typeof secret==="string"&&/^[A-Za-z0-9_-]{43}$/.test(secret);
}

export async function hashWidgetSecret(secret){
  if(!validWidgetSecret(secret))throw Error("invalid_widget_secret");
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}

export function validateWidgetCalendarLabelsRequest(value){
  if(!exact(value,["profile","showTitles","showDetails"])||
     !["m","z"].includes(value.profile)||
     typeof value.showTitles!=="boolean"||
     typeof value.showDetails!=="boolean")throw Error("invalid_widget_request");
  return Object.freeze({profile:value.profile,showTitles:value.showTitles,showDetails:value.showDetails});
}

export function projectWidgetCalendarLabels(value,profile){
  if(!Array.isArray(value)||value.length>1000||!["m","z"].includes(profile))throw Error("invalid_widget_rows");
  return value.map(row=>{
    if(!exact(row,["connection_id","provider","event_id","event_start","assigned_to","label","color"])||
       !UUID.test(row.connection_id??"")||!PROVIDERS.has(row.provider)||
       typeof row.event_id!=="string"||!row.event_id.trim()||row.event_id.length>512||/[\x00-\x1f\x7f]/.test(row.event_id)||
       !ASSIGNEES.has(row.assigned_to)||
       typeof row.label!=="string"||row.label.length>60||/[\x00-\x1f\x7f]/.test(row.label)||
       typeof row.color!=="string"||!HEX.test(row.color)||
       row.event_start!==null&&(typeof row.event_start!=="string"||!Number.isFinite(Date.parse(row.event_start))))throw Error("invalid_widget_row");
    return Object.freeze({
      connection_id:row.connection_id,
      provider:row.provider,
      event_id:row.event_id,
      event_start:row.event_start,
      assigned_to:row.assigned_to,
      label:row.label,
      color:row.color.toUpperCase()
    });
  });
}
