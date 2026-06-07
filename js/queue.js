import { db } from "./firebase.js";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getCurrentUser } from "./user.js";
import { parseSongLink } from "./utils.js";

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
const VOTE_COOLDOWN_MS = 1200;
const voteCooldown = new Map();

export function listenQueue(roomId, callback) {
  const queueRef = collection(db, "rooms", roomId, "queue");
  const queueQuery = query(queueRef, orderBy("votes", "desc"), orderBy("createdAt", "asc"));

  return onSnapshot(queueQuery, snapshot => {
    const queue = snapshot.docs.map(docSnap => ({
      id: docSnap.id,
      ...docSnap.data()
    }));
    callback(queue);
  });
}

export async function addSongToQueue(roomId, url) {
  const parsed = parseSongLink(url);
  if (!parsed) {
    throw new Error("Only YouTube and Spotify links are supported.");
  }

  // Validate YouTube video IDs are valid format
  if (parsed.type === "youtube" && (!parsed.sourceId || parsed.sourceId.length !== 11)) {
    throw new Error("Invalid YouTube video ID. Please check the URL.");
  }

  const user = getCurrentUser();
  if (!user) {
    throw new Error("User not authenticated");
  }

  const queueRef = collection(db, "rooms", roomId, "queue");
  const now = Date.now();
  const cutoff = Timestamp.fromMillis(now - DUPLICATE_WINDOW_MS);

  const duplicateSnapshot = await getDocs(
    query(
      queueRef,
      where("sourceId", "==", parsed.sourceId),
      where("createdAt", ">=", cutoff)
    )
  );

  if (!duplicateSnapshot.empty) {
    throw new Error("This track was already added recently.");
  }

  const videoId = parsed.type === "youtube" ? parsed.sourceId : null;
  console.log("Adding song to queue:", { type: parsed.type, videoId, sourceId: parsed.sourceId });

  await addDoc(queueRef, {
    type: parsed.type,
    source: parsed.type,
    sourceId: parsed.sourceId,
    title: parsed.title || "Unknown Track",
    url: url.trim(),
    videoId: videoId,
    spotifyId: parsed.type === "spotify" ? parsed.sourceId : null,
    thumbnail: parsed.thumbnail || null,
    artist: parsed.artist || "Unknown Artist",
    votes: 0,
    addedBy: user.uid,
    addedByName: user.name,
    createdAt: serverTimestamp()
  });
}

export async function voteSong(roomId, songId) {
  const userKey = `${songId}:${roomId}`;
  if (voteCooldown.has(userKey)) {
    throw new Error("Hold up — vote again in a second.");
  }

  voteCooldown.set(userKey, true);
  setTimeout(() => voteCooldown.delete(userKey), VOTE_COOLDOWN_MS);

  const songRef = doc(db, "rooms", roomId, "queue", songId);

  await runTransaction(db, async transaction => {
    const songSnap = await transaction.get(songRef);
    if (!songSnap.exists()) {
      throw new Error("Song no longer exists.");
    }

    const currentVotes = songSnap.data().votes || 0;
    transaction.update(songRef, {
      votes: currentVotes + 1
    });
  });
}
