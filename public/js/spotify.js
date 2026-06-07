// Spotify API setup
const SPOTIFY_API_BASE = "https://api.spotify.com/v1";
// ⚠️ TO ENABLE SPOTIFY: Replace these with your actual credentials from https://developer.spotify.com/dashboard
const CLIENT_ID = "YOUR_SPOTIFY_CLIENT_ID"; 
const CLIENT_SECRET = "YOUR_SPOTIFY_CLIENT_SECRET";

let accessToken = null;
let tokenExpiry = null;
let credentialsConfigured = false;

// Check if Spotify credentials are properly configured
function isSpotifyConfigured() {
  return CLIENT_ID && CLIENT_ID !== "YOUR_SPOTIFY_CLIENT_ID" && 
         CLIENT_SECRET && CLIENT_SECRET !== "YOUR_SPOTIFY_CLIENT_SECRET";
}

export async function searchSpotify(query) {
  if (!query || query.trim().length === 0) {
    return [];
  }

  if (!isSpotifyConfigured()) {
    console.warn("Spotify not configured. To enable: 1) Go to https://developer.spotify.com/dashboard 2) Create an app 3) Copy CLIENT_ID and CLIENT_SECRET 4) Update spotify.js");
    return [];
  }

  try {
    const token = await getSpotifyToken();
    if (!token) {
      console.error("Failed to get Spotify auth token");
      return [];
    }

    const response = await fetch(
      `${SPOTIFY_API_BASE}/search?q=${encodeURIComponent(query)}&type=track&limit=10`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {
      console.error("Spotify search failed:", response.status, response.statusText);
      return [];
    }

    const data = await response.json();
    return (data.tracks?.items || []).map(track => ({
      spotifyId: track.id,
      title: track.name,
      artist: track.artists.map(a => a.name).join(", "),
      album: track.album.name,
      thumbnail: track.album.images[0]?.url || null,
      duration: Math.floor(track.duration_ms / 1000),
      previewUrl: track.preview_url || null,
      externalUrl: track.external_urls?.spotify || null
    }));
  } catch (error) {
    console.error("Spotify search error:", error);
    return [];
  }
}

async function getSpotifyToken() {
  // Check if token is still valid
  if (accessToken && tokenExpiry && Date.now() < tokenExpiry) {
    return accessToken;
  }

  try {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error("Spotify token error:", errorData);
      throw new Error(`Spotify auth failed: ${errorData.error_description || response.statusText}`);
    }

    const data = await response.json();
    accessToken = data.access_token;
    tokenExpiry = Date.now() + (data.expires_in * 1000);
    return accessToken;
  } catch (error) {
    console.error("Could not get Spotify token:", error);
    return null;
  }
}

export async function getSpotifyTrack(spotifyId) {
  try {
    const response = await fetch(`${SPOTIFY_API_BASE}/tracks/${spotifyId}`, {
      headers: {
        Authorization: `Bearer ${await getSpotifyToken()}`
      }
    });

    if (!response.ok) return null;

    const track = await response.json();
    return {
      spotifyId: track.id,
      title: track.name,
      artist: track.artists.map(a => a.name).join(", "),
      album: track.album.name,
      thumbnail: track.album.images[0]?.url || null,
      duration: Math.floor(track.duration_ms / 1000),
      previewUrl: track.preview_url || null,
      externalUrl: track.external_urls?.spotify || null
    };
  } catch (error) {
    console.error("Failed to get Spotify track:", error);
    return null;
  }
}

export function openSpotifyLink(externalUrl) {
  if (externalUrl) {
    window.open(externalUrl, "_blank");
  }
}

export function playSpotifyPreview(previewUrl) {
  if (!previewUrl) {
    console.warn("No preview URL available for this track");
    return null;
  }

  const audio = new Audio(previewUrl);
  audio.play().catch(err => {
    console.warn("Preview playback failed:", err);
  });
  return audio;
}
