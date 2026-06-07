let player = null;
let loadedVideoId = null;
let readyResolve;
export const playerReady = new Promise(resolve => {
  readyResolve = resolve;
});

export function initPlayer(elementId, onStateChange) {
  if (window.YT && window.YT.Player) {
    createPlayer(elementId, onStateChange);
  } else {
    window.onYouTubeIframeAPIReady = () => createPlayer(elementId, onStateChange);
  }
  return playerReady;
}

function createPlayer(elementId, onStateChange) {
  if (player) {
    readyResolve(player);
    return;
  }

  player = new YT.Player(elementId, {
    height: "360",
    width: "100%",
    playerVars: {
      controls: 1,
      modestbranding: 1,
      rel: 0,
      iv_load_policy: 3,
      autoplay: 0,
      fs: 1
    },
    events: {
      onReady: () => readyResolve(player),
      onStateChange: event => {
        if (typeof onStateChange === "function") {
          onStateChange(event);
        }
      },
      onError: error => {
        console.error("YouTube Player Error:", error.data, "Details:", error);
        const errorMessages = {
          2: "Invalid video parameter",
          5: "HTML5 player error",
          100: "Video not found or is restricted",
          101: "Video owner does not allow embedding",
          150: "Same as 101"
        };
        const message = errorMessages[error.data] || `Error code: ${error.data}`;
        console.error("YouTube playback error:", message);
      }
    }
  });
}

export async function loadPlayback(videoId, startSeconds, autoplay) {
  await playerReady;
  
  // Validate videoId format (YouTube IDs are 11 alphanumeric characters)
  if (!videoId || typeof videoId !== 'string' || videoId.length !== 11) {
    console.error("Invalid videoId:", videoId, "Length:", videoId?.length);
    return;
  }
  
  if (!player) {
    console.error("Player not initialized");
    return;
  }
  
  const currentVideoId = loadedVideoId;
  const currentTime = player.getCurrentTime();

  if (videoId !== currentVideoId) {
    console.log(`Loading new video: ${videoId} at ${startSeconds}s`);
    loadedVideoId = videoId;
    player.loadVideoById({ videoId, startSeconds, suggestedQuality: "large" });
    
    // Give the player a moment to load the video before controlling playback
    await new Promise(resolve => setTimeout(resolve, 500));
    
    if (autoplay) {
      player.playVideo();
    } else {
      player.pauseVideo();
    }
    return;
  }

  // Same video is already loaded, just seek if needed
  if (Math.abs(currentTime - startSeconds) > 1.5) {
    console.log(`Seeking to ${startSeconds}s (current: ${currentTime}s)`);
    player.seekTo(startSeconds, true);
    // Wait for seek to complete
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  if (autoplay) {
    player.playVideo();
  } else {
    player.pauseVideo();
  }
}

export function playVideo() {
  if (player) player.playVideo();
}

export function pauseVideo() {
  if (player) player.pauseVideo();
}

export function getCurrentTime() {
  return player ? player.getCurrentTime() : 0;
}

export function getLoadedVideoId() {
  return loadedVideoId;
}
