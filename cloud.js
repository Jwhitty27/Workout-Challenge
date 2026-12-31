import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken,updateProfile} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,collection,doc,getDocFromServer,onSnapshot,runTransaction,setDoc} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {blankWeek,isValidWeek,points} from './core.js?v=0.1.1';

export function connect(config){
 const auth=getAuth(initializeApp(config)),db=getFirestore(auth.app);
 const profileRef=uid=>doc(db,'profiles',uid);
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
  async invited(u){return (await getDocFromServer(doc(db,'invites',u.email))).exists()},
  async ensureProfile(u){
   const reference=profileRef(u.uid);
   await runTransaction(db,async t=>{
    const snap=await t.get(reference);
    if(!snap.exists())t.set(reference,{name:(u.displayName||'New competitor').trim().slice(0,80)||'New competitor',avatar:''});
   });
  },
  profiles:(handler,error)=>onSnapshot(collection(db,'profiles'),s=>handler(s.docs.map(d=>({id:d.id,...d.data()}))),error),
  scores:(week,handler,error)=>onSnapshot(collection(db,'weeks',week,'scores'),s=>handler(Object.fromEntries(s.docs.map(d=>[d.id,d.data().points]))),error),
  entry:(week,uid,handler,error)=>onSnapshot(recordRef(week,uid),{includeMetadataChanges:true},s=>handler(s.exists()?s.data().checks:blankWeek(),s.metadata.fromCache),error),
  async check(week,index,value){
   const uid=me().uid;
   return runTransaction(db,async t=>{
    const record=recordRef(week,uid),snap=await t.get(record);
    const checks=snap.exists()?snap.data().checks:blankWeek();
    if(!isValidWeek(checks))throw Error('Unexpected week data.');
    checks[index]=value;
    t.set(record,{checks});
    t.set(scoreRef(week,uid),{points:points(checks)});
    return checks;
   });
  },
  async saveProfile(name,avatar){const u=me();await setDoc(profileRef(u.uid),{name,avatar});}
 };
}
