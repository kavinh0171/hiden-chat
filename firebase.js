// Replace with your Firebase web app config, then deploy.
// Get it from Firebase console > Project settings > Your apps > SDK setup and configuration

// eslint-disable-next-line no-unused-vars
const firebaseConfig = {
  apiKey: "AIzaSyBZr-jp23YmmSfNAhzeBZi70rMdBaTGBSM",
  authDomain: "hiden-chat.firebaseapp.com",
  projectId: "hiden-chat",
  storageBucket: "hiden-chat.firebasestorage.app",
  messagingSenderId: "44778355211",
  appId: "1:44778355211:web:be38e447fd886db0a6650e"
};

firebase.initializeApp(firebaseConfig);

// Expose commonly used instances
// eslint-disable-next-line no-unused-vars
const auth = firebase.auth();
// eslint-disable-next-line no-unused-vars
const db = firebase.firestore();
