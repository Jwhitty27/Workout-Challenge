// Replace each null with its own Firebase web-app configuration from Project settings.
// Firebase web configuration is public identifiers; never put service-account keys here.
export const FIREBASE_CONFIG={
 production:{
   "apiKey": "AIzaSyD_SugD7oaXDzUV3YW2nlCY-SqYiqoOAXE",
   "authDomain": "workout-challenge-5dc08.firebaseapp.com",
   "projectId": "workout-challenge-5dc08",
   "storageBucket": "workout-challenge-5dc08.firebasestorage.app",
   "messagingSenderId": "681434013582",
   "appId": "1:681434013582:web:ba68232e08d5885d138edf"
 },
 development:{
  "apiKey": "AIzaSyAuDDR4uyWLz-kl8DpNmoDQaq4GWQUZx9w",
  "authDomain": "workout-challenge-dev.firebaseapp.com",
  "projectId": "workout-challenge-dev",
  "storageBucket": "workout-challenge-dev.firebasestorage.app",
  "messagingSenderId": "693109859510",
  "appId": "1:693109859510:web:3a67c6b868ec35daccf217"
}
};
export function environment(host=location.hostname,path=location.pathname,protocol=globalThis.location?.protocol){
 if(host==='jwhitty27.github.io'&&path.startsWith('/Workout-Challenge-Dev/'))return 'development';
 if(host==='jwhitty27.github.io'&&path.startsWith('/Workout-Challenge/'))return 'production';
 if(host==='localhost'||host==='127.0.0.1'||host==='[::1]'||protocol==='file:')return 'development';
 return 'unknown';
}
