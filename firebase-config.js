// Firebase settings for sign-in (project: finance-tracker-c993d).
// These are public web settings, not secrets; access is controlled in the Firebase console.
export const firebaseConfig = {
  apiKey: "AIzaSyCtUHqw-DYwHU9jaCdy_UrJdzX5rQA3jXk",
  authDomain: "finance-tracker-c993d.firebaseapp.com",
  projectId: "finance-tracker-c993d",
  storageBucket: "finance-tracker-c993d.firebasestorage.app",
  messagingSenderId: "45429675730",
  appId: "1:45429675730:web:671faa281042104adfff0b"
};
// A family member's login is <username>@memberDomain: famshare.js makes them, member.html signs them in, and Pocket itself
// never opens one as a Pocket (auth.js). The one place this is decided.
export const memberDomain = 'members.' + firebaseConfig.authDomain;
export const isMemberLogin = u => !!(u && String(u.email || '').toLowerCase().endsWith('@' + memberDomain));
