import { db } from "./firebase.js";
import { ensureAnonymousAuth } from "./auth.js";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { randomName, throttle } from "./utils.js";

const PRESENCE_INTERVAL_MS = 12000;
const STALE_THRESHOLD_MS = 30000;

let currentUser = null;
let presenceTimer = null;
let usersUnsubscribe = null;

export function getCurrentUser() {
  return currentUser;
}

export async function signInAndJoinRoom(roomId, options = {}) {
  const authUser = await ensureAnonymousAuth();
  const userRef = doc(db, "rooms", roomId, "users", authUser.uid);
  
  const userSnap = await getDoc(userRef);
  let user;
  
  if (userSnap.exists()) {
    user = userSnap.data();
    await updateDoc(userRef, { lastSeen: serverTimestamp() });
  } else {
    user = {
      uid: authUser.uid,
      name: randomName(),
      isHost: options.isHost || false,
      joinedAt: serverTimestamp(),
      lastSeen: serverTimestamp()
    };
    await setDoc(userRef, user);
  }
  
  currentUser = { ...user, uid: authUser.uid };
  startPresenceUpdates(roomId);
  
  return currentUser;
}

export function listenRoomUsers(roomId, callback) {
  const usersRef = collection(db, "rooms", roomId, "users");
  
  usersUnsubscribe = onSnapshot(usersRef, snapshot => {
    const users = snapshot.docs.map(docSnap => ({
      uid: docSnap.id,
      ...docSnap.data()
    }));
    callback(users);
  });
  
  return usersUnsubscribe;
}

export function stopPresenceUpdates() {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
  if (usersUnsubscribe) {
    usersUnsubscribe();
    usersUnsubscribe = null;
  }
}

function startPresenceUpdates(roomId) {
  stopPresenceUpdates();
  
  const updatePresence = throttle(async () => {
    if (!currentUser) return;
    try {
      const userRef = doc(db, "rooms", roomId, "users", currentUser.uid);
      await updateDoc(userRef, { lastSeen: serverTimestamp() });
    } catch (error) {
      console.error("Presence update failed:", error);
    }
  }, PRESENCE_INTERVAL_MS);
  
  presenceTimer = setInterval(updatePresence, PRESENCE_INTERVAL_MS);
}