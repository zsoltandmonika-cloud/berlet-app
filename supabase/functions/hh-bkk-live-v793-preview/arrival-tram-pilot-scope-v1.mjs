// Bounded 260 bus pilot in both feed-verified directions; 17/19 remain time-limited.
export const TRAM_PILOT_END=Date.parse('2026-12-05T12:00:00Z');
export function busScope(a){return a?.routeKey==='bus:260'&&((a.directionId===1&&['F00630','008412'].includes(a.stopId))||(a.directionId===0&&['F00631','F00570'].includes(a.stopId)))}
export function tramScope(a){return a?.stopId==='F00590'&&((a.routeKey==='tram:17'&&a.directionId===1)||(a.routeKey==='tram:19'&&a.directionId===0))}
export function pilotScope(a,now){return !!a&&(busScope(a)||tramScope(a)&&a.trigger==='arrival'&&now<TRAM_PILOT_END&&a.expiresAt<=TRAM_PILOT_END)}
export function arrivalPayload(a,id,expiresAt){return tramScope(a)?{kind:'sho-arrival-tram-v1',eventId:id,expiresAt,routeKey:a.routeKey}:{kind:'sho-arrival-v1',eventId:id,expiresAt}}
export function payloadMatches(a,p){return p&&p.eventId===a.id&&(tramScope(a)?p.kind==='sho-arrival-tram-v1'&&p.routeKey===a.routeKey:p.kind==='sho-arrival-v1'&&p.routeKey===undefined)}
