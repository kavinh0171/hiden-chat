'use strict';

// --- DOM refs ---
const calcDisplay = document.getElementById('calcDisplay');
const calcKeys = document.querySelectorAll('.key');
const lockHint = document.getElementById('lockHint');
const openAuthBtn = document.getElementById('openAuthBtn');
const logoutBtn = document.getElementById('logoutBtn');
const authModal = document.getElementById('authModal');
const authError = document.getElementById('authError');
const emailEl = document.getElementById('email');
const passwordEl = document.getElementById('password');
const usernameEl = document.getElementById('username');
const passcodeEl = document.getElementById('passcode');
const signInBtn = document.getElementById('signInBtn');
const registerBtn = document.getElementById('registerBtn');
const calculatorScreen = document.getElementById('calculatorScreen');
const chatUI = document.getElementById('chatUI');
const meName = document.getElementById('meName');
const meStatus = document.getElementById('meStatus');
const usersList = document.getElementById('usersList');
const userSearch = document.getElementById('userSearch');
const chatWith = document.getElementById('chatWith');
const chatWithStatus = document.getElementById('chatWithStatus');
const messagesEl = document.getElementById('messages');
const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');

// --- App state ---
let currentUser = null; // firebase.User
let currentUserDoc = null; // user profile data
let isLocked = false; // calculator lock state after login
let inputBuffer = '0';
let usersUnsub = null; // users list listener
let msgUnsub = null; // current chat messages listener
let selectedPeer = null; // {uid, username, isOnline, lastActive}

// --- Helpers ---
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

function setHidden(el, hidden) { el.classList.toggle('hidden', hidden); }
function showError(msg) {
  authError.textContent = msg || '';
  setHidden(authError, !msg);
}

function sanitizeExpr(expr) {
  // Allow digits, operators + - * / . ( ) and spaces
  if (!/^[-+*/().\d\s]+$/.test(expr)) return null;
  return expr;
}

function evaluateExpression(expr) {
  const s = sanitizeExpr(expr);
  if (!s) return 'Err';
  try {
    // eslint-disable-next-line no-new-func
    const res = Function(`"use strict"; return (${s})`)();
    if (typeof res === 'number' && Number.isFinite(res)) return String(res);
    return 'Err';
  } catch (e) { return 'Err'; }
}

async function sha256(text) {
  const enc = new TextEncoder();
  const data = enc.encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const bytes = Array.from(new Uint8Array(hash));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function formatLastActive(ts) {
  if (!ts) return '';
  const date = ts.toDate ? ts.toDate() : (ts instanceof Date ? ts : new Date(ts));
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function chatIdFor(u1, u2) { return [u1, u2].sort().join('_'); }

function ensureTikTokScript() {
  if (document.getElementById('tiktok-embed-js')) return;
  const s = document.createElement('script');
  s.id = 'tiktok-embed-js';
  s.async = true;
  s.src = 'https://www.tiktok.com/embed.js';
  document.body.appendChild(s);
}

function isTikTokUrl(text) {
  try {
    const u = new URL(text);
    return /(^|\.)tiktok\.com$/.test(u.hostname);
  } catch { return false; }
}

function escapeHTML(s) { return s.replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c])); }

function clearMessages() { messagesEl.innerHTML = ''; }

function renderMessage(doc, meUid) {
  const d = doc.data();
  const wrap = document.createElement('div');
  wrap.className = 'message' + (d.from === meUid ? ' me' : '');

  if (d.type === 'tiktok' && d.text && isTikTokUrl(d.text)) {
    // Use TikTok official embed blockquote
    const block = document.createElement('blockquote');
    block.className = 'tiktok-embed';
    block.setAttribute('cite', d.text);
    block.setAttribute('data-video-id', '');
    block.style.maxWidth = '100%';
    block.style.minWidth = '280px';
    block.innerHTML = `<section>Loading TikTok...</section>`;
    wrap.appendChild(block);
    ensureTikTokScript();
  } else {
    wrap.innerHTML = `${escapeHTML(d.text || '')}<span class="timestamp">${d.createdAt?.toDate ? d.createdAt.toDate().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : ''}</span>`;
  }

  return wrap;
}

function scrollMessagesToEnd() { messagesEl.scrollTop = messagesEl.scrollHeight; }

function setPresenceOnline(uid) {
  return db.collection('users').doc(uid).set({ isOnline: true }, { merge: true });
}
function setPresenceOffline(uid) {
  return db.collection('users').doc(uid).set({ isOnline: false, lastActive: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
}

function subscribeUsersList() {
  if (usersUnsub) usersUnsub();
  usersUnsub = db.collection('users').orderBy('username').onSnapshot((snap) => {
    const q = userSearch.value.trim().toLowerCase();
    usersList.innerHTML = '';
    snap.forEach((doc) => {
      const u = doc.data();
      if (!u.username) return;
      if (q && !u.username.toLowerCase().includes(q)) return;
      if (currentUser && u.uid === currentUser.uid) return; // hide me

      const li = document.createElement('li');
      li.dataset.uid = u.uid;

      const left = document.createElement('div');
      left.className = 'user-label';
      const name = document.createElement('div');
      name.className = 'user-name';
      name.textContent = u.username;
      const status = document.createElement('div');
      status.className = 'user-status';
      status.innerHTML = `${u.isOnline ? '<span class="dot green"></span> Active now' : formatLastActive(u.lastActive)}`;
      left.appendChild(name);
      left.appendChild(status);

      li.appendChild(left);
      li.addEventListener('click', () => openChatWith({ uid: u.uid, username: u.username, isOnline: !!u.isOnline, lastActive: u.lastActive }));
      usersList.appendChild(li);
    });
  });
}

function openChatWith(peer) {
  selectedPeer = peer;
  chatWith.textContent = peer.username;
  chatWithStatus.textContent = peer.isOnline ? 'Active now' : formatLastActive(peer.lastActive);

  if (msgUnsub) msgUnsub();
  clearMessages();

  const chatId = chatIdFor(currentUser.uid, peer.uid);
  msgUnsub = db.collection('chats').doc(chatId).collection('messages')
    .orderBy('createdAt')
    .onSnapshot((snap) => {
      clearMessages();
      snap.forEach((m) => {
        messagesEl.appendChild(renderMessage(m, currentUser.uid));
      });
      scrollMessagesToEnd();
      // Re-run TikTok embed if needed
      if (window.tiktokEmbed) {
        try { window.tiktokEmbed.load(); } catch {}
      } else if (window.tiktok && window.tiktok.Load) {
        try { window.tiktok.Load(); } catch {}
      }
    });
}

async function sendMessage(text) {
  if (!selectedPeer || !text) return;
  const trimmed = text.trim();
  if (!trimmed) return;
  const type = isTikTokUrl(trimmed) ? 'tiktok' : 'text';
  const chatId = chatIdFor(currentUser.uid, selectedPeer.uid);
  const ref = db.collection('chats').doc(chatId).collection('messages');
  await ref.add({
    from: currentUser.uid,
    to: selectedPeer.uid,
    type,
    text: trimmed,
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  });
}

// --- Calculator interactions ---
function updateDisplay() { calcDisplay.textContent = inputBuffer || '0'; }

function handleKey(key) {
  if (key === 'C') {
    inputBuffer = '0';
    updateDisplay();
    return;
  }
  if (key === '=') {
    if (isLocked) {
      // treat input as passcode attempt (digits only)
      const candidate = (inputBuffer || '').replace(/\D/g, '');
      verifyPasscode(candidate);
      return;
    } else {
      inputBuffer = evaluateExpression(inputBuffer);
      updateDisplay();
      return;
    }
  }

  // Append key to buffer
  if (inputBuffer === '0' && /[0-9.]/.test(key)) inputBuffer = key;
  else inputBuffer += key;
  updateDisplay();
}

calcKeys.forEach((btn) => btn.addEventListener('click', () => handleKey(btn.dataset.key)));

// --- Auth modal ---
openAuthBtn.addEventListener('click', () => { authModal.showModal(); });

logoutBtn.addEventListener('click', async () => {
  try {
    if (currentUser) await setPresenceOffline(currentUser.uid);
  } catch {}
  await auth.signOut();
});

authModal.addEventListener('close', () => { showError(''); });

signInBtn.addEventListener('click', async () => {
  showError('');
  const email = emailEl.value.trim();
  const pass = passwordEl.value;
  if (!email || !pass) return showError('Enter email and password.');
  try {
    await auth.signInWithEmailAndPassword(email, pass);
    authModal.close();
  } catch (e) { showError(e.message || 'Sign in failed'); }
});

registerBtn.addEventListener('click', async () => {
  showError('');
  const email = emailEl.value.trim();
  const pass = passwordEl.value;
  const username = usernameEl.value.trim();
  const passcode = passcodeEl.value.trim();
  if (!email || !pass || !username || !/^\d{4,10}$/.test(passcode)) {
    return showError('Fill all fields. Passcode must be 4-10 digits.');
  }
  try {
    const cred = await auth.createUserWithEmailAndPassword(email, pass);
    const uid = cred.user.uid;
    const passcodeHash = await sha256(passcode);
    await db.collection('users').doc(uid).set({
      uid,
      email,
      username,
      passcodeHash,
      isOnline: true,
      lastActive: firebase.firestore.FieldValue.serverTimestamp(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    authModal.close();
  } catch (e) { showError(e.message || 'Registration failed'); }
});

// --- Passcode verification ---
async function verifyPasscode(code) {
  if (!currentUser || !currentUserDoc) return;
  if (!/^\d{4,10}$/.test(code)) {
    calcDisplay.textContent = 'Err';
    await sleep(700);
    inputBuffer = '0';
    updateDisplay();
    return;
  }
  const hash = await sha256(code);
  if (hash === currentUserDoc.passcodeHash) {
    unlockToChat();
  } else {
    calcDisplay.textContent = 'Err';
    await sleep(700);
    inputBuffer = '0';
    updateDisplay();
  }
}

function unlockToChat() {
  setHidden(calculatorScreen, true);
  setHidden(chatUI, false);
  setHidden(openAuthBtn, true);
  setHidden(logoutBtn, false);
  subscribeUsersList();
}

function lockToCalculator() {
  setHidden(calculatorScreen, false);
  setHidden(chatUI, true);
  setHidden(openAuthBtn, false);
  setHidden(logoutBtn, true);
  inputBuffer = '0';
  updateDisplay();
  clearMessages();
  usersList.innerHTML = '';
  if (usersUnsub) { usersUnsub(); usersUnsub = null; }
  if (msgUnsub) { msgUnsub(); msgUnsub = null; }
}

// --- Presence ---
window.addEventListener('beforeunload', () => {
  if (currentUser) {
    // navigator.sendBeacon is not available to Firestore; rely on async best-effort
    setPresenceOffline(currentUser.uid);
  }
});

// --- Firebase auth state ---
auth.onAuthStateChanged(async (user) => {
  currentUser = user;
  if (!user) {
    currentUserDoc = null;
    isLocked = false;
    meName.textContent = 'Guest';
    meStatus.textContent = 'Offline';
    setHidden(lockHint, true);
    lockToCalculator();
    return;
  }

  // Fetch profile
  const doc = await db.collection('users').doc(user.uid).get();
  currentUserDoc = doc.exists ? doc.data() : null;

  // If profile missing (user signed in but no doc), create a minimal one
  if (!currentUserDoc) {
    await db.collection('users').doc(user.uid).set({
      uid: user.uid,
      email: user.email || '',
      username: user.email?.split('@')[0] || 'user',
      isOnline: true,
      lastActive: firebase.firestore.FieldValue.serverTimestamp(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    currentUserDoc = (await db.collection('users').doc(user.uid).get()).data();
  }

  meName.textContent = currentUserDoc.username || (user.email?.split('@')[0] || 'Me');
  meStatus.textContent = 'Online';
  await setPresenceOnline(user.uid);

  // Enter lock state; require passcode to proceed
  isLocked = true;
  lockToCalculator();
  setHidden(lockHint, false);
});

// --- Message form ---
messageForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser || !selectedPeer) return;
  const text = messageInput.value;
  messageInput.value = '';
  await sendMessage(text);
});

// --- Search ---
userSearch.addEventListener('input', () => { subscribeUsersList(); });

// Initial display
updateDisplay();
