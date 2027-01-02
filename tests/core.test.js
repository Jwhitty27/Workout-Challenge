import test from 'node:test';
import assert from 'node:assert/strict';
import {blankWeek,points,weekStart,addDays,weekLabel,dateKey,rankProfiles,isValidWeek} from '../core.js';
import {environment} from '../firebase-config.js';
test('five goals per day and maximum 35 weekly points',()=>{let c=blankWeek();assert.equal(points(c),0);for(let i=0;i<5;i++)c[i]=true;assert.equal(points(c),5);c.fill(true);assert.equal(points(c),35);assert.equal(isValidWeek(c),true);assert.equal(isValidWeek([...c,true]),false)});
test('Monday to Sunday including cross-year weeks',()=>{assert.equal(weekStart('2027-01-01'),'2026-12-28');assert.equal(weekStart('2027-01-03'),'2026-12-28');assert.equal(weekStart('2027-01-04'),'2027-01-04');assert.equal(addDays('2026-12-28',6),'2027-01-03');assert.match(weekLabel('2026-12-28'),/2026.*2027/)});
test('Pacific date handles midnight boundaries and DST',()=>{assert.equal(dateKey(new Date('2027-01-04T07:59:00Z')),'2027-01-03');assert.equal(dateKey(new Date('2027-01-04T08:00:00Z')),'2027-01-04');assert.equal(dateKey(new Date('2027-07-04T06:59:00Z')),'2027-07-03');assert.equal(dateKey(new Date('2027-07-04T07:00:00Z')),'2027-07-04')});
test('leaderboard sorts scores, ties share rank, missing scores zero',()=>{let r=rankProfiles([{id:'a',name:'Alex'},{id:'b',name:'Blair'},{id:'c',name:'Casey'},{id:'d',name:'Devon'}],{a:18,b:28,c:18});assert.deepEqual(r.map(x=>[x.id,x.rank,x.points]),[['b',1,28],['a',2,18],['c',2,18],['d',4,0]])});
test('unknown and out-of-range scores not accepted by calculations',()=>{assert.equal(rankProfiles([{id:'a',name:'Alex'}],{a:500})[0].points,0);assert.equal(points([true,0,false,1,'true']),1)});
test('environment selection keeps production and dev separate',()=>{assert.equal(environment('jwhitty27.github.io','/Workout-Challenge/'),'production');assert.equal(environment('jwhitty27.github.io','/Workout-Challenge-Dev/'),'development');assert.equal(environment('localhost','/'),'development');assert.equal(environment('untrusted.example','/Workout-Challenge/','https:'),'unknown')});

import {INVITE_ALPHABET,normalizeInvite,validInvite,generateInvite,activeProfiles} from '../core.js';
test('invitation codes are 24 characters from 32 unambiguous symbols',()=>{
 assert.equal(INVITE_ALPHABET.length,32);
 const code=generateInvite({getRandomValues:b=>b.fill(255)});
 assert.equal(code,'Z'.repeat(24));assert.equal(validInvite(code),true);
 assert.equal(validInvite('ABC123'),false);assert.equal(validInvite('O'.repeat(24)),false);
 assert.equal(normalizeInvite('  abcd-efgh  '),'ABCDEFGH');
 const random=generateInvite();assert.equal(random.length,24);assert.equal(validInvite(random),true);
});
test('suspended profiles are excluded from rankings, legacy profiles remain',()=>{
 const profiles=[{id:'a',name:'Alex',active:false},{id:'b',name:'Blair',active:true},{id:'c',name:'Casey'}];
 assert.deepEqual(rankProfiles(activeProfiles(profiles),{a:28,b:12,c:0}).map(p=>p.id),['b','c']);
});

import {dayLabel,dayIndex,latestSelectableDay} from '../core.js';
test('daily view maps the selected date to its five goals across week boundaries',()=>{
 assert.equal(dayIndex('2026-12-28','2026-12-28'),0);
 assert.equal(dayIndex('2026-12-28','2027-01-03'),6);
 assert.equal(dayIndex('2026-12-28','2027-01-04'),-1);
 assert.equal(latestSelectableDay('2026-12-31'),'2027-01-03');
 assert.equal(dayLabel('2026-12-31'),'Thursday, Dec 31');
 const checks=blankWeek();checks[dayIndex('2026-12-28','2026-12-31')*5+1]=true;
 assert.equal(points(checks.slice(15,20)),1);assert.equal(points(checks),1);
});

import {GOALS,GOALS_PER_DAY,MAX_POINTS,upgradeChecks,sumWeeklyScores} from '../core.js';
test('legacy week upgrade preserves every day and point, initializing water unchecked',()=>{
 const original=Array.from({length:28},(_,i)=>i%3===0);
 const updated=upgradeChecks(original);
 assert.equal(updated.length,35);assert.equal(points(updated),points(original));
 for(let d=0;d<7;d++){
  assert.deepEqual(updated.slice(d*5,d*5+4),original.slice(d*4,d*4+4));
  assert.equal(updated[d*5+4],false);
 }
 assert.equal(GOALS[4],'Meet your water goal');
 updated[4]=true;assert.equal(points(updated),points(original)+1);
 assert.deepEqual(upgradeChecks(updated),updated);
 assert.equal(upgradeChecks([true,false]),null);
 assert.equal(upgradeChecks(Array(28).fill('true')),null);
});
test('all-time ranking sums legacy and new weeks, distinguishes from weekly cap, and handles ties',()=>{
 const records=[{week:'2026-12-28',uid:'a',points:28},{week:'2027-01-04',uid:'a',points:35},{week:'2027-01-11',uid:'b',points:35},{week:'2027-01-18',uid:'b',points:28},{week:'2027-01-18',uid:'b',points:28},{week:'2027-01-19',uid:'a',points:35},{week:'2027-01-25',uid:'a',points:36}];
 const scores=sumWeeklyScores(records);
 assert.equal(scores.a,63);assert.equal(scores.b,63);
 const ranking=rankProfiles([{id:'a',name:'Alex'},{id:'b',name:'Blair'},{id:'c',name:'Casey'}],scores,Number.MAX_SAFE_INTEGER);
 assert.deepEqual(ranking.map(x=>[x.id,x.rank,x.points]),[['a',1,63],['b',1,63],['c',3,0]]);
});
test('all 365 days of a full calendar year fit in weekly score records without double counting',()=>{
 const weekly=Object.create(null);
 for(let offset=0;offset<365;offset++){
  const key=addDays('2027-01-01',offset),week=weekStart(key);
  weekly[week]=(weekly[week]||0)+GOALS_PER_DAY;
 }
 assert.equal(Object.keys(weekly).length,53); // partial weeks at either end of year
 assert.equal(sumWeeklyScores(Object.entries(weekly).map(([week,points])=>({week,uid:'a',points}))).a,1825);
 assert.equal(MAX_POINTS,35);
});

import {createWeekScoreFeed} from '../core.js';
test('current-week leaderboard subscription stays on current week while historical check-ins are edited',()=>{
 const subscriptions=[],visible=[];
 const feed=createWeekScoreFeed((week,receive,failed)=>{
  const sub={week,receive,failed,closed:false};subscriptions.push(sub);return ()=>{sub.closed=true};
 },value=>visible.push(value));
 feed.open('2027-01-06');assert.equal(subscriptions[0].week,'2027-01-04');
 subscriptions[0].receive({me:10,friend:15});
 // Selected tracker date can be in a previous week without changing the feed.
 const checkInDate='2026-12-31',selectedWeek=weekStart(checkInDate);
 const historicalScores={me:20};
 assert.equal(selectedWeek,'2026-12-28');
 feed.open('2027-01-06');assert.equal(subscriptions.length,1);
 historicalScores.me++;
 assert.equal(feed.value.scores.me,10);
 subscriptions[0].receive({me:11,friend:15});
 assert.equal(feed.value.scores.me,11);
 assert.equal(visible.at(-1).week,'2027-01-04');
});
test('board switches at Monday rollover and ignores stale reads from old subscription',()=>{
 const subscriptions=[];
 const feed=createWeekScoreFeed((week,receive,failed)=>{
  const sub={week,receive,failed,closed:false};subscriptions.push(sub);return ()=>{sub.closed=true};
 });
 feed.open('2027-01-03');subscriptions[0].receive({me:30});
 feed.open('2027-01-04');
 assert.equal(subscriptions[0].closed,true);
 assert.equal(feed.value.week,'2027-01-04');assert.equal(feed.value.loaded,false);
 subscriptions[0].receive({me:35});assert.equal(feed.value.loaded,false);
 subscriptions[1].receive({me:1});assert.equal(feed.value.scores.me,1);
 feed.reset();assert.equal(subscriptions[1].closed,true);
 subscriptions[1].receive({me:2});assert.equal(feed.value.week,null);
});
test('current-week board can retry a failed read without disturbing other scoring',()=>{
 const subscriptions=[];
 const feed=createWeekScoreFeed((week,receive,failed)=>{
  subscriptions.push({receive,failed});return ()=>{};
 });
 feed.open('2027-01-05');subscriptions[0].failed(new Error('permission-denied'));
 assert.equal(feed.value.loaded,false);assert.ok(feed.value.error);
 feed.open('2027-01-05');assert.equal(subscriptions.length,1);
 feed.open('2027-01-05',{retry:true});assert.equal(subscriptions.length,2);
 assert.equal(feed.value.error,null);subscriptions[1].receive({me:4});assert.equal(feed.value.scores.me,4);
});

test('leaderboard can browse past weeks independently and defaults to current on re-entry',()=>{
 const subs=[],feed=createWeekScoreFeed((week,receive)=>{subs.push(week);receive({me:week==='2027-01-04'?12:30});return ()=>{}});
 const current='2027-01-06',trackerDate='2026-12-22';
 feed.open(current);assert.equal(feed.value.week,'2027-01-04');assert.equal(feed.value.scores.me,12);
 feed.open(addDays(feed.value.week,-7));assert.equal(feed.value.week,'2026-12-28');assert.equal(feed.value.scores.me,30);
 assert.equal(trackerDate,'2026-12-22');
 // Tab entry invokes the feed with today's date, not the tracker's selection.
 feed.open(current);assert.equal(feed.value.week,'2027-01-04');assert.equal(feed.value.scores.me,12);
 assert.deepEqual(subs,['2027-01-04','2026-12-28','2027-01-04']);
});

import {updateViewportMode} from '../core.js';
test('only the visible Check-in screen locks the viewport; leaderboard and signed-out pages scroll',()=>{
 let resets=0;const classes=new Set(),root={classList:{contains:name=>classes.has(name),toggle:(name,on)=>on?classes.add(name):classes.delete(name)}};
 const reset=()=>resets++;
 assert.equal(updateViewportMode(root,false,'tracker',reset),false);assert.equal(resets,0);
 assert.equal(updateViewportMode(root,true,'tracker',reset),true);assert.ok(classes.has('checkin-active'));assert.equal(resets,1);
 assert.equal(updateViewportMode(root,true,'tracker',reset),true);assert.equal(resets,1);
 assert.equal(updateViewportMode(root,true,'leaderboard',reset),false);assert.ok(!classes.has('checkin-active'));assert.equal(resets,2);
 assert.equal(updateViewportMode(root,true,'tracker',reset),true);assert.equal(resets,3);
 assert.equal(updateViewportMode(root,false,'tracker',reset),false);assert.equal(resets,4);
});


import {FIREBASE_CONFIG} from '../firebase-config.js';
test('production and development use separate registered Firebase projects',()=>{
 for(const env of ['production','development']){
  const cfg=FIREBASE_CONFIG[env];assert.ok(cfg?.projectId&&cfg.apiKey&&cfg.appId);assert.equal(cfg.authDomain,cfg.projectId+'.firebaseapp.com');
 }
 assert.notEqual(FIREBASE_CONFIG.production.projectId,FIREBASE_CONFIG.development.projectId);
 assert.notEqual(FIREBASE_CONFIG.production.appId,FIREBASE_CONFIG.development.appId);
});

import {competitorDisplayNames,firstName} from '../core.js';
test('unique first names are shown alone; duplicate first names get last initials across the whole roster',()=>{
 const profiles=[{id:'a',name:'Alex Rivera'},{id:'b',name:'Jordan Kim'},{id:'c',name:'Casey Lee'},{id:'d',name:'Alex Morgan'},{id:'e',name:'  tAYLOR   Ann   Park '},{id:'f',name:'Taylor Xu'}];
 const names=competitorDisplayNames(profiles);
 assert.deepEqual([...names.values()],['Alex R.','Jordan','Casey','Alex M.','tAYLOR P.','Taylor X.']);
 const weekly=rankProfiles(profiles,{a:25,b:20,c:15,d:0});
 const allTime=rankProfiles(profiles,{a:25,d:123},Number.MAX_SAFE_INTEGER);
 assert.equal(names.get(weekly[0].id),'Alex R.');
 assert.equal(names.get(allTime[0].id),'Alex M.');
 assert.equal(profiles[0].name,'Alex Rivera');
});
test('name labels update for new, renamed, suspended and restored competitors',()=>{
 const a={id:'a',name:'Justin West'},b={id:'b',name:'Justin Smith'};
 assert.equal(competitorDisplayNames([a]).get('a'),'Justin');
 assert.equal(competitorDisplayNames([a,b]).get('a'),'Justin W.');
 assert.equal(competitorDisplayNames(activeProfiles([a,{...b,active:false}])).get('a'),'Justin');
 assert.equal(competitorDisplayNames([a,{...b,active:true}]).get('b'),'Justin S.');
 assert.equal(competitorDisplayNames([a,{...b,name:'Jake Smith'}]).get('a'),'Justin');
});
test('single names, same last initials, whitespace and case-normalized Unicode names are safe',()=>{
 const names=competitorDisplayNames([{id:'a',name:'Sam'},{id:'b',name:' sam  Smith '},{id:'c',name:'Sam Scott'},{id:'d',name:'Émilie Martin'},{id:'e',name:'E\u0301milie Chen'}]);
 assert.equal(names.get('a'),'Sam');
 assert.equal(names.get('b'),'sam S.');
 assert.equal(names.get('c'),'Sam S.');
 assert.equal(names.get('d'),'Émilie M.');
 assert.equal(names.get('e'),'E\u0301milie C.');
 assert.equal(firstName('   '),'Competitor');
});

import {CHALLENGE_START,CHALLENGE_END,FIRST_CHALLENGE_WEEK,LAST_CHALLENGE_WEEK,CHALLENGE_MAX_POINTS,isChallengeDay,isChallengeWeek,challengeDay,challengeWeek,challengeWeekLabel,latestChallengeDay,challengeWeekMax,canCheckIn,challengeWeekPoints,challengeScore,eligibleChallengePoints,sumChallengeScores} from '../core.js';
test('date selection is restricted to 2027, including the first and last partial week',()=>{
 assert.equal(challengeDay('2026-12-31'),CHALLENGE_START);
 assert.equal(challengeDay('2028-01-01'),CHALLENGE_END);
 assert.equal(challengeWeek('2026-12-20'),FIRST_CHALLENGE_WEEK);
 assert.equal(challengeWeek('2028-01-02'),LAST_CHALLENGE_WEEK);
 for(const day of ['2026-12-31','2028-01-01','2027-02-30','2027-13-01','bad'])assert.equal(isChallengeDay(day),false);
 assert.equal(isChallengeDay('2027-01-01'),true);assert.equal(isChallengeDay('2027-12-31'),true);
 assert.equal(isChallengeWeek('2026-12-21'),false);assert.equal(isChallengeWeek('2028-01-03'),false);
 assert.equal(isChallengeWeek('2027-01-02'),false);assert.equal(isChallengeWeek('2027-03-32'),false);
 assert.equal(latestChallengeDay('2027-12-31'),CHALLENGE_END);
 assert.equal(latestChallengeDay('2028-01-02'),CHALLENGE_END);
 assert.match(challengeWeekLabel(FIRST_CHALLENGE_WEEK),/^Jan 1.*Jan 3, 2027$/);
 assert.match(challengeWeekLabel(LAST_CHALLENGE_WEEK),/^Dec 27.*Dec 31, 2027$/);
});
test('check-in writes reject out-of-season, future and invalid indexes',()=>{
 const start=FIRST_CHALLENGE_WEEK,end=LAST_CHALLENGE_WEEK;
 for(let i=0;i<20;i++)assert.equal(canCheckIn(start,i,'2027-01-01'),false);
 for(let i=20;i<25;i++)assert.equal(canCheckIn(start,i,'2027-01-01'),true);
 for(let i=25;i<35;i++)assert.equal(canCheckIn(start,i,'2027-01-01'),false);
 for(let i=25;i<35;i++)assert.equal(canCheckIn(end,i,'2028-01-02'),false);
 for(let i=0;i<25;i++)assert.equal(canCheckIn(end,i,'2027-12-31'),true);
 for(const i of [-1,35,1.5,NaN,'1'])assert.equal(canCheckIn(start,i,'2027-01-03'),false);
 assert.equal(canCheckIn('2026-12-21',1,'2027-01-01'),false);
 assert.equal(canCheckIn('2028-01-03',1,'2028-01-05'),false);
 assert.equal(canCheckIn(start,20,'2026-12-31'),false);
});
test('partial-week points are masked without changing any stored check-ins',()=>{
 const checks=Array(35).fill(true),copy=[...checks];
 assert.equal(challengeWeekMax(FIRST_CHALLENGE_WEEK),15);
 assert.equal(challengeWeekMax('2027-01-04'),35);
 assert.equal(challengeWeekMax(LAST_CHALLENGE_WEEK),25);
 assert.equal(challengeWeekMax('2026-12-21'),0);
 assert.deepEqual(challengeScore(FIRST_CHALLENGE_WEEK,checks),{points:15,season:2027});
 assert.deepEqual(challengeScore(LAST_CHALLENGE_WEEK,checks),{points:25,season:2027});
 assert.deepEqual(challengeScore('2027-01-04',checks),{points:35});
 assert.deepEqual(checks,copy);
 const legacy=upgradeChecks(Array(28).fill(true));
 assert.equal(challengeWeekPoints(FIRST_CHALLENGE_WEEK,legacy),12);
 assert.equal(challengeWeekPoints(LAST_CHALLENGE_WEEK,legacy),20);
 assert.equal(points(legacy),28);
});
test('year totals include only valid 2027 weeks and verified boundary-week scores',()=>{
 const records=[{week:'2026-12-21',uid:'a',points:35},{week:FIRST_CHALLENGE_WEEK,uid:'a',points:12},{week:FIRST_CHALLENGE_WEEK,uid:'a',points:7,season:2027},{week:'2027-01-04',uid:'a',points:35},{week:LAST_CHALLENGE_WEEK,uid:'a',points:25,season:2027},{week:'2028-01-03',uid:'a',points:35},{week:'2027-01-05',uid:'a',points:35}];
 assert.equal(eligibleChallengePoints(FIRST_CHALLENGE_WEEK,{points:10}),null);
 assert.equal(eligibleChallengePoints(FIRST_CHALLENGE_WEEK,{points:16,season:2027}),null);
 assert.equal(eligibleChallengePoints(LAST_CHALLENGE_WEEK,{points:26,season:2027}),null);
 assert.equal(eligibleChallengePoints(FIRST_CHALLENGE_WEEK,{points:5,season:2027}),5);
 assert.equal(sumChallengeScores(records).a,67);
 const all=[];
 for(let w=FIRST_CHALLENGE_WEEK;w<=LAST_CHALLENGE_WEEK;w=addDays(w,7))all.push({week:w,uid:'a',...challengeScore(w,Array(35).fill(true))});
 assert.equal(all.length,53);
 assert.equal(CHALLENGE_MAX_POINTS,1825);
 assert.equal(sumChallengeScores(all).a,CHALLENGE_MAX_POINTS);
});
import {readFileSync} from 'node:fs';
test('Firestore allowed Monday keys exactly match all 53 challenge weeks',()=>{
 const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 const valid=rules.match(/function validWeek\(week\)\s*\{\s*return week in \[([\s\S]*?)\]/);
 assert.ok(valid);
 const keys=Array.from(valid[1].matchAll(/'([0-9-]+)'/g),m=>m[1]);
 const expected=[];for(let w=FIRST_CHALLENGE_WEEK;w<=LAST_CHALLENGE_WEEK;w=addDays(w,7))expected.push(w);
 assert.deepEqual(keys,expected);
 assert.ok(keys.every(isChallengeWeek));
 assert.match(rules,/firstWeek\(week\) \? 15 : lastWeek\(week\) \? 25 : 35/);
 assert.match(rules,/frozenOutsideDates\(week,uid,request.resource.data.checks\)/);
 assert.match(rules,/d.season == 2027/);
});

import {DEFAULT_GOAL_SETTINGS,GOAL_LABELS,validGoalSettings,normalizeGoalSettings,parseGoalSettings,goalDescriptions} from '../core.js';
test('existing and new accounts default to the original five targets without a prescribed water amount',()=>{
 const defaults=normalizeGoalSettings(null);
 assert.deepEqual(defaults,{steps:10000,workoutMinutes:40,diet:'Follow your personal diet',sleepHours:7,waterOz:null});
 assert.deepEqual(goalDescriptions(defaults),['10,000 steps','40 minutes','Follow your personal diet','At least 7 hours','Meet your water goal']);
 defaults.steps=1;assert.equal(DEFAULT_GOAL_SETTINGS.steps,10000);
 assert.deepEqual(GOAL_LABELS,['Steps','Workout','Diet','Sleep','Water']);
});
test('custom numeric goals and diet description parse and format independently per profile',()=>{
 const a=parseGoalSettings({steps:'12500',workoutMinutes:'55',diet:'  Follow my meal plan  ',sleepHours:'7.5',waterOz:'64.5'});
 const b=parseGoalSettings({steps:'8000',workoutMinutes:'35',diet:'My own diet goal',sleepHours:'8',waterOz:''});
 assert.deepEqual(a,{steps:12500,workoutMinutes:55,diet:'Follow my meal plan',sleepHours:7.5,waterOz:64.5});
 assert.deepEqual(goalDescriptions(a),['12,500 steps','55 minutes','Follow my meal plan','At least 7.5 hours','64.5 fl oz']);
 assert.deepEqual(goalDescriptions(b),['8,000 steps','35 minutes','My own diet goal','At least 8 hours','Meet your water goal']);
 assert.deepEqual(normalizeGoalSettings(a),a);
});
test('malformed, negative, zero, oversized and nonfinite targets are rejected',()=>{
 const base={...DEFAULT_GOAL_SETTINGS,waterOz:64};
 for(const invalid of [{steps:0},{steps:1.5},{steps:1000001},{workoutMinutes:-1},{workoutMinutes:1441},{sleepHours:0},{sleepHours:25},{sleepHours:NaN},{waterOz:0},{waterOz:Infinity},{waterOz:-1},{diet:'  '},{diet:'a'.repeat(121)},{extra:true},{steps:'10000'}]){
  assert.equal(validGoalSettings({...base,...invalid}),false);
 }
 assert.equal(parseGoalSettings({...base,steps:''}),null);
 assert.equal(parseGoalSettings({...base,steps:'not a number'}),null);
 assert.equal(parseGoalSettings({...base,diet:'  '}),null);
 assert.deepEqual(normalizeGoalSettings({steps:0}),DEFAULT_GOAL_SETTINGS);
 assert.equal(validGoalSettings({...base,waterOz:null}),true);
 assert.equal(validGoalSettings(base),true);
});
test('changing targets does not change checkbox counts, valid calendar dates, or score caps',()=>{
 const checks=blankWeek();
 checks[20]=checks[21]=checks[24]=true;
 const previous=challengeScore(FIRST_CHALLENGE_WEEK,checks);
 const settings=parseGoalSettings({steps:'12000',workoutMinutes:'45',diet:'My diet',sleepHours:'8',waterOz:'80'});
 assert.equal(goalDescriptions(settings).length,GOALS_PER_DAY);
 assert.equal(points(checks),3);
 assert.deepEqual(challengeScore(FIRST_CHALLENGE_WEEK,checks),previous);
 assert.equal(challengeWeekMax(FIRST_CHALLENGE_WEEK),15);
 assert.equal(MAX_POINTS,35);
 assert.equal(CHALLENGE_MAX_POINTS,1825);
});
test('Firestore goal documents permit only explicit active-member sharing and owner writes',()=>{
 const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 const block=rules.match(/match \/goalSettings\/\{uid\} \{([\s\S]*?)\n  \}/);
 assert.ok(block);
 assert.match(block[1],/allow get: if owner\(uid\) \|\| \(member\(\)/);
 assert.match(block[1],/resource\.data\.shareGoals == true/);
 assert.match(block[1],/get\(\/databases\/\$\(database\)\/documents\/members\/\$\(uid\)\)\.data\.active == true/);
 assert.match(block[1],/allow list: if false/);
 assert.match(block[1],/allow create, update: if owner\(uid\) && validGoalSettings\(request.resource.data\)/);
 assert.match(rules,/d\.keys\(\)\.hasOnly\(\['steps','workoutMinutes','diet','sleepHours','waterOz','shareGoals'\]\)/);
 assert.match(rules,/d\.diet\.size\(\) <= 120/);
});


import {readGoalPreferences,sharedGoalSettings,goalPreferenceRecord} from '../core.js';
test('old and missing goal documents stay private while retaining existing targets',()=>{
 const saved={...DEFAULT_GOAL_SETTINGS,steps:11111,diet:'Personal meal plan',waterOz:73};
 assert.deepEqual(readGoalPreferences(saved),{settings:saved,shareGoals:false});
 assert.deepEqual(readGoalPreferences(null),{settings:DEFAULT_GOAL_SETTINGS,shareGoals:false});
 assert.equal(sharedGoalSettings(saved),null);
 assert.equal(sharedGoalSettings(null),null);
 assert.equal(sharedGoalSettings({...saved,shareGoals:false}),null);
});
test('sharing requires explicit boolean consent and valid complete targets',()=>{
 const saved={...DEFAULT_GOAL_SETTINGS,steps:12000,waterOz:65};
 const shared=goalPreferenceRecord(saved,true);
 assert.deepEqual(readGoalPreferences(shared),{settings:saved,shareGoals:true});
 assert.deepEqual(sharedGoalSettings(shared),saved);
 assert.equal(sharedGoalSettings({...shared,shareGoals:'true'}),null);
 assert.equal(sharedGoalSettings({...shared,steps:0}),null);
 assert.equal(sharedGoalSettings({shareGoals:true}),null);
 assert.equal(goalPreferenceRecord(saved,'true'),null);
 assert.equal(goalPreferenceRecord({...saved,other:'private'},true),null);
 assert.deepEqual(goalPreferenceRecord(saved,false),{...saved,shareGoals:false});
 assert.equal(sharedGoalSettings(goalPreferenceRecord(saved,false)),null);
});
test('both leaderboards open the same profile modal and never list goal documents',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const cloud=readFileSync(new URL('../cloud.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(app,/competitorButton\('podium-card/);
 assert.match(app,/competitorButton\('rank-row',/);
 assert.match(app,/competitorButton\('rank-row alltime-row',/);
 assert.match(html,/id="competitor-profile" aria-labelledby="competitor-name"/);
 assert.match(html,/id="share-goals" type="checkbox"/);
 assert.doesNotMatch(html,/id="share-goals"[^>]*checked/);
 assert.match(cloud,/competitorGoals:\(uid,handler,error\)=>onSnapshot\(goalRef\(uid\)/);
 assert.doesNotMatch(cloud,/collection\(db,'goalSettings'\)/);
 assert.match(cloud,/s\.metadata\.fromCache\|\|s\.metadata\.hasPendingWrites\?null/);
});
