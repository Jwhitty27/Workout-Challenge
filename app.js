import {GOALS,DAYS,MAX_POINTS,blankWeek,points,dateKey,addDays,weekStart,weekLabel,rankProfiles,isValidWeek} from './core.js?v=0.1.0';
import {FIREBASE_CONFIG,environment} from './firebase-config.js?v=0.1.0';
const $=id=>document.getElementById(id);
const show=(id,visible=true)=>$(id).hidden=!visible;
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
const env=environment(),isDev=env==='development';
const state={week:weekStart(),checks:blankWeek(),profiles:[],scores:{},user:null,cloud:null,demo:false,ready:false,busy:false,page:'tracker',lastToday:dateKey(),authEpoch:0,weekEpoch:0,profileLoaded:false,scoreLoaded:false,entryLoaded:false,unsubs:[],weekUnsubs:[]};
let signup=false,pendingAvatar='',profileBusy=false;
const safeAvatar=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const status=(s,error=false)=>{$('sync').textContent=s;$('sync').classList.toggle('error',error)};
const msg=(id,s,error=false)=>{$(id).textContent=s;$(id).classList.toggle('error',error)};
const displayScreen=id=>{for(const k of ['setup','auth','app'])show(k,k===id);show('settings-btn',id==='app')};
const unsubscribe=list=>{list.forEach(f=>f());list.length=0};
function avatar(p){if(p?.avatar&&p.avatar.length<=100000&&safeAvatar.test(p.avatar)){const n=el('img','avatar');n.src=p.avatar;n.alt='';return n}return el('span','avatar',(p?.name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase())}
function currentProfile(){return state.profiles.find(p=>p.id===state.user?.uid)||{name:state.user?.displayName||'Competitor',avatar:''}}
function rankList(){return rankProfiles(state.profiles,state.scores)}
function render(){
 const today=dateKey(),currentWeek=weekStart(today);
 $('week-label').textContent=weekLabel(state.week);
 $('next').disabled=state.busy||state.week>=currentWeek;$('prev').disabled=state.busy;$('current').disabled=state.busy||state.week===currentWeek;
 const name=currentProfile().name.split(/\s+/)[0];$('welcome').textContent='Hi, '+name;
 const total=points(state.checks);$('score').textContent=state.entryLoaded?total:'—';
 $('progress-fill').style.width=(total/MAX_POINTS*100)+'%';
 $('progress-fill').parentElement.setAttribute('aria-valuenow',total);
 const ranking=rankList(),myRank=ranking.find(p=>p.id===state.user?.uid);
 $('rank').textContent=state.scoreLoaded&&state.profileLoaded&&myRank?'#'+myRank.rank:'—';
 $('rank-detail').textContent=state.profileLoaded?ranking.length+' competitor'+(ranking.length===1?'':'s'):'Loading competitors…';
 renderTracker(today);renderLeaderboard(ranking);
}
function renderTracker(today){
 const header=el('tr'),head=el('th','','Goal');head.scope='col';header.append(head);
 for(let d=0;d<7;d++){const key=addDays(state.week,d),th=el('th',key===today?'today':'',DAYS[d]);th.scope='col';th.append(el('span','',key.slice(5).replace('-','/')));header.append(th)}
 $('goal-head').replaceChildren(header);
 const rows=[];
 for(let g=0;g<4;g++){
  const tr=el('tr'),th=el('th','',GOALS[g]);th.scope='row';tr.append(th);
  for(let d=0;d<7;d++){const key=addDays(state.week,d),index=d*4+g,td=el('td',key===today?'today':''),input=document.createElement('input');
   input.type='checkbox';input.checked=state.checks[index]===true;input.disabled=!state.ready||state.busy||!state.entryLoaded||key>today;input.setAttribute('aria-label',GOALS[g]+' on '+key);
   input.addEventListener('change',()=>toggle(index,input.checked));td.append(input);tr.append(td);
  }rows.push(tr);
 }
 $('goal-body').replaceChildren(...rows);
 const foot=el('tr'),th=el('th','','Daily points');th.scope='row';foot.append(th);for(let d=0;d<7;d++)foot.append(el('td','',''+points(state.checks.slice(d*4,d*4+4))+'/4'));
 $('goal-foot').replaceChildren(foot);
}
function renderLeaderboard(ranking){
 $('podium').replaceChildren();$('ranking-list').replaceChildren();
 if(!state.profileLoaded||!state.scoreLoaded){msg('leaderboard-status','Loading scores…');return}
 if(!ranking.length){msg('leaderboard-status','No competitors have joined yet.');return}
 msg('leaderboard-status','');$('leaderboard-subtitle').textContent='Live scores · '+weekLabel(state.week);
 const top=ranking.slice(0,3),podiumOrder=top.length===3?[top[1],top[0],top[2]]:top;
 for(const p of podiumOrder){const card=el('article','podium-card'+(p.rank===1?' first':''));card.append(el('span','rank-number','#'+p.rank),avatar(p),el('strong','podium-name',p.name),el('span','points',p.points+' / 28 pts'));$('podium').append(card)}
 for(const p of ranking.slice(3)){const row=el('div','rank-row'),name=el('strong','name',p.name);if(p.id===state.user?.uid)name.append(el('span','you',' · You'));row.append(el('span','rank-number','#'+p.rank),avatar(p),name,el('span','points',p.points+' / 28'));$('ranking-list').append(row)}
}
function setPage(page){
 state.page=page;
 for(const button of document.querySelectorAll('[data-page]')){let selected=button.dataset.page===page;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected))}
 show('tracker',page==='tracker');show('leaderboard',page==='leaderboard');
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
function chooseWeek(key){if(state.busy||key>weekStart())return;state.week=key;loadWeek()}
async function toggle(index,value){
 if(state.busy||!state.ready||!state.entryLoaded||addDays(state.week,Math.floor(index/4))>dateKey())return;
 state.busy=true;const epoch=state.weekEpoch,old=[...state.checks];state.checks[index]=value;status(state.demo?'Demo mode':'Saving…');render();
 try{
  if(state.demo){saveDemoWeek();state.scores[state.user.uid]=points(state.checks)}
  else {const checks=await state.cloud.check(state.week,index,value);if(epoch!==state.weekEpoch)return;state.checks=checks}
  if(epoch===state.weekEpoch){msg('save-message',state.demo?'Saved locally in demo mode.':'Changes saved.');status(state.demo?'Demo mode':'Synced')}
 }catch(e){console.error(e);if(epoch===state.weekEpoch){state.checks=old;msg('save-message','Could not save. Your previous score is unchanged; try again when connected.',true);status('Save failed',true)}}
 finally{if(epoch===state.weekEpoch){state.busy=false;render()}}
}
function cleanSession(){unsubscribe(state.unsubs);unsubscribe(state.weekUnsubs);state.weekEpoch++;state.ready=false;state.busy=false;state.user=null;state.checks=blankWeek();state.profiles=[];state.scores={};state.profileLoaded=false;state.scoreLoaded=false;state.entryLoaded=false;if($('settings').open)$('settings').close()}
function setAuthForms(mode,message){
 displayScreen('auth');show('auth-form',mode==='form');show('verify-actions',mode==='verify');show('invite-actions',mode==='invite');$('auth-title').textContent=mode==='verify'?'Verify your email':mode==='invite'?'Invitation required':signup?'Create an account':'Sign in';msg('auth-status',message);
}
async function authChanged(user){
 const epoch=++state.authEpoch;cleanSession();status('');
 if(!user){setAuthForms('form','Sign in to track your weekly progress.');return}
 if(!user.emailVerified){setAuthForms('verify','Check your inbox for the verification link, then return here.');return}
 setAuthForms('form','Checking your invitation…');show('auth-form',false);show('invite-actions',true);
 try{
  if(!await state.cloud.invited(user)){if(epoch===state.authEpoch)setAuthForms('invite','Ask the challenge organizer to invite your verified email address.');return}
  if(epoch!==state.authEpoch)return;
  await state.cloud.ensureProfile(user);if(epoch!==state.authEpoch)return;
  state.user=user;state.ready=true;state.week=weekStart();displayScreen('app');status('Connecting…');
  state.unsubs.push(state.cloud.profiles(profiles=>{if(epoch!==state.authEpoch)return;state.profiles=profiles;state.profileLoaded=true;render()},e=>{if(epoch===state.authEpoch)listenError(e)}));setPage('tracker');loadWeek();
 }catch(e){console.error(e);if(epoch===state.authEpoch)setAuthForms('invite','Access could not be verified. Check your connection and contact the organizer if needed.')}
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
$('verify-resend').addEventListener('click',()=>authAction(async()=>{await state.cloud.resend();msg('auth-status','Verification email resent.')}));
for(const id of ['verify-out','invite-out'])$(id).addEventListener('click',()=>authAction(()=>state.cloud.signOut()));
$('prev').addEventListener('click',()=>chooseWeek(addDays(state.week,-7)));$('next').addEventListener('click',()=>chooseWeek(addDays(state.week,7)));$('current').addEventListener('click',()=>chooseWeek(weekStart()));
for(const button of document.querySelectorAll('[data-page]'))button.addEventListener('click',()=>setPage(button.dataset.page));
function previewAvatar(name){$('profile-preview').replaceChildren(avatar({name,avatar:pendingAvatar}))}
$('settings-btn').addEventListener('click',()=>{const p=currentProfile();pendingAvatar=p.avatar||'';$('display-name').value=p.name;$('avatar-input').value='';previewAvatar(p.name);$('account-email').textContent=state.demo?'Demo account':'Signed in as '+state.user.email;show('account-reset',!state.demo);msg('profile-status','');$('settings').showModal()});
$('display-name').addEventListener('input',()=>previewAvatar($('display-name').value));
$('close-settings').addEventListener('click',()=>{if(!profileBusy)$('settings').close()});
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
$('account-reset').addEventListener('click',async()=>{try{await state.cloud.reset(state.user.email);msg('profile-status','Password reset email sent.')}catch(e){msg('profile-status','Could not send password reset email.',true)}});
$('sign-out').addEventListener('click',async()=>{if(state.busy||profileBusy)return;try{if(state.demo){state.demo=false;cleanSession();boot()}else await state.cloud.signOut()}catch(e){msg('profile-status','Could not sign out.',true)}});
const prefix='workout-challenge-demo-v1:';
function demoRead(key,fallback){try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}}
function demoWrite(key,data){localStorage.setItem(prefix+key,JSON.stringify(data))}
function loadDemoWeek(){state.checks=demoRead(state.week,blankWeek());if(!isValidWeek(state.checks))state.checks=blankWeek();state.scores=state.week===weekStart()?{demoA:18,demoB:15,demoC:12,demoD:8}:{};state.scores[state.user.uid]=points(state.checks);state.entryLoaded=true;state.scoreLoaded=true;render()}
function saveDemoWeek(){demoWrite(state.week,state.checks)}
function startDemo(){
 if(!isDev)return;state.demo=true;state.user={uid:'demo',displayName:'You'};state.ready=true;state.profileLoaded=true;state.profiles=[{id:'demo',...demoRead('profile',{name:'You',avatar:''})},{id:'demoA',name:'Alex',avatar:''},{id:'demoB',name:'Jordan',avatar:''},{id:'demoC',name:'Casey',avatar:''},{id:'demoD',name:'Taylor',avatar:''}];state.week=weekStart();displayScreen('app');status('Demo mode');$('footer-note').textContent='Demo · Fictional competitors · Local data only';setPage('tracker');loadWeek();
}
$('setup-demo').addEventListener('click',startDemo);
async function boot(){
 show('dev-banner',isDev);$('version').textContent='v0.1.0'+(isDev?'-dev':'');$('footer-note').textContent='Friends-only challenge · Honor system';status('');
 const config=FIREBASE_CONFIG[env];const other=FIREBASE_CONFIG[isDev?'production':'development'];
 if(env==='unknown'||!config?.projectId||!config?.apiKey||!config?.appId||config.projectId===other?.projectId){
  displayScreen('setup');show('setup-demo',isDev);msg('setup-message',env==='unknown'?'This host is not authorized for this app.':config?.projectId===other?.projectId&&config?'Development and production require different Firebase projects.':'Add the Firebase web configuration for this environment to enable sign-in and live scores.');return
 }
 displayScreen('auth');show('auth-form',false);msg('auth-status','Connecting to Firebase…');
 try{const {connect}=await import('./cloud.js?v=0.1.0');state.cloud=connect(config);state.cloud.observe(authChanged)}
 catch(e){console.error(e);displayScreen('setup');msg('setup-message','Could not connect to Firebase. Check your network and project configuration.',true);show('setup-demo',isDev)}
}
setInterval(()=>{const today=dateKey();if(state.user&&today!==state.lastToday&&!state.busy){const wasCurrent=state.week===weekStart(state.lastToday);state.lastToday=today;if(wasCurrent&&state.week!==weekStart(today))chooseWeek(weekStart(today));else render()}},30000);
boot();
