export const GOALS=['10,000 steps','40 min workout','Follow your diet','7+ hours of sleep'];
export const DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const ZONE='America/Los_Angeles';
export const MAX_POINTS=28;
export const blankWeek=()=>Array(MAX_POINTS).fill(false);
export const points=checks=>Array.isArray(checks)?checks.filter(v=>v===true).length:0;
export function dateKey(date=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const part=type=>parts.find(p=>p.type===type).value;
 return part('year')+'-'+part('month')+'-'+part('day');
}
export function addDays(key,offset){
 const d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);
}
export function weekStart(key=dateKey()){
 const day=new Date(key+'T12:00:00Z').getUTCDay();return addDays(key,-((day+6)%7));
}
export function weekLabel(key){
 const fmt=(d,opts)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',...opts});
 const end=addDays(key,6);
 const sameYear=key.slice(0,4)===end.slice(0,4);
 return fmt(key,{month:'short',day:'numeric',...(!sameYear?{year:'numeric'}:{})})+' – '+fmt(end,{month:'short',day:'numeric',year:'numeric'});
}
export function rankProfiles(profiles,scores){
 const ordered=profiles.map(p=>({...p,points:Number.isInteger(scores[p.id])&&scores[p.id]>=0&&scores[p.id]<=MAX_POINTS?scores[p.id]:0})).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return ordered.map((p,i)=>({...p,rank:i&&p.points===ordered[i-1].points?ordered.findIndex(x=>x.points===p.points)+1:i+1}));
}
export function isValidWeek(checks){return Array.isArray(checks)&&checks.length===MAX_POINTS&&checks.every(x=>typeof x==='boolean')}

// 24 uniformly sampled characters from a 32-character alphabet (120 bits).
export const INVITE_ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function normalizeInvite(value){return String(value??'').trim().replace(/[\s-]/g,'').toUpperCase()}
export function validInvite(value){return new RegExp('^['+INVITE_ALPHABET+']{24}$').test(value)}
export function generateInvite(random=globalThis.crypto){const bytes=new Uint8Array(24);random.getRandomValues(bytes);return Array.from(bytes,b=>INVITE_ALPHABET[b&31]).join('')}
export const activeProfiles=profiles=>profiles.filter(p=>p.active!==false);

// Calendar helpers for the daily view. UTC formats the already-Pacific date key.
export function dayLabel(key){return new Date(key+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'short',day:'numeric'})}
export function dayIndex(week,key){return Array.from({length:7},(_,i)=>addDays(week,i)).indexOf(key)}
export function latestSelectableDay(today=dateKey()){return addDays(weekStart(today),6)}
