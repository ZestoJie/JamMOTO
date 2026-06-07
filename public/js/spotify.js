// Public Spotify API access (no auth needed for search, limited results)
const SPOTIFY_API_BASE = "https://api.spotify.com/v1";
const CLIENT_ID = "YOUR_SPOTIFY_CLIENT_ID";
const REDIRECT_URI = window.location.origin + window.location.pathname;
const SCOPES = ["user-read-private"];

let accessToken = null;
let tokenExpiry = null;

export async function searchSpotify(query) {
  if (!query || query.trim().length === 0) {
    return [];
  }

  try {
    // Using public Spotify Web API (no auth required for search if we use proper endpoints)
    const response = await fetch(
      `${SPOTIFY_API_BASE}/search?q=${encodeURIComponent(query)}&type=track&limit=10`,
      {
        headers: {
          Authorization: `Bearer ${await getSpotifyToken()}`
        }
      }
    );

    if (!response.ok) {
      console.error("Spotify search failed:", response.status);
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
    // This is a simplified approach - in production you'd want proper OAuth flow
    // For now, we'll assume the app will use public Spotify endpoints
    // or you'll set up a backend proxy
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: CLIENT_ID,
        client_secret: "YOUR_SPOTIFY_CLIENT_SECRET"
      })
    });

    if (!response.ok) {
      throw new Error("Failed to get Spotify token");
    }

    const data = await response.json();
    accessToken = data.access_token;
    tokenExpiry = Date.now() + (data.expires_in * 1000);
    return accessToken;
  } catch (error) {
    console.warn("Could not authenticate with Spotify:", error);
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
