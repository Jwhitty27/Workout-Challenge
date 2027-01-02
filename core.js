export const GOALS=['10,000 steps','40 min workout','Follow your diet','7+ hours of sleep','Meet your water goal'];
export const DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const ZONE='America/Los_Angeles';
export const GOALS_PER_DAY=GOALS.length;
export const MAX_POINTS=GOALS_PER_DAY*DAYS.length;
export const CHALLENGE_YEAR=2027;
export const CHALLENGE_START='2027-01-01';
export const CHALLENGE_END='2027-12-31';
export const CHALLENGE_MAX_POINTS=365*GOALS_PER_DAY;
// Targets are personal preferences, not prescribed activity, food, or water advice.
// Keep the five checkbox positions and scoring independent of these descriptions.
export const DEFAULT_GOAL_SETTINGS=Object.freeze({steps:10000,workoutMinutes:40,diet:'Follow your personal diet',sleepHours:7,waterOz:null});
export const GOAL_LABELS=Object.freeze(['Steps','Workout','Diet','Sleep','Water']);
const goalKeys=Object.keys(DEFAULT_GOAL_SETTINGS);
const inRange=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function validGoalSettings(d){
 return !!d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).length===goalKeys.length&&goalKeys.every(k=>Object.hasOwn(d,k))&&
  Number.isInteger(d.steps)&&inRange(d.steps,1,1000000)&&
  Number.isInteger(d.workoutMinutes)&&inRange(d.workoutMinutes,1,1440)&&
  typeof d.diet==='string'&&d.diet.trim().length>0&&d.diet.length<=120&&
  inRange(d.sleepHours,0.1,24)&&(d.waterOz===null||inRange(d.waterOz,0.1,1000));
}
export function normalizeGoalSettings(data){
 return validGoalSettings(data)?{...data}:{...DEFAULT_GOAL_SETTINGS};
}
// Older documents contain only the original five settings. Sharing must be
// explicitly true; missing, malformed or legacy records never opt users in.
export function readGoalPreferences(data){
 const targets=data&&typeof data==='object'&&!Array.isArray(data)?Object.fromEntries(goalKeys.map(k=>[k,data[k]])):null;
 const valid=validGoalSettings(targets);
 return {settings:valid?targets:{...DEFAULT_GOAL_SETTINGS},shareGoals:valid&&data?.shareGoals===true};
}
export function sharedGoalSettings(data){
 const prefs=readGoalPreferences(data);
 return prefs.shareGoals?prefs.settings:null;
}
export function goalPreferenceRecord(settings,shareGoals){
 if(!validGoalSettings(settings)||typeof shareGoals!=='boolean')return null;
 return {...settings,shareGoals};
}
export function parseGoalSettings(fields){
 const value=k=>String(fields[k]??'').trim();
 const settings={steps:Number(value('steps')),workoutMinutes:Number(value('workoutMinutes')),diet:value('diet'),sleepHours:Number(value('sleepHours')),waterOz:value('waterOz')===''?null:Number(value('waterOz'))};
 return validGoalSettings(settings)?settings:null;
}
export function goalDescriptions(settings){
 const {steps,workoutMinutes,diet,sleepHours,waterOz}=normalizeGoalSettings(settings);
 const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:8});
 return [fmt(steps)+' steps',fmt(workoutMinutes)+' '+(workoutMinutes===1?'minute':'minutes'),diet,
  'At least '+fmt(sleepHours)+' '+(sleepHours===1?'hour':'hours'),waterOz===null?'Meet your water goal':fmt(waterOz)+' fl oz'];
}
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
function rangeLabel(key,end){
 const fmt=(d,opts)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',...opts});
 const sameYear=key.slice(0,4)===end.slice(0,4);
 return fmt(key,{month:'short',day:'numeric',...(!sameYear?{year:'numeric'}:{})})+' – '+fmt(end,{month:'short',day:'numeric',year:'numeric'});
}
export function weekLabel(key){return rangeLabel(key,addDays(key,6))}
export const FIRST_CHALLENGE_WEEK=weekStart(CHALLENGE_START);
export const LAST_CHALLENGE_WEEK=weekStart(CHALLENGE_END);
export function isChallengeDay(key){
 if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key)||key<CHALLENGE_START||key>CHALLENGE_END)return false;
 const d=new Date(key+'T12:00:00Z');
 return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===key;
}
export function isChallengeWeek(key){
 if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key)||key<FIRST_CHALLENGE_WEEK||key>LAST_CHALLENGE_WEEK)return false;
 const d=new Date(key+'T12:00:00Z');
 return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===key&&d.getUTCDay()===1;
}
export const challengeDay=(key=dateKey())=>key<CHALLENGE_START?CHALLENGE_START:key>CHALLENGE_END?CHALLENGE_END:key;
export const challengeWeek=(key=dateKey())=>weekStart(challengeDay(key));
export const challengeWeekLabel=week=>rangeLabel(challengeDay(week),challengeDay(addDays(week,6)));
export const isBoundaryWeek=week=>week===FIRST_CHALLENGE_WEEK||week===LAST_CHALLENGE_WEEK;
export const latestChallengeDay=(today=dateKey())=>challengeDay(addDays(challengeWeek(today),6));
export function challengeWeekMax(week){
 return isChallengeWeek(week)?DAYS.filter((_,i)=>isChallengeDay(addDays(week,i))).length*GOALS_PER_DAY:0;
}
export function canCheckIn(week,index,today=dateKey()){
 if(!isChallengeWeek(week)||!Number.isInteger(index)||index<0||index>=MAX_POINTS)return false;
 const day=addDays(week,Math.floor(index/GOALS_PER_DAY));
 return isChallengeDay(day)&&day<=today;
}
export function challengeWeekPoints(week,checks){
 if(!isChallengeWeek(week)||!isValidWeek(checks))return 0;
 return points(checks.filter((_,i)=>isChallengeDay(addDays(week,Math.floor(i/GOALS_PER_DAY)))));
}
// Boundary weeks need a certified season score because older documents may
// contain points from an adjacent year. Raw private check-ins remain intact.
export function challengeScore(week,checks){
 return {points:challengeWeekPoints(week,checks),...(isBoundaryWeek(week)?{season:CHALLENGE_YEAR}:{})};
}
export function eligibleChallengePoints(week,record){
 if(!isChallengeWeek(week)||!record||!Number.isInteger(record.points)||record.points<0||record.points>challengeWeekMax(week))return null;
 if(isBoundaryWeek(week)&&record.season!==CHALLENGE_YEAR)return null;
 return record.points;
}
export function sumChallengeScores(records){
 return sumWeeklyScores(records.filter(r=>eligibleChallengePoints(r.week,r)!==null));
}
export function rankProfiles(profiles,scores,maxPoints=MAX_POINTS){
 const ordered=profiles.map(p=>({...p,points:Number.isInteger(scores[p.id])&&scores[p.id]>=0&&scores[p.id]<=maxPoints?scores[p.id]:0})).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return ordered.map((p,i)=>({...p,rank:i&&p.points===ordered[i-1].points?ordered.findIndex(x=>x.points===p.points)+1:i+1}));
}
export function isValidWeek(checks){return Array.isArray(checks)&&checks.length===MAX_POINTS&&checks.every(x=>typeof x==='boolean')}
// Upgrade day-major 28-checkbox records by inserting an unchecked Water goal
// after each day's four legacy goals. No prior goal moves to another date.
export function upgradeChecks(checks){
 if(isValidWeek(checks))return [...checks];
 if(!Array.isArray(checks)||checks.length!==28||!checks.every(v=>typeof v==='boolean'))return null;
 return Array.from({length:7},(_,d)=>[...checks.slice(d*4,d*4+4),false]).flat();
}
// All-time standings sum the existing verified weekly score documents,
// including historic 28-point records and new 35-point records.
export function sumWeeklyScores(records){
 const totals=Object.create(null),seen=new Set();
 for(const r of records){
  if(typeof r.uid!=='string'||!r.uid||typeof r.week!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.week)||!Number.isInteger(r.points)||r.points<0||r.points>MAX_POINTS)continue;
  const date=new Date(r.week+'T12:00:00Z');
  if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==r.week||date.getUTCDay()!==1)continue;
  const key=r.week+'/'+r.uid;if(seen.has(key))continue;seen.add(key);
  totals[r.uid]=(totals[r.uid]||0)+r.points;
 }
 return totals;
}


// 24 uniformly sampled characters from a 32-character alphabet (120 bits).
export const INVITE_ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function normalizeInvite(value){return String(value??'').trim().replace(/[\s-]/g,'').toUpperCase()}
export function validInvite(value){return new RegExp('^['+INVITE_ALPHABET+']{24}$').test(value)}
export function generateInvite(random=globalThis.crypto){const bytes=new Uint8Array(24);random.getRandomValues(bytes);return Array.from(bytes,b=>INVITE_ALPHABET[b&31]).join('')}
export const activeProfiles=profiles=>profiles.filter(p=>p.active!==false);

// Keep full profile names intact for editing and ranking tie-breaks. Only the
// UI label is shortened. Count every displayed competitor, not just scorers
// or podium finishers, and compare first names case-insensitively.
const nameParts=name=>String(name??'').trim().split(/\s+/).filter(Boolean);
export const firstName=name=>nameParts(name)[0]||'Competitor';
export function competitorDisplayNames(profiles){
 const firstKey=name=>firstName(name).normalize('NFC').toLowerCase();
 const counts=new Map();
 for(const p of profiles){const key=firstKey(p.name);counts.set(key,(counts.get(key)||0)+1)}
 return new Map(profiles.map(p=>{
  const parts=nameParts(p.name),first=firstName(p.name);
  const initial=parts.length>1&&counts.get(firstKey(p.name))>1?Array.from(parts.at(-1).normalize('NFC'))[0].toUpperCase():'';
  return [p.id,first+(initial?' '+initial+'.':'')];
 }));
}

// Calendar helpers for the daily view. UTC formats the already-Pacific date key.
export function dayLabel(key){return new Date(key+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'short',day:'numeric'})}
export function dayIndex(week,key){return Array.from({length:7},(_,i)=>addDays(week,i)).indexOf(key)}
export function latestSelectableDay(today=dateKey()){return addDays(weekStart(today),6)}

// The leaderboard feed is independent of the selected check-in date.
// Its caller defaults to the current week on tab entry and can browse other weeks.
export function createWeekScoreFeed(subscribe,onChange=()=>{}){
 const empty=()=>({week:null,scores:{},loaded:false,error:null});
 let value=empty(),generation=0,unsubscribe=null;
 const emit=next=>{value=next;onChange(value)};
 function reset(){
  generation++;if(unsubscribe)unsubscribe();unsubscribe=null;value=empty();
 }
 function open(today=dateKey(),{force=false,retry=false}={}){
  const week=weekStart(today);
  if(value.week===week&&!force&&!(retry&&value.error))return;
  const epoch=++generation;if(unsubscribe)unsubscribe();unsubscribe=null;
  emit({week,scores:{},loaded:false,error:null});
  const receive=scores=>{if(epoch===generation)emit({week,scores,loaded:true,error:null})};
  const failed=error=>{if(epoch===generation)emit({week,scores:{},loaded:false,error:error||Error('Unable to load scores')})};
  try{
   const cancel=subscribe(week,receive,failed);
   if(epoch===generation)unsubscribe=cancel;else cancel?.();
  }catch(error){failed(error)}
 }
 return {get value(){return value},open,reset};
}

// Keep scroll locking scoped to the visible check-in screen and reset the
// document position only when switching between locked and scrollable views.
export function updateViewportMode(root,appVisible,page,resetScroll){
 const locked=appVisible&&page==='tracker';
 if(locked!==root.classList.contains('checkin-active')){
  root.classList.toggle('checkin-active',locked);
  resetScroll();
 }
 return locked;
}

