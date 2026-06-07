# jamMOTO - Setup & Deployment Guide

## 🚀 Local Testing

### Option 1: Firebase Emulator (Recommended for Testing)
```bash
firebase emulators:start
```
Then visit: `http://localhost:5000`

### Option 2: Live Firebase (Current Setup)
1. Open `public/index.html` in browser directly or via local server
2. App connects to live Firebase project (`jammoto-d0dfb`)
3. Changes persist immediately

### Option 3: Simple HTTP Server
```bash
# Using Python 3
python -m http.server 8000

# Or using Node http-server
npx http-server -p 8000
```

Then visit: `http://localhost:8000/public/index.html`

---

## 📋 Before First Test

### Firestore Rules (Critical!)
Navigate to Firebase Console → Firestore → Rules and set:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    match /rooms/{roomId} {
      allow create: if request.auth.uid != null;
      allow read, update: if request.auth.uid != null;
      
      match /users/{uid} {
        allow create, read, update: if request.auth.uid != null;
        allow delete: if request.auth.uid == uid;
      }
      
      match /queue/{docId} {
        allow create, read, update: if request.auth.uid != null;
        allow delete: if request.auth.uid == resource.data.addedBy;
      }
    }
  }
}
```

### Enable Anonymous Auth
Firebase Console → Authentication → Sign-in method → Enable "Anonymous"

---

## 🎵 Spotify API Setup

### Without Spotify (App Still Works!)
- YouTube search/playback: ✅ Full functionality
- Spotify tab: ⚠️ Will show errors without auth

### With Spotify API (Optional)

**Step 1**: Create Spotify App
- Go to https://developer.spotify.com/dashboard
- Click "Create an App"
- Accept terms and create
- Copy `CLIENT_ID`

**Step 2**: Update `js/spotify.js`
```javascript
const CLIENT_ID = "paste_your_client_id_here";
```

**Step 3**: Choose Auth Method

#### Option A: Backend Proxy (RECOMMENDED)
Create `backend/spotify-proxy.js`:
```javascript
const express = require("express");
const axios = require("axios");
const app = express();

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;

app.get("/api/search", async (req, res) => {
  try {
    const token = await getToken();
    const response = await axios.get("https://api.spotify.com/v1/search", {
      headers: { Authorization: `Bearer ${token}` },
      params: { q: req.query.q, type: "track", limit: 10 }
    });
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

async function getToken() {
  const response = await axios.post(
    "https://accounts.spotify.com/api/token",
    new URLSearchParams({
      grant_type: "client_credentials",
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET
    })
  );
  return response.data.access_token;
}

app.listen(3000);
```

Then update `js/spotify.js`:
```javascript
export async function searchSpotify(query) {
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
  const data = await response.json();
  // ... rest of function
}
```

#### Option B: Direct Client Auth (Limited)
Update `js/spotify.js` to get token from Spotify directly (requires redirect).

---

## 🚀 Deployment to Firebase Hosting

### Step 1: Configure Firebase
```bash
firebase init hosting
# Follow prompts:
# - Public directory: public
# - Single-page app: No (unless using SPA framework)
# - GitHub Actions: Choose as needed
```

### Step 2: Update `firebase.json`
```json
{
  "hosting": {
    "public": "public",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  }
}
```

### Step 3: Deploy
```bash
firebase deploy --only hosting
```

### Access Deployed App
Visit: `https://jammoto-d0dfb.web.app`

---

## 🧪 Testing Checklist

### Localhost Setup
- [ ] Server running (Emulator / HTTP server)
- [ ] Can access `http://localhost:PORT/public/index.html`
- [ ] Firebase Emulator running (if using emulator)

### Anonymous Auth
- [ ] Open landing page
- [ ] Can create room
- [ ] Can join room with code
- [ ] Room loads without errors

### YouTube Functionality
- [ ] Can add YouTube URLs to queue
- [ ] Songs appear in queue
- [ ] Can vote on songs
- [ ] Host can play/pause/skip
- [ ] Playback syncs in real-time

### Users & Presence
- [ ] Display name generated on join
- [ ] Can see other users in room
- [ ] User count is correct
- [ ] "You" label appears for current user

### Spotify (Optional)
- [ ] Spotify tab appears
- [ ] Can search for tracks
- [ ] Search results show
- [ ] Can add Spotify tracks to queue
- [ ] Preview button works (if available)
- [ ] Spotify link button works

### Error Handling
- [ ] Invalid room code shows error
- [ ] Non-existent room shows error
- [ ] Network errors display message
- [ ] No localStorage errors in console

---

## 🐛 Common Issues

### "The requested module './user.js' does not provide an export named 'listenRoomUsers'"
✅ **FIXED** - user.js now has all required exports

### "localStorage is not defined"
✅ **FIXED** - all localStorage removed, now using Firestore

### Spotify search doesn't work
- [ ] Check if CLIENT_ID is set in `js/spotify.js`
- [ ] Browser console for CORS errors
- [ ] Use backend proxy for full API access

### Real-time updates not working
- [ ] Check Firestore rules allow reads/writes
- [ ] Check Firebase connection
- [ ] Check browser console for errors

### Host controls disabled
- [ ] Reload page (session state issue)
- [ ] Verify user is host (check room header)

---

## 📊 Firestore Structure

```
jammoto-d0dfb
├── rooms/
│   ├── {roomId}/
│   │   ├── createdAt: timestamp
│   │   ├── hostId: uid
│   │   ├── playback:
│   │   │   ├── isPlaying: boolean
│   │   │   ├── positionSeconds: number
│   │   │   ├── startedAt: timestamp
│   │   │   └── videoId: string
│   │   ├── users/
│   │   │   └── {uid}/
│   │   │       ├── uid: string
│   │   │       ├── name: string
│   │   │       ├── isHost: boolean
│   │   │       ├── joinedAt: timestamp
│   │   │       └── lastSeen: timestamp
│   │   └── queue/
│   │       └── {docId}/
│   │           ├── type: "youtube" | "spotify"
│   │           ├── title: string
│   │           ├── artist: string
│   │           ├── votes: number
│   │           ├── addedBy: uid
│   │           ├── addedByName: string
│   │           ├── createdAt: timestamp
│   │           └── ...
```

---

## ⚡ Performance Tips

1. **Minimize Firestore Reads**
   - Use onSnapshot for real-time listeners
   - Don't poll unnecessarily

2. **Batch Updates**
   - Queue updates debounced (800ms)
   - Presence updates throttled (12s)

3. **Optimize Rendering**
   - UI updates only on data change
   - Hash comparison prevents re-renders

4. **Monitor Usage**
   - Firebase Console → Usage
   - Adjust debounce/throttle as needed

---

## 🔒 Security Notes

- All data in Firestore (no localStorage)
- Anonymous auth only (no account needed)
- User names are random (privacy)
- Firestore rules enforce auth
- CORS headers set by Firebase

---

## 📞 Support

For issues:
1. Check browser console for errors
2. Check Firebase Firestore rules
3. Verify Firebase project settings
4. Test with emulator first
5. Check network tab for request errors

