/* SHO Guardian Smart Location V1 - pure, read-only decision logic.
 * No GPS sensor, remote request, storage, background tracking or account access.
 * Call with already authorized, authenticated, fresh HH One Native GPS fix and
 * existing user-saved home/office favorites. Fail closed when ambiguous.
 */
export const ROUTES=Object.freeze({home:"monika-home-to-office",work:"monika-260"});
export const FAMILY_ROUTES=Object.freeze({home:"family-home-to-david-anna",family:"family-david-anna-to-home"});
const FAMILY_II_ROUTES=Object.freeze({home:"family-home-to-david-anna-ii",family:"family-david-anna-to-home-ii"});
export function routePair(id){return Object.values(FAMILY_II_ROUTES).includes(id)?"familyII":Object.values(FAMILY_ROUTES).includes(id)?"family":"work"}
export const MAX_AGE_MS=75000,MAX_ACCURACY_M=150,RADIUS_M=250;
// Duplicated household favorites can refer to the SAME physical home/office.
// A narrow cluster tolerance allows these aliases without accepting two
// genuinely different locations as one. This never accesses a GPS sensor.
export const MAX_SAVED_ALIAS_SPREAD_M=120;
function normalized(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()}
function point(p){
 const lat=Number(p?.lat),lng=Number(p?.lng);
 return Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-90&&lat<=90&&lng>=-180&&lng<=180?
  {lat,lng}:null;
}
export function meters(a,b){
 const p=point(a),q=point(b);if(!p||!q)return Infinity;
 const mid=(p.lat+q.lat)*Math.PI/360;
 return Math.hypot((p.lng-q.lng)*111195*Math.cos(mid),(p.lat-q.lat)*111195);
}
export function namedPlaces(slots,pair="work"){
 if(!Array.isArray(slots))return null;
 const active=slots.filter(row=>row?.place&&point(row.place)).map(row=>({
  name:normalized((row.label||"")+" "+(row.place.name||"")),point:point(row.place)
 }));
 // Only unambiguous named places, never assume the currently selected map
 // camera or a family member's position is the user's saved HOME.
 // The shared 40-place catalog may contain several aliases for the same
 // actual place. They are safe ONLY when all matching coordinates agree.
 const isFamily=x=>/\bdavid\b/.test(x.name)&&/\banna\b/.test(x.name);
 const h=active.filter(x=>!isFamily(x)&&/\botthon\b|\btestverhegy\b/.test(x.name));
 const w=active.filter(x=>(pair==="family"||pair==="familyII")?isFamily(x):/\bmunkahely\b|\bbecsi corner\b/.test(x.name));
 function onePhysicalPlace(candidates){
  if(!candidates.length)return null;
  const points=candidates.map(x=>x.point);
  // Pairwise spread, not just distance from the first, is required to
  // reject two separately saved homes or offices.
  if(points.some((a,i)=>points.slice(i+1).some(b=>meters(a,b)>MAX_SAVED_ALIAS_SPREAD_M)))
   return null;
  // All aliases occupy the same physical site; take their centroid to
  // remove tiny saved-pin differences. Do not write or merge the entries.
  return {lat:points.reduce((sum,p)=>sum+p.lat,0)/points.length,
   lng:points.reduce((sum,p)=>sum+p.lng,0)/points.length};
 }
 const home=onePhysicalPlace(h),work=onePhysicalPlace(w);
 if(!home||!work||meters(home,work)<600)return null;
 return {home,work};
}
export function chooseLocation(fix,slots,now=Date.now(),pair="work"){
 const p=point(fix);
 if(!p||fix?.profile!=="monika"||fix?.source!=="HH One Native GPS"||
  !Number.isFinite(fix?.ts)||fix.ts>now+5000||now-fix.ts>MAX_AGE_MS||
  !Number.isFinite(fix?.accuracy)||fix.accuracy<0||fix.accuracy>MAX_ACCURACY_M)return null;
 const places=namedPlaces(slots,pair);if(!places)return null;
 const routes=pair==="familyII"?FAMILY_II_ROUTES:pair==="family"?FAMILY_ROUTES:ROUTES;
 const dh=meters(p,places.home),dw=meters(p,places.work);
 // Preserve the established policy for precise fixes. For lower precision,
 // require the reported uncertainty circle to fit inside the target zone
 // and stay clear of the other zone. No expansion of the geofence.
 const uncertainty=fix.accuracy>70?fix.accuracy:0;
 if(dh+uncertainty<=RADIUS_M&&dw-uncertainty>RADIUS_M+100)return {zone:"home",routeId:routes.home};
 if(dw+uncertainty<=RADIUS_M&&dh-uncertainty>RADIUS_M+100)return (pair==="family"||pair==="familyII")?{zone:"family",routeId:routes.family}:{zone:"work",routeId:routes.work};
 return null;
}
