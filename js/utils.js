const YOUTUBE_REGEX = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|v\/|.*[?&]v=))([A-Za-z0-9_-]{11})/;
const SPOTIFY_TRACK_REGEX = /(?:open\.spotify\.com\/track\/|spotify:track:)([A-Za-z0-9]{22})/;
const SPOTIFY_PLAYLIST_REGEX = /(?:open\.spotify\.com\/playlist\/|spotify:playlist:)([A-Za-z0-9]{22})/;

const NAMES = ["Nova", "Echo", "Zen", "Luna", "Kai", "Milo", "Vex", "Aria", "Neo", "Jax"];

export function randomName() {
  const label = NAMES[Math.floor(Math.random() * NAMES.length)];
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${label}-${suffix}`;
}

export function parseSongLink(value) {
  const sanitized = String(value || "").trim();
  if (!sanitized) {
    return null;
  }

  const youTubeMatch = sanitized.match(YOUTUBE_REGEX);
  if (youTubeMatch) {
    const videoId = youTubeMatch[1];
    if (videoId.length !== 11) {
      console.error("Invalid YouTube video ID length:", videoId.length, "ID:", videoId);
      return null;
    }
    console.log("Parsed YouTube video ID:", videoId);
    return {
      type: "youtube",
      sourceId: videoId,
      title: `YouTube • ${videoId}`
    };
  }

  const trackMatch = sanitized.match(SPOTIFY_TRACK_REGEX);
  if (trackMatch) {
    return {
      type: "spotify",
      sourceId: trackMatch[1],
      title: `Spotify track • ${trackMatch[1]}`
    };
  }

  const playlistMatch = sanitized.match(SPOTIFY_PLAYLIST_REGEX);
  if (playlistMatch) {
    return {
      type: "spotify",
      sourceId: playlistMatch[1],
      title: `Spotify playlist • ${playlistMatch[1]}`
    };
  }

  return null;
}

export function isRoomCodeValid(code) {
  return /^[A-Z0-9]{5}$/.test(String(code || ""));
}

export function debounce(fn, delay) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function throttle(fn, delay) {
  let lastCall = 0;
  let timeoutId = null;
  return (...args) => {
    const now = Date.now();
    if (now - lastCall >= delay) {
      lastCall = now;
      fn(...args);
      return;
    }
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      lastCall = Date.now();
      fn(...args);
    }, delay - (now - lastCall));
  };
}
