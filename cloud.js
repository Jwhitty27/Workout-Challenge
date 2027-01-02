import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken,updateProfile} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,collection,collectionGroup,doc,getDocFromServer,getDocsFromServer,onSnapshot,runTransaction,setDoc} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {blankWeek,upgradeChecks,canCheckIn,challengeScore,eligibleChallengePoints,sumChallengeScores,FIRST_CHALLENGE_WEEK,LAST_CHALLENGE_WEEK,CHALLENGE_YEAR,goalPreferenceRecord} from './core.js?v=0.4.7';

export function connect(config){
 const auth=getAuth(initializeApp(config)),db=getFirestore(auth.app);
 const profileRef=uid=>doc(db,'profiles',uid);
 const goalRef=uid=>doc(db,'goalSettings',uid);
 const memberRef=uid=>doc(db,'members',uid),adminRef=email=>doc(db,'admins',email),codeRef=doc(db,'challenge','config');
 const recordRef=(week,uid)=>doc(db,'weeks',week,'entries',uid);
 const scoreRef=(week,uid)=>doc(db,'weeks',week,'scores',uid);
 const me=()=>{const u=auth.currentUser;if(!u||!u.emailVerified)throw Error('Sign in with a verified email first.');return u};
 return {
  observe:handler=>onAuthStateChanged(auth,handler),
  signIn:(email,password)=>signInWithEmailAndPassword(auth,email,password),
  async signup(email,password,name){
   const {user}=await createUserWithEmailAndPassword(auth,email,password);
   await updateProfile(user,{displayName:name});
   await sendEmailVerification(user);
  },
  async refresh(){const u=auth.currentUser;if(!u)return null;await reload(u);await getIdToken(u,true);return u},
  resend:()=>sendEmailVerification(auth.currentUser),
  reset:email=>sendPasswordResetEmail(auth,email),
  signOut:()=>signOut(auth),
  async access(u){
   const [membership,adminDoc]=await Promise.all([getDocFromServer(memberRef(u.uid)),getDocFromServer(adminRef(u.email))]);
   const admin=adminDoc.exists()&&adminDoc.data().approved===true;
   if(membership.exists())return {active:membership.data().active===true,suspended:membership.data().active!==true,admin};
   const legacy=(await getDocFromServer(doc(db,'invites',u.email))).exists();
   if(admin||legacy){
    await runTransaction(db,async t=>{const current=await t.get(memberRef(u.uid));if(!current.exists())t.set(memberRef(u.uid),{active:true,email:u.email,joinCode:''})});
    const current=await getDocFromServer(memberRef(u.uid));
    return {active:current.data()?.active===true,suspended:current.data()?.active!==true,admin};
   }
   return {active:false,suspended:false,admin:false};
  },
  async join(code){const u=me();await setDoc(memberRef(u.uid),{active:true,email:u.email,joinCode:code})},
  watchMember:(uid,handler,error)=>onSnapshot(memberRef(uid),{includeMetadataChanges:true},s=>{if(!s.metadata.fromCache)handler(s.exists()&&s.data().active===true)},error),
  async organizerData(){const [code,members]=await Promise.all([getDocFromServer(codeRef),getDocsFromServer(collection(db,'members'))]);return {code:code.exists()?code.data().code:'',members:members.docs.map(d=>({id:d.id,email:d.data().email,active:d.data().active===true}))}},
  async setCode(code){await setDoc(codeRef,{code})},
  async setMemberActive(uid,active){
   if(uid===me().uid)throw Error('You cannot modify your own access.');
   await runTransaction(db,async t=>{
    const member=memberRef(uid),profile=profileRef(uid);
    const [m,p]=await Promise.all([t.get(member),t.get(profile)]);
    if(!m.exists())throw Error('Competitor not found.');
    t.update(member,{active});if(p.exists())t.update(profile,{active});
   });
  },
  async ensureProfile(u){
   const reference=profileRef(u.uid);
   await runTransaction(db,async t=>{
    const snap=await t.get(reference);
    if(!snap.exists())t.set(reference,{name:(u.displayName||'New competitor').trim().slice(0,80)||'New competitor',avatar:'',active:true});
   });
  },
  profiles:(handler,error)=>onSnapshot(collection(db,'profiles'),s=>handler(s.docs.map(d=>({id:d.id,...d.data()}))),error),
  // Single-document reads are authorized by the owner or explicit sharing consent.
  goals:(uid,handler,error)=>onSnapshot(goalRef(uid),{includeMetadataChanges:true},s=>{
   if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)handler(s.exists()?s.data():null);
  },error),
  competitorGoals:(uid,handler,error)=>onSnapshot(goalRef(uid),{includeMetadataChanges:true},s=>{
   // Never display a cached or locally pending version of another user's goals.
   handler(s.metadata.fromCache||s.metadata.hasPendingWrites?null:s.exists()?s.data():null, s.metadata.fromCache||s.metadata.hasPendingWrites);
  },error),
  async saveGoals(settings,shareGoals){
   const data=goalPreferenceRecord(settings,shareGoals);
   if(!data)throw Error('Invalid personal goals.');
   const uid=me().uid;await setDoc(goalRef(uid),data);
  },
  scores:(week,handler,error)=>onSnapshot(collection(db,'weeks',week,'scores'),s=>handler(Object.fromEntries(s.docs.map(d=>[d.id,eligibleChallengePoints(week,d.data())]).filter(([,value])=>value!==null))),error),
  allScores:(handler,error)=>onSnapshot(collectionGroup(db,'scores'),{includeMetadataChanges:true},s=>{
   const records=s.docs.map(d=>{const path=d.ref.path.split('/');return path.length===4&&path[0]==='weeks'&&path[2]==='scores'?{week:path[1],uid:d.id,...d.data()}:null}).filter(Boolean);
   handler(sumChallengeScores(records),s.metadata.fromCache);
  },error),
  entry:(week,uid,handler,error)=>onSnapshot(recordRef(week,uid),{includeMetadataChanges:true},s=>handler(s.exists()?upgradeChecks(s.data().checks):blankWeek(),s.metadata.fromCache),error),
  async reconcileBoundaryScores(){
   const uid=me().uid;
   // Only the owner can read these private records. Recompute any existing
   // boundary-week totals without dropping adjacent-year checkboxes.
   return Promise.all([FIRST_CHALLENGE_WEEK,LAST_CHALLENGE_WEEK].map(week=>runTransaction(db,async t=>{
    const record=recordRef(week,uid),score=scoreRef(week,uid);
    const [entry,summary]=await Promise.all([t.get(record),t.get(score)]);
    if(!entry.exists())return;
    const checks=upgradeChecks(entry.data().checks);
    if(!checks)throw Error('Unexpected week data.');
    const next=challengeScore(week,checks),existing=summary.data();
    if(existing?.season===CHALLENGE_YEAR&&existing.points===next.points&&entry.data().checks.length===checks.length)return;
    t.set(record,{checks});
    t.set(score,next);
   })));
  },
  async check(week,index,value){
   if(!canCheckIn(week,index)||typeof value!=='boolean')throw Error('Check-ins are only allowed on elapsed dates in 2027.');
   const uid=me().uid;
   return runTransaction(db,async t=>{
    const record=recordRef(week,uid),snap=await t.get(record);
    const checks=snap.exists()?upgradeChecks(snap.data().checks):blankWeek();
    if(!checks)throw Error('Unexpected week data.');
    checks[index]=value;
    t.set(record,{checks});
    t.set(scoreRef(week,uid),challengeScore(week,checks));
    return checks;
   });
  },
  async saveProfile(name,avatar){const u=me();await setDoc(profileRef(u.uid),{name,avatar},{merge:true});}
 };
}

