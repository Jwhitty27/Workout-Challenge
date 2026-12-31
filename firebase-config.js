// Replace each null with its own Firebase web-app configuration from Project settings.
// Firebase web configuration is public identifiers; never put service-account keys here.
export const FIREBASE_CONFIG={production:null,development:null};
export function environment(host=location.hostname,path=location.pathname,protocol=globalThis.location?.protocol){
 if(host==='jwhitty27.github.io'&&path.startsWith('/Workout-Challenge-Dev/'))return 'development';
 if(host==='jwhitty27.github.io'&&path.startsWith('/Workout-Challenge/'))return 'production';
 if(host==='localhost'||host==='127.0.0.1'||host==='[::1]'||protocol==='file:')return 'development';
 return 'unknown';
}
