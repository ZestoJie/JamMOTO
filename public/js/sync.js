import { db } from "./firebase.js";
import { doc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { debounce } from "./utils.js";

export function calculateExpectedPlaybackSeconds(playback) {
  if (!playback) return 0;
  const base = playback.positionSeconds || 0;
  if (!playback.isPlaying) return base;
  const startedAtMillis = playback.startedAt?.toMillis?.() || Date.now();
  return base + (Date.now() - startedAtMillis) / 1000;
}

export function shouldCorrectDrift(playerTime, expectedTime) {
  return Math.abs(playerTime - expectedTime) > 1.5;
}

const updatePlayback = debounce(async (roomId, payload) => {
  const roomRef = doc(db, "rooms", roomId);
  await updateDoc(roomRef, {
    playback: {
      videoId: payload.videoId,
      isPlaying: payload.isPlaying,
      positionSeconds: payload.positionSeconds,
      startedAt: serverTimestamp()
    }
  });
}, 800);

export async function updateRoomPlayback(roomId, payload) {
  return updatePlayback(roomId, payload);
}
