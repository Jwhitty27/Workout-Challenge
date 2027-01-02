import {DAYS,GOALS_PER_DAY,blankWeek,points,dateKey,addDays,weekStart,rankProfiles,isValidWeek,activeProfiles,normalizeInvite,validInvite,generateInvite,dayLabel,dayIndex,upgradeChecks,createWeekScoreFeed,updateViewportMode,firstName,competitorDisplayNames,CHALLENGE_START,CHALLENGE_END,FIRST_CHALLENGE_WEEK,CHALLENGE_MAX_POINTS,challengeDay,challengeWeek,challengeWeekLabel,isChallengeDay,isChallengeWeek,latestChallengeDay,challengeWeekMax,challengeWeekPoints,canCheckIn,challengeScore,sumChallengeScores,isBoundaryWeek,DEFAULT_GOAL_SETTINGS,GOAL_LABELS,normalizeGoalSettings,parseGoalSettings,goalDescriptions,readGoalPreferences,sharedGoalSettings,goalPreferenceRecord} from './core.js?v=0.4.7';
import {FIREBASE_CONFIG,environment} from './firebase-config.js?v=0.4.7';
const $=id=>document.getElementById(id);
const show=(id,visible=true)=>$(id).hidden=!visible;
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
const env=environment(),isDev=env==='development';
const state={week:challengeWeek(),day:challengeDay(),checks:blankWeek(),profiles:[],goals:normalizeGoalSettings(null),shareGoals:false,goalsLoaded:false,goalsError:'',goalsSaving:false,scores:{},allTimeScores:{},allTimeLoaded:false,allTimeListening:false,allTimeError:'',user:null,admin:false,cloud:null,demo:false,ready:false,busy:false,page:'tracker',lastToday:dateKey(),authEpoch:0,weekEpoch:0,profileLoaded:false,scoreLoaded:false,entryLoaded:false,unsubs:[],weekUnsubs:[]};
let competitorId=null,competitorEpoch=0,competitorUnsub=null,competitorTrigger=null;
let signup=false,pendingAvatar='',profileBusy=false,organizerBusy=false,organizerCode='',organizerEpoch=0,goalDraftDirty=false;
const safeAvatar=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const status=(s,error=false)=>{$('sync').textContent=s;$('sync').classList.toggle('error',error)};
const msg=(id,s,error=false)=>{$(id).textContent=s;$(id).classList.toggle('error',error)};
// Only the check-in view is viewport-locked. Auth, settings and the
// potentially long leaderboards retain their normal scrolling behavior.
function syncViewportMode(){
 updateViewportMode(document.documentElement,!$('app').hidden,state.page,()=>window.scrollTo(0,0));
}
const displayScreen=id=>{for(const k of ['setup','auth','app'])show(k,k===id);show('settings-btn',id==='app');syncViewportMode()};
const unsubscribe=list=>{list.forEach(f=>f());list.length=0};
// Keep the board on its own week score feed, independent of the tracker.
// A failed board read must not block check-ins.
const boardFeed=createWeekScoreFeed((week,receive,failed)=>{
 if(state.demo){receive(demoScoresForWeek(week));return ()=>{}}
 return state.cloud.scores(week,receive,error=>{console.error(error);failed(error)});
},()=>{renderNavigation();renderLeaderboard()});
function avatar(p,label=firstName(p?.name)){if(p?.avatar&&p.avatar.length<=100000&&safeAvatar.test(p.avatar)){const n=el('img','avatar');n.src=p.avatar;n.alt='';return n}return el('span','avatar',label.split(/\s+/).filter(Boolean).slice(0,2).map(x=>Array.from(x)[0]).join('').toUpperCase())}
function activeDisplayNames(){return competitorDisplayNames(activeProfiles(state.profiles))}
function currentProfile(){return state.profiles.find(p=>p.id===state.user?.uid)||{name:state.user?.displayName||'Competitor',avatar:''}}
function rankList(){return rankProfiles(activeProfiles(state.profiles),state.scores,challengeWeekMax(state.week))}
function render(){
 const today=dateKey();
 renderNavigation(today);
 const name=activeDisplayNames().get(state.user?.uid)||firstName(currentProfile().name);$('welcome').textContent='Hi, '+name;
 const total=challengeWeekPoints(state.week,state.checks),max=challengeWeekMax(state.week);$('score').textContent=state.entryLoaded?total:'—';
 $('weekly-max').textContent='/ '+max;
 $('progress-fill').style.width=(max?total/max*100:0)+'%';
 $('completion-text').textContent=state.entryLoaded&&max?Math.round(total/max*100)+'%':'—';
 $('progress-fill').parentElement.setAttribute('aria-valuemax',max);
 $('progress-fill').parentElement.setAttribute('aria-valuenow',total);
 const ranking=rankList(),myRank=ranking.find(p=>p.id===state.user?.uid);
 $('rank').textContent=state.scoreLoaded&&state.profileLoaded&&myRank?'#'+myRank.rank:'—';
 $('rank-detail').textContent=state.profileLoaded?ranking.length+' competitor'+(ranking.length===1?'':'s'):'Loading competitors…';
 renderTracker(today);renderLeaderboard();renderAllTime();
}
function renderNavigation(today=dateKey()){
 const daily=state.page==='tracker', currentWeek=challengeWeek(today), boardWeek=boardFeed.value.week||currentWeek;
 $('week-label').textContent=daily?dayLabel(state.day):challengeWeekLabel(boardWeek);
 $('period-detail').textContent=daily?challengeWeekLabel(state.week):'Weekly standings';
 $('prev').setAttribute('aria-label',daily?'Previous day':'Previous week');
 $('next').setAttribute('aria-label',daily?'Next day':'Next week');
 $('prev').disabled=state.busy||(daily?state.day<=CHALLENGE_START:boardWeek<=FIRST_CHALLENGE_WEEK);
 $('next').disabled=state.busy||(daily?state.day>=latestChallengeDay(today):boardWeek>=currentWeek);
 $('current').textContent=daily?(today<CHALLENGE_START?'Start day':today>CHALLENGE_END?'Last day':'Today'):'This week';
 $('current').disabled=state.busy||(daily?state.day===challengeDay(today):boardWeek===currentWeek);
}
function renderTracker(today){
 const index=dayIndex(state.week,state.day);
 if(index<0||!isChallengeDay(state.day)){state.day=challengeDay(state.week);return render()}
 const strip=$('week-strip');strip.replaceChildren();
 for(let d=0;d<7;d++){
  const date=addDays(state.week,d),eligible=isChallengeDay(date),count=eligible?points(state.checks.slice(d*GOALS_PER_DAY,(d+1)*GOALS_PER_DAY)):0;
  const selected=date===state.day,button=el('button','week-day'+(selected?' selected':'')+(date===today?' is-today':'')+(!eligible||date>today?' future':''));
  button.type='button';button.disabled=state.busy||!eligible;button.setAttribute('aria-label',dayLabel(date)+(eligible?', '+count+' of '+GOALS_PER_DAY+' points':', outside the 2027 challenge'));button.setAttribute('aria-pressed',String(selected));
  button.append(el('span','day-abbr',DAYS[d]),el('strong','day-number',String(Number(date.slice(8)))),el('span','day-tally',eligible&&state.entryLoaded?count+'/'+GOALS_PER_DAY:'—'));
  button.addEventListener('click',()=>chooseDate(date));strip.append(button)
 }
 const future=state.day>today, count=points(state.checks.slice(index*GOALS_PER_DAY,(index+1)*GOALS_PER_DAY));
 $('daily-points').textContent=state.entryLoaded?count+' / '+GOALS_PER_DAY:'— / '+GOALS_PER_DAY;
 $('selected-day-note').textContent=state.goalsError?'Personal goals unavailable; check Settings.':!state.goalsLoaded?'Loading your daily goals…':future?'Check-ins unlock on this day.':'Complete each goal for one point.';
 const descriptions=goalDescriptions(state.goals);
 const checklist=$('day-checklist');checklist.replaceChildren();
 for(let g=0;g<GOALS_PER_DAY;g++){
  const i=index*GOALS_PER_DAY+g,checked=state.checks[i]===true;
  const label=el('label','goal-row'+(checked?' complete':'')+(future?' locked':''));
  const content=el('span','goal-content');content.append(el('strong','goal-title',GOAL_LABELS[g]),el('span','goal-target',descriptions[g]));
  const input=document.createElement('input');input.type='checkbox';input.checked=checked;input.disabled=!state.ready||state.busy||!state.entryLoaded||(!state.goalsLoaded&&!state.goalsError)||!canCheckIn(state.week,i,today);
  input.setAttribute('aria-label',GOAL_LABELS[g]+': '+descriptions[g]+' on '+state.day);
  input.addEventListener('change',()=>toggle(i,input.checked));label.append(content,input);checklist.append(label)
 }
}
function renderLeaderboard(){
 renderCompetitorSummary();
 $('podium').replaceChildren();$('ranking-list').replaceChildren();
 const board=boardFeed.value,week=board.week||challengeWeek(),max=challengeWeekMax(week);
 $('leaderboard-subtitle').textContent=(week===challengeWeek()?'Current week · ':'Live scores · ')+challengeWeekLabel(week);
 if(board.error){msg('leaderboard-status','Could not load this week’s scores. Select the week again to retry.',true);return}
 if(!state.profileLoaded||!board.loaded){msg('leaderboard-status','Loading scores…');return}
 const ranking=rankProfiles(activeProfiles(state.profiles),board.scores,max),names=activeDisplayNames();
 if(!ranking.length){msg('leaderboard-status','No competitors have joined yet.');return}
 msg('leaderboard-status','');
 const top=ranking.slice(0,3),podiumOrder=top.length===3?[top[1],top[0],top[2]]:top;
 $('podium').dataset.count=top.length;
 for(const p of podiumOrder){
  const card=competitorButton('podium-card'+(p.rank===1?' first':''),p,names.get(p.id));card.dataset.rank=p.rank;
  const identity=el('span','podium-identity'),name=el('strong','podium-name',names.get(p.id));
  if(p.id===state.user?.uid)name.append(el('span','you','You'));
  identity.append(avatar(p,names.get(p.id)),name);
  const base=el('span','podium-base'),score=el('span','podium-points');score.append(el('strong','',String(p.points)),el('span','',' / '+max));
  base.append(el('span','rank-number','#'+p.rank),score);card.append(identity,base);$('podium').append(card)
 }
 for(const p of ranking.slice(3)){
  const row=competitorButton('rank-row',p,names.get(p.id)),name=el('strong','name',names.get(p.id));if(p.id===state.user?.uid)name.append(el('span','you',' · You'));
  const score=el('span','points');score.append(el('strong','',String(p.points)),el('span','',' / '+max));
  row.append(el('span','rank-number','#'+p.rank),avatar(p,names.get(p.id)),name,score);$('ranking-list').append(row)
 }
}
function renderAllTime(){
 renderCompetitorSummary();
 const list=$('alltime-list');list.replaceChildren();
 if(state.allTimeError){msg('alltime-status',state.allTimeError,true);return}
 if(!state.allTimeLoaded||!state.profileLoaded){msg('alltime-status','Loading all-time scores…');return}
 const ranking=rankProfiles(activeProfiles(state.profiles),state.allTimeScores,CHALLENGE_MAX_POINTS),names=activeDisplayNames();
 if(!ranking.length){msg('alltime-status','No competitors have joined yet.');return}
 msg('alltime-status','');
 for(const p of ranking){
  const row=competitorButton('rank-row alltime-row',p,names.get(p.id)),name=el('strong','name',names.get(p.id)),score=el('span','points');
  row.dataset.rank=p.rank;if(p.id===state.user?.uid)name.append(el('span','you',' · You'));
  score.append(el('strong','',p.points.toLocaleString('en-US')),el('span','',' pts'));
  row.append(el('span','rank-number','#'+p.rank),avatar(p,names.get(p.id)),name,score);list.append(row)
 }
}
function competitorButton(cls,p,name){
 const button=el('button',cls+' competitor-button');button.type='button';
 button.dataset.competitor=p.id;button.setAttribute('aria-label','View '+name+'’s profile');button.setAttribute('aria-haspopup','dialog');
 button.addEventListener('click',()=>openCompetitor(p.id,button));return button;
}
function renderCompetitorSummary(){
 if(!competitorId||!$('competitor-profile').open)return;
 const p=activeProfiles(state.profiles).find(p=>p.id===competitorId);
 if(!p||!state.user){closeCompetitor();return}
 const name=activeDisplayNames().get(p.id);$('competitor-name').textContent=name;
 $('competitor-avatar').replaceChildren(avatar(p,name));show('competitor-self',p.id===state.user.uid);
 const board=boardFeed.value,week=board.week||challengeWeek(),max=challengeWeekMax(week);
 const weekly=rankProfiles([p],board.scores,max)[0].points;
 const alltime=rankProfiles([p],state.allTimeScores,CHALLENGE_MAX_POINTS)[0].points;
 $('competitor-weekly').textContent=board.loaded&&!board.error?weekly+' / '+max:'—';
 $('competitor-week-label').textContent=challengeWeekLabel(week);
 $('competitor-alltime').textContent=state.allTimeLoaded&&!state.allTimeError?alltime.toLocaleString('en-US'):'—';
}
function renderCompetitorGoals(settings,message=''){
 const goals=$('competitor-goals');goals.replaceChildren();show('competitor-goal-note',!!settings);
 msg('competitor-goal-status',message);
 if(!settings)return;
 const descriptions=goalDescriptions(settings);
 GOAL_LABELS.forEach((label,i)=>{
  const row=el('div','competitor-goal-row');
  row.append(el('span','competitor-goal-label',label),el('strong','competitor-goal-value',descriptions[i]));goals.append(row);
 });
}
function renderOwnCompetitorGoals(){
 if(competitorId!==state.user?.uid||!$('competitor-profile').open)return;
 if(!state.goalsLoaded){renderCompetitorGoals(null,state.goalsError||'Loading your daily goals…');return}
 renderCompetitorGoals(state.goals,state.shareGoals?'Shared with active competitors.':'Private · Only you can see these goals.');
}
function openCompetitor(uid,trigger){
 if(!state.user||!activeProfiles(state.profiles).some(p=>p.id===uid))return;
 closeCompetitor();competitorId=uid;competitorTrigger=trigger;
 const epoch=++competitorEpoch,authEpoch=state.authEpoch;
 const current=()=>epoch===competitorEpoch&&authEpoch===state.authEpoch&&competitorId===uid&&$('competitor-profile').open;
 renderCompetitorGoals(null,'Loading daily goals…');
 $('competitor-profile').showModal();renderCompetitorSummary();
 if(uid===state.user.uid){renderOwnCompetitorGoals();return}
 const privateMessage='This competitor has not shared their daily goals.';
 if(state.demo){const data=sharedGoalSettings(demoCompetitorGoals[uid]);renderCompetitorGoals(data,data?'':privateMessage);return}
 competitorUnsub=state.cloud.competitorGoals(uid,(data,cached)=>{
  if(!current())return;
  if(cached){renderCompetitorGoals(null,'Waiting for a secure connection…');return}
  const shared=sharedGoalSettings(data);renderCompetitorGoals(shared,shared?'':privateMessage);
 },error=>{
  if(!current())return;
  renderCompetitorGoals(null,error?.code==='permission-denied'?'Daily goals are private or unavailable.':'Could not load daily goals. Try reopening this profile.');
 });
}
function clearCompetitor(){
 competitorEpoch++;if(competitorUnsub)competitorUnsub();competitorUnsub=null;
 competitorId=null;renderCompetitorGoals(null);$('competitor-name').textContent='';$('competitor-avatar').replaceChildren();
 $('competitor-weekly').textContent='—';$('competitor-week-label').textContent='';$('competitor-alltime').textContent='—';show('competitor-self',false);
}
function closeCompetitor(){
 const trigger=competitorTrigger;competitorTrigger=null;clearCompetitor();
 if($('competitor-profile').open)$('competitor-profile').close();
 if(trigger?.isConnected)trigger.focus();
}
$('close-competitor').addEventListener('click',closeCompetitor);
$('competitor-profile').addEventListener('close',()=>{if(!$('competitor-profile').open&&competitorId)closeCompetitor()});
$('competitor-profile').addEventListener('cancel',e=>{e.preventDefault();closeCompetitor()});
function startAllTime(){
 if(state.demo||!state.user||state.allTimeListening)return;
 const epoch=state.authEpoch;state.allTimeListening=true;state.allTimeLoaded=false;state.allTimeError='';renderAllTime();
 state.unsubs.push(state.cloud.allScores((scores,cache)=>{
  if(epoch!==state.authEpoch)return;
  if(cache)return;
  state.allTimeScores=scores;state.allTimeLoaded=true;state.allTimeError='';renderAllTime()
 },e=>{
  if(epoch!==state.authEpoch)return;
  console.error(e);state.allTimeListening=false;state.allTimeLoaded=false;state.allTimeError='Could not load all-time scores. Check your connection or ask the organizer to publish the updated rules.';renderAllTime()
 }));
}
function setPage(page){
 state.page=page;
 for(const button of document.querySelectorAll('[data-page]')){let selected=button.dataset.page===page;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected))}
 show('tracker',page==='tracker');show('leaderboard',page==='leaderboard');syncViewportMode();renderNavigation();
 if(page==='leaderboard'){boardFeed.open(challengeDay(),{retry:true});renderLeaderboard();startAllTime()}
}
function listenError(error){
 console.error(error);state.ready=false;status('Sync error',true);msg('save-message','Could not load or save challenge data. Check your connection or access.',true);render();
}
function loadWeek(){
 unsubscribe(state.weekUnsubs);state.weekEpoch++;const epoch=state.weekEpoch;
 state.checks=blankWeek();state.scores={};state.entryLoaded=false;state.scoreLoaded=false;msg('save-message','');render();
 if(state.demo){loadDemoWeek();return}
 const cloud=state.cloud;if(!cloud||!state.user)return;
 state.weekUnsubs.push(cloud.entry(state.week,state.user.uid,(checks,cache)=>{
  if(epoch!==state.weekEpoch)return;
  if(!isValidWeek(checks)){listenError(Error('Invalid record'));return}
  state.checks=checks;state.entryLoaded=!cache;status(cache?'Connecting…':state.busy?'Saving…':'Synced');render();
 },e=>{if(epoch===state.weekEpoch)listenError(e)}));
 state.weekUnsubs.push(cloud.scores(state.week,scores=>{if(epoch!==state.weekEpoch)return;state.scores=scores;state.scoreLoaded=true;render()},e=>{if(epoch===state.weekEpoch)listenError(e)}));
}
function chooseDate(key){
 if(state.busy||!isChallengeDay(key)||key>latestChallengeDay())return;
 const week=weekStart(key);state.day=key;
 if(week!==state.week){state.week=week;loadWeek()}else{msg('save-message','');render()}
}
function chooseBoardWeek(key){
 if(state.busy||!isChallengeWeek(key)||key>challengeWeek())return;
 boardFeed.open(key,{retry:true});renderNavigation()
}
async function toggle(index,value){
 if(state.busy||!state.ready||!state.entryLoaded||(!state.goalsLoaded&&!state.goalsError)||!canCheckIn(state.week,index)||typeof value!=='boolean')return;
 state.busy=true;const epoch=state.weekEpoch,old=[...state.checks];state.checks[index]=value;status(state.demo?'Demo mode':'Saving…');render();
 try{
  if(state.demo){saveDemoWeek();state.scores[state.user.uid]=challengeWeekPoints(state.week,state.checks)}
  else {const checks=await state.cloud.check(state.week,index,value);if(epoch!==state.weekEpoch)return;state.checks=checks}
  if(epoch===state.weekEpoch){msg('save-message',state.demo?'Saved locally in demo mode.':'Changes saved.');status(state.demo?'Demo mode':'Synced')}
 }catch(e){console.error(e);if(epoch===state.weekEpoch){state.checks=old;msg('save-message',isBoundaryWeek(state.week)?'Could not save. Check your connection and ask the organizer to publish the 2027 Firestore rules.':'Could not save. Your previous score is unchanged; try again when connected.',true);status('Save failed',true)}}
 finally{if(epoch===state.weekEpoch){state.busy=false;render()}}
}
function cleanSession(){closeCompetitor();boardFeed.reset();unsubscribe(state.unsubs);unsubscribe(state.weekUnsubs);state.weekEpoch++;state.ready=false;state.busy=false;state.user=null;state.admin=false;organizerEpoch++;organizerCode='';state.checks=blankWeek();state.profiles=[];state.goals=normalizeGoalSettings(null);state.shareGoals=false;state.goalsLoaded=false;state.goalsError='';state.goalsSaving=false;goalDraftDirty=false;state.scores={};state.allTimeScores={};state.allTimeLoaded=false;state.allTimeListening=false;state.allTimeError='';state.profileLoaded=false;state.scoreLoaded=false;state.entryLoaded=false;if($('settings').open)$('settings').close()}
function setAuthForms(mode,message){
 displayScreen('auth');show('auth-form',mode==='form');show('verify-actions',mode==='verify');show('invite-actions',['invite','join','blocked','checking'].includes(mode));show('join-form',mode==='join');$('auth-title').textContent=mode==='verify'?'Verify your email':mode==='join'?'Join the challenge':mode==='blocked'?'Access suspended':mode==='invite'?'Access unavailable':mode==='checking'?'Checking access':signup?'Create an account':'Sign in';msg('auth-status',message);
}
async function authChanged(user){
 const epoch=++state.authEpoch;cleanSession();status('');
 if(!user){setAuthForms('form','Sign in to track your weekly progress.');return}
 if(!user.emailVerified){setAuthForms('verify','Check your inbox for the verification link, then return here.');return}
 setAuthForms('checking','Checking your invitation…');
 try{
  const access=await state.cloud.access(user);if(epoch!==state.authEpoch)return;
  if(access.suspended){setAuthForms('blocked','Your challenge access has been suspended. Ask the organizer to restore it.');return}
  if(!access.active){setAuthForms('join','Enter the invitation code from your organizer. Your email is visible only to organizers managing challenge access.');return}
  await state.cloud.ensureProfile(user);if(epoch!==state.authEpoch)return;
  state.user=user;state.admin=access.admin;state.ready=true;state.week=challengeWeek();state.day=challengeDay();state.lastToday=dateKey();displayScreen('app');status('Connecting…');
  state.unsubs.push(state.cloud.watchMember(user.uid,active=>{if(epoch===state.authEpoch&&!active)authChanged(user)},e=>{if(epoch===state.authEpoch)listenError(e)}));
  state.unsubs.push(state.cloud.profiles(profiles=>{if(epoch!==state.authEpoch)return;state.profiles=profiles;state.profileLoaded=true;render()},e=>{if(epoch===state.authEpoch)listenError(e)}));setPage('tracker');loadWeek();
  state.unsubs.push(state.cloud.goals(user.uid,data=>{
   if(epoch!==state.authEpoch)return;
   const prefs=readGoalPreferences(data);state.goals=prefs.settings;state.shareGoals=prefs.shareGoals;state.goalsLoaded=true;state.goalsError='';
   if($('settings').open&&!goalDraftDirty&&!state.goalsSaving)fillGoalPreferences();
   renderOwnCompetitorGoals();
   if($('settings').open){syncGoalControls();if(!state.goalsSaving&&$('goal-status').dataset.loading==='true')setGoalStatus('')}
   render();
  },error=>{
   if(epoch!==state.authEpoch)return;
   console.error(error);state.goalsLoaded=false;state.goalsError='Could not load your personal goals. Check your connection and the updated Firestore rules.';
   if($('settings').open){syncGoalControls();setGoalStatus(state.goalsError,true)}
   renderOwnCompetitorGoals();render();
  }));
  state.cloud.reconcileBoundaryScores().catch(e=>{console.error(e);if(epoch===state.authEpoch)msg('save-message','Could not verify an existing 2027 boundary-week score. Ask the organizer to publish the updated Firestore rules, then reopen the app.',true)});
 }catch(e){console.error(e);if(epoch===state.authEpoch)setAuthForms('invite','Access could not be verified. Check your connection and ask the organizer to confirm that the updated Firestore rules are published.')}
}
function setSignup(on){signup=on;show('signup-fields',on);for(const id of ['first','last'])$(id).required=on;$('auth-title').textContent=on?'Create an account':'Sign in';$('auth-submit').textContent=on?'Create account':'Sign in';$('auth-mode').textContent=on?'Already have an account?':'Create account';$('password').autocomplete=on?'new-password':'current-password'}
async function authAction(action){try{await action()}catch(e){console.error(e);msg('auth-status','The request could not be completed. Check your details or try again.',true)}}
$('auth-form').addEventListener('submit',async e=>{
 e.preventDefault();$('auth-submit').disabled=true;
 const email=$('email').value.trim(),pass=$('password').value,name=[$('first').value.trim(),$('last').value.trim()].filter(Boolean).join(' ');
 try{if(signup){if(!name||name.length>80)throw Error('Invalid name');await state.cloud.signup(email,pass,name);msg('auth-status','Verification email sent. Check your inbox.')}else await state.cloud.signIn(email,pass);$('password').value=''}
 catch(e){console.error(e);msg('auth-status','Sign-in or registration failed. Check your email and password, or try resetting your password.',true)}
 finally{$('auth-submit').disabled=false}
});
$('auth-mode').addEventListener('click',()=>setSignup(!signup));
$('reset').addEventListener('click',()=>authAction(async()=>{const email=$('email').value.trim();if(!email){msg('auth-status','Enter your email address first.',true);return}await state.cloud.reset(email);msg('auth-status','If an account exists, a password reset email has been sent.')}));
$('verify-refresh').addEventListener('click',()=>authAction(async()=>authChanged(await state.cloud.refresh())));
$('invite-refresh').addEventListener('click',()=>authAction(async()=>authChanged(await state.cloud.refresh())));
$('join-form').addEventListener('submit',async e=>{
 e.preventDefault();const code=normalizeInvite($('invite-code').value);
 if(!validInvite(code)){msg('auth-status','Enter the full 24-character invitation code.',true);return}
 $('join-submit').disabled=true;
 try{await state.cloud.join(code);$('invite-code').value='';await authChanged(await state.cloud.refresh())}
 catch(e){console.error(e);msg('auth-status','Could not join. Check that the invitation code is current and your access has not been suspended.',true)}
 finally{$('join-submit').disabled=false}
});
$('verify-resend').addEventListener('click',()=>authAction(async()=>{await state.cloud.resend();msg('auth-status','Verification email resent.')}));
for(const id of ['verify-out','invite-out'])$(id).addEventListener('click',()=>authAction(()=>state.cloud.signOut()));
$('prev').addEventListener('click',()=>state.page==='tracker'?chooseDate(addDays(state.day,-1)):chooseBoardWeek(addDays(boardFeed.value.week||challengeWeek(),-7)));
$('next').addEventListener('click',()=>state.page==='tracker'?chooseDate(addDays(state.day,1)):chooseBoardWeek(addDays(boardFeed.value.week||challengeWeek(),7)));
$('current').addEventListener('click',()=>state.page==='tracker'?chooseDate(challengeDay()):chooseBoardWeek(challengeWeek()));
for(const button of document.querySelectorAll('[data-page]'))button.addEventListener('click',()=>setPage(button.dataset.page));
const goalFields={steps:'goal-steps',workoutMinutes:'goal-workout',diet:'goal-diet',sleepHours:'goal-sleep',waterOz:'goal-water'};
function fillGoalForm(goals){
 for(const [key,id] of Object.entries(goalFields))$(id).value=goals[key]??'';
}
function fillGoalPreferences(){fillGoalForm(state.goals);$('share-goals').checked=state.shareGoals;}
function syncGoalControls(){
 const disabled=!state.goalsLoaded||state.goalsSaving;
 $('goal-controls').disabled=disabled;$('goal-save').disabled=disabled;$('goal-reset').disabled=disabled;
}
function setGoalStatus(message,error=false,loading=false){
 $('goal-status').dataset.loading=String(loading);msg('goal-status',message,error);
}
function openGoalSettings(){
 goalDraftDirty=false;fillGoalPreferences();syncGoalControls();
 if(state.goalsError)setGoalStatus(state.goalsError,true);
 else if(!state.goalsLoaded)setGoalStatus('Loading your personal goals…',false,true);
 else setGoalStatus('');
}
for(const id of [...Object.values(goalFields),'share-goals'])$(id).addEventListener('input',()=>{goalDraftDirty=true;setGoalStatus('')});
$('goal-reset').addEventListener('click',()=>{
 if(!state.goalsLoaded||state.goalsSaving)return;
 fillGoalForm(DEFAULT_GOAL_SETTINGS);goalDraftDirty=true;setGoalStatus('Default targets filled in. Save goals to apply.');
});
$('goals-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!state.goalsLoaded||state.goalsSaving||!state.user)return;
 const settings=parseGoalSettings(Object.fromEntries(Object.entries(goalFields).map(([k,id])=>[k,$(id).value])));
 if(!settings){setGoalStatus('Enter valid daily targets and a diet description.',true);return}
 const shareGoals=$('share-goals').checked;const epoch=state.authEpoch;state.goalsSaving=true;syncGoalControls();setGoalStatus('Saving your goals…');
 try{
  if(state.demo)demoWrite('goals',goalPreferenceRecord(settings,shareGoals));else await state.cloud.saveGoals(settings,shareGoals);
  if(epoch!==state.authEpoch)return;
  state.goals=settings;state.shareGoals=shareGoals;goalDraftDirty=false;fillGoalPreferences();render();
  setGoalStatus(shareGoals?'Goals saved and shared with competitors.':'Goals saved privately.');
 }catch(error){
  console.error(error);
  if(epoch===state.authEpoch)setGoalStatus('Could not save goals. Check your connection and the updated Firestore rules.',true);
 }finally{
  if(epoch===state.authEpoch){state.goalsSaving=false;syncGoalControls()}
 }
});
function previewAvatar(name){
 const id=state.user?.uid,profile={id,name,avatar:pendingAvatar};
 const names=competitorDisplayNames([...activeProfiles(state.profiles).filter(p=>p.id!==id),profile]);
 $('profile-preview').replaceChildren(avatar(profile,names.get(id)));
}
$('settings-btn').addEventListener('click',()=>{const p=currentProfile();pendingAvatar=p.avatar||'';$('display-name').value=p.name;$('avatar-input').value='';previewAvatar(p.name);$('account-email').textContent=state.demo?'Demo account':'Signed in as '+state.user.email;show('account-reset',!state.demo);show('organizer-panel',state.admin&&!state.demo);msg('profile-status','');openGoalSettings();$('settings').showModal();if(state.admin&&!state.demo)loadOrganizer()});
$('display-name').addEventListener('input',()=>previewAvatar($('display-name').value));
$('close-settings').addEventListener('click',()=>{if(!profileBusy&&!state.goalsSaving)$('settings').close()});
$('settings').addEventListener('cancel',e=>{if(profileBusy||state.goalsSaving)e.preventDefault()});
$('remove-avatar').addEventListener('click',()=>{pendingAvatar='';$('avatar-input').value='';previewAvatar($('display-name').value)});
async function compressPicture(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Please select a JPEG, PNG or WebP image under 12 MB.');
 const bitmap=await createImageBitmap(file),size=Math.min(bitmap.width,bitmap.height);
 try{const canvas=document.createElement('canvas');canvas.width=192;canvas.height=192;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,192,192);ctx.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,192,192);const result=canvas.toDataURL('image/jpeg',.82);if(result.length>100000)throw Error('Image is too large. Choose another picture.');return result}finally{bitmap.close()}
}
$('avatar-input').addEventListener('change',async()=>{const file=$('avatar-input').files[0];if(!file)return;$('profile-save').disabled=true;try{pendingAvatar=await compressPicture(file);previewAvatar($('display-name').value);msg('profile-status','Picture ready to save.')}catch(e){msg('profile-status',e.message,true)}finally{$('profile-save').disabled=false}});
$('profile-form').addEventListener('submit',async e=>{
 e.preventDefault();if(profileBusy)return;const name=$('display-name').value.trim();if(!name||name.length>80){msg('profile-status','Enter a display name of 1–80 characters.',true);return}profileBusy=true;$('profile-save').disabled=true;
 try{if(state.demo){const profile=state.profiles.find(p=>p.id===state.user.uid);Object.assign(profile,{name,avatar:pendingAvatar});demoWrite('profile',{name,avatar:pendingAvatar});render()}else await state.cloud.saveProfile(name,pendingAvatar);msg('profile-status','Profile saved.')}
 catch(e){console.error(e);msg('profile-status','Could not save your profile. Try again when connected.',true)}
 finally{profileBusy=false;$('profile-save').disabled=false}
});
async function loadOrganizer(){
 if(!state.admin||state.demo||organizerBusy)return;const epoch=++organizerEpoch;
 organizerBusy=true;$('refresh-members').disabled=true;$('rotate-code').disabled=true;$('copy-code').disabled=true;msg('organizer-status','Loading organizer settings…');
 try{
  const data=await state.cloud.organizerData();if(epoch!==organizerEpoch)return;
  organizerCode=validInvite(data.code)?data.code:'';
  $('organizer-code').textContent=organizerCode||'Not generated';
  $('rotate-code').textContent=organizerCode?'Rotate invitation code':'Generate invitation code';
  $('member-list').replaceChildren();
  const members=data.members.sort((a,b)=>a.email.localeCompare(b.email)),names=competitorDisplayNames(state.profiles);
  for(const m of members){
   const p=state.profiles.find(p=>p.id===m.id),row=el('div','member-row'),info=el('div','member-info');
   info.append(el('strong','',names.get(p?.id)||'Pending profile'),el('span','muted',m.email),el('span','muted',m.active?'Active':'Suspended'));
   const button=el('button','secondary',m.active?'Suspend':'Restore');button.type='button';button.disabled=m.id===state.user.uid;
   button.addEventListener('click',async()=>{
    if(organizerBusy||!state.admin)return;
    if(m.active&&!confirm('Suspend this competitor? They will lose access and disappear from leaderboards. Their recorded history will be retained.'))return;
    organizerBusy=true;button.disabled=true;
    try{await state.cloud.setMemberActive(m.id,!m.active);organizerBusy=false;await loadOrganizer();msg('organizer-status','Access updated.')}
    catch(e){console.error(e);msg('organizer-status','Could not update access. Please try again.',true)}
    finally{organizerBusy=false;button.disabled=false}
   });row.append(info,button);$('member-list').append(row)
  }msg('organizer-status','');
 }catch(e){console.error(e);msg('organizer-status','Could not load organizer settings. Verify your administrator record and Firestore rules.',true)}
 finally{organizerBusy=false;if(epoch===organizerEpoch){$('refresh-members').disabled=false;$('rotate-code').disabled=false;$('copy-code').disabled=!organizerCode}}
}
$('refresh-members').addEventListener('click',loadOrganizer);
$('rotate-code').addEventListener('click',async()=>{
 if(!state.admin||organizerBusy)return;
 if(organizerCode&&!confirm('Generate a new invitation code? The previous code will stop working for new members; existing members keep access.'))return;
 organizerBusy=true;$('rotate-code').disabled=true;
 try{await state.cloud.setCode(generateInvite());msg('organizer-status','Invitation code generated.')}
 catch(e){console.error(e);msg('organizer-status','Could not generate the code. Check organizer access.',true);return}
 finally{organizerBusy=false;$('rotate-code').disabled=false}
 await loadOrganizer();
});
$('copy-code').addEventListener('click',async()=>{if(!organizerCode)return;try{await navigator.clipboard.writeText(organizerCode);msg('organizer-status','Invitation code copied.')}catch(e){msg('organizer-status','Select and copy the invitation code above.')}});
$('account-reset').addEventListener('click',async()=>{try{await state.cloud.reset(state.user.email);msg('profile-status','Password reset email sent.')}catch(e){msg('profile-status','Could not send password reset email.',true)}});
$('sign-out').addEventListener('click',async()=>{if(state.busy||profileBusy||organizerBusy||state.goalsSaving)return;try{if(state.demo){state.demo=false;cleanSession();const url=new URL(location.href);url.searchParams.delete('preview');history.replaceState(null,'',url);boot()}else await state.cloud.signOut()}catch(e){msg('profile-status','Could not sign out.',true)}});
const prefix='workout-challenge-demo-v1:';
function demoRead(key,fallback){try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}}
function demoWrite(key,data){localStorage.setItem(prefix+key,JSON.stringify(data))}
function updateDemoAllTime(){
 const records=[];
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i);if(!key?.startsWith(prefix))continue;
  const week=key.slice(prefix.length),checks=upgradeChecks(demoRead(week,null));
  if(checks&&isChallengeWeek(week))records.push({week,uid:'demo',...challengeScore(week,checks)})
 }
 const totals=sumChallengeScores(records);
 const available=Array.from({length:365},(_,i)=>addDays(CHALLENGE_START,i)).filter(d=>d<=dateKey()).length*GOALS_PER_DAY;
 state.allTimeScores={demoA:Math.ceil(available*.85),demoB:Math.ceil(available*.7),demoC:Math.ceil(available*.55),demoD:Math.ceil(available*.35),...totals};state.allTimeLoaded=true;
}
function demoScoresForWeek(week){
 const available=DAYS.filter((_,i)=>canCheckIn(week,i*GOALS_PER_DAY)).length*GOALS_PER_DAY;
 const scores=week===challengeWeek()?{demoA:Math.ceil(available*.85),demoB:Math.ceil(available*.7),demoC:Math.ceil(available*.55),demoD:Math.ceil(available*.35)}:{};
 scores.demo=challengeWeekPoints(week,upgradeChecks(demoRead(week,blankWeek()))||blankWeek());return scores
}
function loadDemoWeek(){state.checks=upgradeChecks(demoRead(state.week,blankWeek()))||blankWeek();state.scores=demoScoresForWeek(state.week);state.entryLoaded=true;state.scoreLoaded=true;updateDemoAllTime();render()}
function saveDemoWeek(){demoWrite(state.week,state.checks);updateDemoAllTime();if(boardFeed.value.week===state.week)boardFeed.open(state.week,{force:true})}
// Fictional, opt-in profiles for testing the modal without Firebase or real accounts.
const demoCompetitorGoals={
 demoA:{...DEFAULT_GOAL_SETTINGS,steps:12000,workoutMinutes:45,diet:'Follow my meal plan',sleepHours:7.5,waterOz:72,shareGoals:true},
 demoB:{...DEFAULT_GOAL_SETTINGS,shareGoals:false},
 demoC:{...DEFAULT_GOAL_SETTINGS,steps:8000,workoutMinutes:30,waterOz:64,shareGoals:true},
};
function startDemo(){
 if(!isDev)return;state.demo=true;state.user={uid:'demo',displayName:'You'};state.ready=true;state.profileLoaded=true;const prefs=readGoalPreferences(demoRead('goals',null));state.goals=prefs.settings;state.shareGoals=prefs.shareGoals;state.goalsLoaded=true;state.goalsError='';state.profiles=[{id:'demo',...demoRead('profile',{name:'You',avatar:''})},{id:'demoA',name:'Alex Rivera',avatar:''},{id:'demoB',name:'Jordan Kim',avatar:''},{id:'demoC',name:'Casey Lee',avatar:''},{id:'demoD',name:'Alex Morgan',avatar:''}];state.week=challengeWeek();state.day=challengeDay();state.lastToday=dateKey();displayScreen('app');status('Demo mode');$('footer-note').textContent='Demo · Fictional competitors · Local data only';setPage('tracker');loadWeek();
}
$('setup-demo').addEventListener('click',startDemo);
async function boot(){
 show('dev-banner',isDev);$('version').textContent='v0.4.7'+(isDev?'-dev':'');$('footer-note').textContent='Friends-only challenge · Honor system';status('');
 if(isDev&&new URLSearchParams(location.search).get('preview')==='1'){startDemo();return}
 const config=FIREBASE_CONFIG[env];const other=FIREBASE_CONFIG[isDev?'production':'development'];
 if(env==='unknown'||!config?.projectId||!config?.apiKey||!config?.appId||config.projectId===other?.projectId){
  displayScreen('setup');show('setup-demo',isDev);msg('setup-message',env==='unknown'?'This host is not authorized for this app.':config?.projectId===other?.projectId&&config?'Development and production require different Firebase projects.':'Add the Firebase web configuration for this environment to enable sign-in and live scores.');return
 }
 displayScreen('auth');show('auth-form',false);msg('auth-status','Connecting to Firebase…');
 try{const {connect}=await import('./cloud.js?v=0.4.7');state.cloud=connect(config);state.cloud.observe(authChanged)}
 catch(e){console.error(e);displayScreen('setup');msg('setup-message','Could not connect to Firebase. Check your network and project configuration.',true);show('setup-demo',isDev)}
}
function refreshToday(){
 if(!state.user)return;
 const today=dateKey();
 // At rollover, advance the board if it was showing the current week.
 // A manually browsed historical leaderboard stays selected until tab re-entry.
 if(today!==state.lastToday&&boardFeed.value.week===challengeWeek(state.lastToday)&&boardFeed.value.week!==challengeWeek(today))boardFeed.open(challengeDay(today));
 if(today!==state.lastToday&&!state.busy){
  const previous=state.lastToday,wasCurrent=state.week===challengeWeek(previous);state.lastToday=today;
  if((wasCurrent&&state.week!==challengeWeek(today))||state.day===challengeDay(previous))chooseDate(challengeDay(today));else render()
 }
}
setInterval(refreshToday,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshToday()});
window.addEventListener('pageshow',refreshToday);
boot();

