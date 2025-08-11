# Secret Calc Chat

A free, deployable web app where a fully working calculator doubles as a secret lock screen to a 1:1 real-time chat. Built with HTML/CSS/JS and Firebase (Auth + Firestore only). Host on Netlify or Vercel for free.

## Features
- Functional calculator on load; after login it acts as a passcode lock. Enter passcode then press `=` to unlock.
- Email/password auth with per-user numeric passcode (hashed with SHA-256 client-side) stored in Firestore user doc.
- Real-time users list with presence: isOnline/lastActive and "Active now" indicator.
- One-to-one chat with text and TikTok URL embeds (using official TikTok embed script).
- Firestore real-time updates (no refresh). No Storage used. Responsive modern UI.

## Files
- `index.html` — UI layout and modal, loads Firebase compat SDKs and app scripts.
- `styles.css` — modern, responsive styling.
- `firebase.js` — paste your Firebase config here.
- `app.js` — calculator, auth, presence, users list, chat, TikTok embeds.

## Prerequisites
- Firebase project (Spark/free plan).
- Enable Authentication: Email/Password provider.
- Firestore database in Native mode (test or production). Region of your choice.

## Setup
1. Create a Web App in Firebase console and copy the config.
2. Open `firebase.js` and replace the placeholders:
   ```js
   const firebaseConfig = { /* your values */ };
   firebase.initializeApp(firebaseConfig);
   const auth = firebase.auth();
   const db = firebase.firestore();
   ```
3. Firestore security rules (basic, participant-only access):
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       // Users collection
       match /users/{uid} {
         allow read: if request.auth != null; // allow signed-in users to list users
         allow create: if request.auth != null && request.auth.uid == uid; // self-create
         allow update: if request.auth != null && request.auth.uid == uid; // self-update (presence, username)
       }

       // Chats: chats/{chatId}/messages/{messageId}
       match /chats/{chatId} {
         allow read, write: if false; // disallow direct doc access
         match /messages/{messageId} {
           function participants() {
             return chatId.split('_');
           }
           function isParticipant() {
             return request.auth != null && (request.auth.uid in participants());
           }
           allow read, list: if isParticipant();
           allow create: if isParticipant() && request.resource.data.from == request.auth.uid;
         }
       }
     }
   }
   ```
   Notes:
   - Chat document IDs are `min(uidA, uidB) + '_' + max(uidA, uidB)`.
   - Only participants can read/write messages.

4. Local test: open `index.html` via a static server (not file://). For example with Node installed:
   - `npx serve .` then browse the shown URL.

## Deploy
### Netlify
- Drag & drop this folder in Netlify UI, or push to Git and connect.
- Build settings: none (static). Publish directory: root.

### Vercel
- Import the repo/folder in Vercel, framework: "Other" (static). No build step.

## How it works
- Calculator evaluates sanitized math expressions. After login, it switches to lock mode. Input digits, press `=`, the app hashes your entry and compares to `users/{uid}.passcodeHash`.
- Presence updates:
  - On auth: `isOnline = true`.
  - On logout/close: `isOnline = false`, `lastActive = serverTimestamp()`.
- Users list listens to `users` ordered by `username` and shows presence.
- Chat messages live in `chats/{chatId}/messages` ordered by `createdAt` with real-time snapshot listeners.
- TikTok URLs are detected and embedded using TikTok's official script `https://www.tiktok.com/embed.js`.

## Tips
- First registration requires setting `username` and `numeric passcode` (4-10 digits). These are saved to your user doc.
- If a user was created without a user doc (rare), the app will create a minimal one on first sign-in.
- To change passcode/username later: update your doc in Firestore or extend the UI.

## Limitations
- Presence on page close uses best-effort updates; a brief delay before `lastActive` updates is possible.
- This is a demo-scale app; consider pagination and indexes for very large chats.

## Troubleshooting
- Blank users list: ensure you’re signed in and `users` docs exist.
- Messages not appearing: check Firestore rules and that `createdAt` uses `serverTimestamp()`.
- TikTok not embedding: ensure the link is a valid `tiktok.com` URL and that the page can load `https://www.tiktok.com/embed.js`.
