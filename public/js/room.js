import { db } from "./firebase.js";
import { ensureAnonymousAuth } from "./auth.js";
import { signInAndJoinRoom, listenRoomUsers, stopPresenceUpdates, getCurrentUser } from "./user.js";
import { listenQueue, addSongToQueue, voteSong } from "./queue.js";
import { searchSpotify, openSpotifyLink, playSpotifyPreview } from "./spotify.js";
import { initPlayer, loadPlayback, playVideo, pauseVideo, getCurrentTime, getLoadedVideoId } from "./player.js";
import { updateRoomPlayback, calculateExpectedPlaybackSeconds, shouldCorrectDrift } from "./sync.js";
import { renderUsers, renderQueue, setRoomHeader, showRoomMessage, showRoomError, toggleHostControls } from "./ui.js";
import { isRoomCodeValid, debounce } from "./utils.js";
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  collection,
  addDoc,
  query,
  where,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let roomId = new URLSearchParams(location.search).get("id");
let roomDocUnsubscribe = null;
let queueUnsubscribe = null;
let usersUnsubscribe = null;
let currentPlayback = null;
let currentQueue = [];
let currentUser = null;
let readyToSync = false;

export async function createRoom() {
  console.log("createRoom() called");
  try {
    const authUser = await ensureAnonymousAuth();
    console.log("authUser:", authUser);
    const id = generateCode();
    console.log("generated code:", id);
    const roomRef = doc(db, "rooms", id);
    console.log("creating room document");

    await setDoc(roomRef, {
      hostId: authUser.uid,
      createdAt: serverTimestamp(),
      playback: {
        videoId: null,
        isPlaying: false,
        positionSeconds: 0,
        startedAt: null
      }
    });
    console.log("room created successfully, navigating");
    location.href = `room.html?id=${id}`;
  } catch (error) {
    console.error("createRoom error:", error);
    throw error;
  }
}

export async function joinRoom(code) {
  if (!isRoomCodeValid(code)) {
    return alert("Invalid room code. Try a 5-character code.");
  }

  const roomRef = doc(db, "rooms", code);
  const snapshot = await getDoc(roomRef);

  if (!snapshot.exists()) {
    return alert("Room not found. Double-check the code.");
  }

  location.href = `room.html?id=${code}`;
}

async function loadRoom() {
  if (!roomId || !isRoomCodeValid(roomId)) {
    showRoomError("Room code invalid. Redirecting home...");
    setTimeout(() => {
      // Clear room ID to prevent re-triggering loadRoom if redirected back
      roomId = null;
      window.location.href = "/";
    }, 3000);
    return;
  }

  const roomRef = doc(db, "rooms", roomId);
  const snapshot = await getDoc(roomRef);

  if (!snapshot.exists()) {
    showRoomError("Room not found. Redirecting home...");
    setTimeout(() => {
      roomId = null;
      window.location.href = "/";
    }, 3000);
    return;
  }

  const room = snapshot.data();
  const authUser = await ensureAnonymousAuth();
  const isHost = authUser.uid === room.hostId;

  currentUser = await signInAndJoinRoom(roomId, { isHost });
  setRoomHeader(roomId, currentUser.name, currentUser.isHost);
  toggleHostControls(currentUser.isHost);

  usersUnsubscribe = listenRoomUsers(roomId, activeUsers => {
    renderUsers(activeUsers, currentUser.uid);
  });

  queueUnsubscribe = listenQueue(roomId, queue => {
    currentQueue = queue;
    renderQueue(queue, currentUser.isHost, handleVoteClick);
  });

  roomDocUnsubscribe = onSnapshot(roomRef, snapshot => {
    if (!snapshot.exists()) {
      showRoomError("Room closed. Redirecting...");
      cleanupRoom();
      setTimeout(() => {
        roomId = null;
        window.location.href = "/";
      }, 3000);
      return;
    }

    const roomData = snapshot.data();
    currentPlayback = roomData.playback || {
      videoId: null,
      isPlaying: false,
      positionSeconds: 0,
      startedAt: null
    };
    syncPlaybackToPlayer(currentPlayback);
  });

  initPlayer("player", handlePlayerStateChange).then(() => {
    readyToSync = true;
    syncPlaybackToPlayer(currentPlayback);
  });

  attachUIHandlers();
  window.addEventListener("beforeunload", cleanupRoom);
}

function cleanupRoom() {
  stopPresenceUpdates();
  roomDocUnsubscribe?.();
  queueUnsubscribe?.();
  usersUnsubscribe?.();
}

function attachUIHandlers() {
  const addButton = document.getElementById("addBtn");
  const songInput = document.getElementById("songInput");
  const playButton = document.getElementById("playBtn");
  const pauseButton = document.getElementById("pauseBtn");
  const skipButton = document.getElementById("skipBtn");
  
  // Tab switching
  const tabButtons = document.querySelectorAll(".tab-btn");
  tabButtons.forEach(btn => {
    btn.addEventListener("click", (e) => {
      tabButtons.forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(tc => tc.classList.remove("active"));
      e.target.classList.add("active");
      const tabId = e.target.dataset.tab;
      document.getElementById(`${tabId}-tab`).classList.add("active");
    });
  });

  // YouTube handler
  addButton.addEventListener("click", async () => {
    const url = songInput.value.trim();
    if (!url) {
      return showRoomMessage("Enter a valid YouTube URL.", "error");
    }

    addButton.disabled = true;
    try {
      await addSongToQueue(roomId, url);
      songInput.value = "";
      showRoomMessage("Song added to queue.", "success");
    } catch (error) {
      showRoomMessage(error.message, "error");
    } finally {
      addButton.disabled = false;
    }
  });

  // Spotify search
  const spotifySearchBtn = document.getElementById("spotifySearchBtn");
  const spotifySearchInput = document.getElementById("spotifySearchInput");
  const spotifyResults = document.getElementById("spotifyResults");

  const performSearch = debounce(async () => {
    const query = spotifySearchInput.value.trim();
    if (!query) {
      spotifyResults.innerHTML = "";
      return;
    }

    spotifySearchBtn.disabled = true;
    spotifyResults.innerHTML = "<div class='loading'>Searching...</div>";

    try {
      const results = await searchSpotify(query);
      if (!results.length) {
        // Check if this is likely due to unconfigured credentials
        spotifyResults.innerHTML = `
          <div class='no-results'>
            <p>No tracks found or Spotify not configured.</p>
            <p style='font-size: 0.9em; color: #888; margin-top: 8px;'>
              To enable Spotify search:<br>
              1. Go to <a href='https://developer.spotify.com/dashboard' target='_blank'>developer.spotify.com/dashboard</a><br>
              2. Create an app and get CLIENT_ID & CLIENT_SECRET<br>
              3. Update js/spotify.js with your credentials<br>
              For now, use YouTube tab to add songs.
            </p>
          </div>
        `;
        return;
      }

      spotifyResults.innerHTML = results
        .map(track => `
          <div class="spotify-result-item">
            <div class="result-info">
              <div class="result-title">${escapeHtml(track.title)}</div>
              <div class="result-meta">${escapeHtml(track.artist)}</div>
            </div>
            <div class="result-actions">
              ${track.previewUrl ? `<button class="preview-btn" data-preview-url="${escapeHtml(track.previewUrl)}">🔊</button>` : ""}
              <button class="add-spotify-btn" data-spotify-id="${track.spotifyId}" data-title="${escapeHtml(track.title)}" data-artist="${escapeHtml(track.artist)}">+</button>
              ${track.externalUrl ? `<button class="open-spotify-btn" data-url="${escapeHtml(track.externalUrl)}">⧉</button>` : ""}
            </div>
          </div>
        `)
        .join("");

      // Preview button listeners
      spotifyResults.querySelectorAll(".preview-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          playSpotifyPreview(btn.dataset.previewUrl);
        });
      });

      // Add to queue button listeners
      spotifyResults.querySelectorAll(".add-spotify-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
          btn.disabled = true;
          try {
            await addSpotifyToQueue(roomId, btn.dataset.spotifyId, btn.dataset.title, btn.dataset.artist);
            showRoomMessage("Spotify track added to queue.", "success");
            spotifySearchInput.value = "";
            spotifyResults.innerHTML = "";
          } catch (error) {
            showRoomMessage(error.message, "error");
          } finally {
            btn.disabled = false;
          }
        });
      });

      // Open Spotify link button listeners
      spotifyResults.querySelectorAll(".open-spotify-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          openSpotifyLink(btn.dataset.url);
        });
      });
    } catch (error) {
      spotifyResults.innerHTML = `<div class='error'>Search failed: ${error.message}</div>`;
    } finally {
      spotifySearchBtn.disabled = false;
    }
  }, 300);

  spotifySearchInput.addEventListener("input", performSearch);
  spotifySearchBtn.addEventListener("click", performSearch);

  // Playback controls
  playButton.addEventListener("click", async () => {
    if (!currentUser?.isHost) {
      return showRoomMessage("Only the host may control playback.", "error");
    }
    await handleHostPlay();
  });

  pauseButton.addEventListener("click", async () => {
    if (!currentUser?.isHost) {
      return showRoomMessage("Only the host may control playback.", "error");
    }
    await handleHostPause();
  });

  skipButton.addEventListener("click", async () => {
    if (!currentUser?.isHost) {
      return showRoomMessage("Only the host may skip songs.", "error");
    }
    await handleHostSkip();
  });
}

async function addSpotifyToQueue(roomId, spotifyId, title, artist) {
  const user = getCurrentUser();
  if (!user) {
    throw new Error("User not authenticated");
  }

  const queueRef = collection(db, "rooms", roomId, "queue");
  
  const duplicateSnapshot = await getDocs(
    query(queueRef, where("spotifyId", "==", spotifyId))
  );

  if (!duplicateSnapshot.empty) {
    throw new Error("This track is already in the queue.");
  }

  await addDoc(queueRef, {
    type: "spotify",
    source: "spotify",
    sourceId: spotifyId,
    spotifyId: spotifyId,
    videoId: null,
    title: title,
    artist: artist,
    url: `https://open.spotify.com/track/${spotifyId}`,
    thumbnail: null,
    votes: 0,
    addedBy: user.uid,
    addedByName: user.name,
    createdAt: serverTimestamp()
  });
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function handleHostPlay() {
  const targetSong = getNextSong();
  if (!targetSong) {
    return showRoomMessage("No song is queued yet.", "error");
  }

  if (targetSong.type === "spotify") {
    return showRoomMessage("Spotify playback is not supported in this player.", "error");
  }

  // Only update the important state: videoId and isPlaying
  // positionSeconds is omitted - it will remain at the pause point or 0 from last update
  await updateRoomPlayback(roomId, {
    videoId: targetSong.videoId,
    isPlaying: true,
    positionSeconds: 0  // Start from beginning for new song
  });
}

async function handleHostPause() {
  const position = getCurrentTime();
  
  // Only update isPlaying and save current position as checkpoint
  // videoId doesn't change when pausing
  await updateRoomPlayback(roomId, {
    videoId: currentPlayback?.videoId || null,
    isPlaying: false,
    positionSeconds: position  // Save checkpoint for resume
  });
  pauseVideo();
}

async function handleHostSkip() {
  const nextSong = getNextSong();
  if (!nextSong || nextSong.videoId === currentPlayback?.videoId) {
    return showRoomMessage("No next song available.", "error");
  }

  if (nextSong.type === "spotify") {
    return showRoomMessage("Skipping to Spotify is not supported in this player.", "error");
  }

  // Only update videoId and reset position for new song
  await updateRoomPlayback(roomId, {
    videoId: nextSong.videoId,
    isPlaying: true,
    positionSeconds: 0  // Start from beginning
  });
}

function getNextSong() {
  if (!currentQueue.length) return null;
  if (!currentPlayback?.videoId) return currentQueue[0];
  return currentQueue.find(item => item.videoId !== currentPlayback.videoId) || currentQueue[0];
}

async function handleVoteClick(songId) {
  try {
    await voteSong(roomId, songId);
  } catch (error) {
    showRoomMessage(error.message, "error");
  }
}

async function syncPlaybackToPlayer(playback) {
  if (!readyToSync) return;

  const videoId = playback?.videoId || null;
  const expectedSeconds = calculateExpectedPlaybackSeconds(playback);

  if (!videoId) {
    console.log("No videoId in playback state, skipping player sync");
    return;
  }

  console.log("Syncing playback:", { videoId, expectedSeconds, isPlaying: playback.isPlaying });
  
  try {
    await loadPlayback(videoId, expectedSeconds, playback.isPlaying);
  } catch (error) {
    console.error("Error loading playback:", error);
    showRoomError(`Playback error: ${error.message}`);
    return;
  }

  if (!currentUser?.isHost) {
    const currentSeconds = getCurrentTime();
    if (shouldCorrectDrift(currentSeconds, expectedSeconds)) {
      console.log("Correcting playback drift");
      await loadPlayback(videoId, expectedSeconds, playback.isPlaying);
    }
  }
}

async function handlePlayerStateChange(event) {
  // IMPORTANT: Only guests respond to player state changes!
  // The host must NEVER update Firestore from state changes - that creates a sync loop
  // where state change -> Firestore update -> snapshot listener -> sync function -> video reset
  // Hosts should ONLY use explicit button handlers (play, pause, skip)
  if (currentUser?.isHost) {
    console.log("Host player state change ignored - host only updates via button actions");
    return;
  }
  
  // Guests should not update Firestore either - they listen to host's updates
  console.log("Guest player state change ignored - guests sync from Firestore");
  
  // REMOVED: The following code that was causing the playback reset loop:
  // - Hosts updating Firestore on PLAYING state
  // - Hosts updating Firestore on PAUSED state  
  // - Hosts auto-skipping on ENDED state
  //
  // These should ONLY happen via explicit host button actions in:
  // - handleHostPlay() 
  // - handleHostPause()
  // - handleHostSkip()
}

function formatHostLabel(isHost) {
  return isHost ? "Host" : "Guest";
}

function generateCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Only initialize room loading if we have a room ID in the URL
if (roomId) {
  loadRoom();
}
