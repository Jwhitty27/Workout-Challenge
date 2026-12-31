import test from 'node:test';
import assert from 'node:assert/strict';
import {blankWeek,points,weekStart,addDays,weekLabel,dateKey,rankProfiles,isValidWeek} from '../core.js';
import {environment} from '../firebase-config.js';
test('four goals per day and maximum 28 weekly points',()=>{let c=blankWeek();assert.equal(points(c),0);for(let i=0;i<4;i++)c[i]=true;assert.equal(points(c),4);c.fill(true);assert.equal(points(c),28);assert.equal(isValidWeek(c),true);assert.equal(isValidWeek([...c,true]),false)});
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
test('daily view maps the selected date to its four goals across week boundaries',()=>{
 assert.equal(dayIndex('2026-12-28','2026-12-28'),0);
 assert.equal(dayIndex('2026-12-28','2027-01-03'),6);
 assert.equal(dayIndex('2026-12-28','2027-01-04'),-1);
 assert.equal(latestSelectableDay('2026-12-31'),'2027-01-03');
 assert.equal(dayLabel('2026-12-31'),'Thursday, Dec 31');
 const checks=blankWeek();checks[dayIndex('2026-12-28','2026-12-31')*4+1]=true;
 assert.equal(points(checks.slice(12,16)),1);assert.equal(points(checks),1);
});
