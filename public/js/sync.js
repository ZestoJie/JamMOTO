import { db } from "./firebase.js";
import { doc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Track last database state to avoid unnecessary updates
let lastDatabaseState = {};

export function calculateExpectedPlaybackSeconds(playback) {
  if (!playback) return 0;
  
  // If not playing, use the stored position
  if (!playback.isPlaying) return playback.positionSeconds || 0;
  
  // If playing, calculate position from startedAt timestamp
  const startedAtMillis = playback.startedAt?.toMillis?.() || Date.now();
  const elapsedSeconds = (Date.now() - startedAtMillis) / 1000;
  return (playback.positionSeconds || 0) + elapsedSeconds;
}

export function shouldCorrectDrift(playerTime, expectedTime) {
  return Math.abs(playerTime - expectedTime) > 1.5;
}

export async function updateRoomPlayback(roomId, payload) {
  const roomRef = doc(db, "rooms", roomId);
  
  // Build the update object - only include fields that are being changed
  const updates = {};
  
  // Always update videoId and isPlaying (these are the important state changes)
  if (payload.videoId !== lastDatabaseState.videoId) {
    updates['playback.videoId'] = payload.videoId;
    lastDatabaseState.videoId = payload.videoId;
  }
  
  if (payload.isPlaying !== lastDatabaseState.isPlaying) {
    updates['playback.isPlaying'] = payload.isPlaying;
    lastDatabaseState.isPlaying = payload.isPlaying;
  }
  
  // Only update position if explicitly provided (e.g., on play/pause to set checkpoint)
  if (payload.positionSeconds !== undefined) {
    updates['playback.positionSeconds'] = payload.positionSeconds;
    lastDatabaseState.positionSeconds = payload.positionSeconds;
  }
  
  // Always update startedAt when state changes (serves as reference point for elapsed time)
  if (Object.keys(updates).length > 0) {
    updates['playback.startedAt'] = serverTimestamp();
    
    await updateDoc(roomRef, updates);
  }
}
