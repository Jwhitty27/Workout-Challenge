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
