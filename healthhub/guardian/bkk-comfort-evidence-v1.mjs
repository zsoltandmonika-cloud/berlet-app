/* Isolated BKK FUTAR comfort-evidence adapter, no API or storage side effects.
 * Inputs: one exact departure selected by Smart Match; stopTimes from
 * arrivals-and-departures-for-stop; vehicles from vehicles-for-stop.
 * https://opendata.bkk.hu/data-sources
 * https://learn.microsoft.com/en-us/connectors/bkkfutarip/
 * Wheelchair accessibility is an accessibility attribute, NOT direct evidence
 * of vehicle age, model, HVAC, USB or floor height. Conversion to the approved
 * UI labels is a separate BKK-specific policy, after checking real samples.
 * No guess from a route number; no nearest-time or missing-field fallback.
 */
export function normalizeComfortEvidence(selection,stopTimes,vehicles,now){
 // Selection must come from the chosen departure, not a route number or an approximate time.
 const validId=x=>typeof x==="string"&&x.length>0&&x.length<=160;
 if(!selection||!["bus","tram"].includes(selection.mode)||!validId(selection.tripId)||!validId(selection.vehicleId)||!validId(selection.routeId)||!validId(selection.stopId)||!/^\d{8}$/.test(selection.serviceDate||"")||!Number.isSafeInteger(selection.scheduledMs)||!Number.isSafeInteger(now)||Math.abs(selection.scheduledMs-now)>7200000||!Array.isArray(stopTimes)||!Array.isArray(vehicles))return null;
 const matches=stopTimes.filter(x=>x&&x.tripId===selection.tripId&&x.serviceDate===selection.serviceDate&&x.stopId===selection.stopId&&Number.isSafeInteger(x.departureTime)&&x.departureTime*1000===selection.scheduledMs);
 if(matches.length!==1||matches[0].uncertain===true||typeof matches[0].wheelchairAccessible!=="boolean")return null;
 const rows=vehicles.filter(x=>x&&x.tripId===selection.tripId&&x.vehicleId===selection.vehicleId&&x.routeId===selection.routeId);
 if(rows.length!==1)return null;
 const v=rows[0];
 if(typeof v.wheelchairAccessible!=="boolean"||v.wheelchairAccessible!==matches[0].wheelchairAccessible||!Number.isSafeInteger(v.lastUpdateTime))return null;
 const observedMs=v.lastUpdateTime*1000;
 if(observedMs>now+10000||now-observedMs>=90000)return null;
 return {mode:selection.mode,tripId:selection.tripId,vehicleId:selection.vehicleId,serviceDate:selection.serviceDate,observedMs,wheelchairAccessible:v.wheelchairAccessible};
}
