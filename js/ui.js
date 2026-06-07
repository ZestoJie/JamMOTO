export function setRoomHeader(roomId, displayName, isHost) {
  const roomEl = document.getElementById("roomId");
  if (roomEl) roomEl.textContent = roomId;
  let statusEl = document.getElementById("roomStatus");
  if (!statusEl) {
    statusEl = document.createElement("div");
    statusEl.id = "roomStatus";
    statusEl.className = "room-status";
    roomEl?.after(statusEl);
  }
  statusEl.textContent = `${displayName} • ${isHost ? "Host" : "Guest"}`;
}

export function toggleHostControls(isHost) {
  document.body.classList.toggle("host-mode", !!isHost);
}

export function showRoomMessage(message, type = "info") {
  let messageEl = document.getElementById("roomMessage");
  if (!messageEl) {
    messageEl = document.createElement("div");
    messageEl.id = "roomMessage";
    messageEl.className = "room-message";
    const container = document.querySelector(".room") || document.body;
    container.prepend(messageEl);
  }
  messageEl.textContent = message;
  messageEl.className = `room-message ${type}`;
  if (type === "success") {
    setTimeout(() => {
      if (messageEl.textContent === message) {
        messageEl.textContent = "";
      }
    }, 4000);
  }
}

export function showRoomError(message) {
  showRoomMessage(message, "error");
}

export function renderUsers(users, currentUid) {
  const usersEl = document.getElementById("users");
  if (!usersEl) return;

  usersEl.innerHTML = `
    <div class="panel-heading">
      <span>Users</span>
      <span>${users.length} online</span>
    </div>
  `;

  users.forEach(user => {
    const youLabel = user.uid === currentUid ? " (you)" : "";
    usersEl.innerHTML += `
      <div class="user-row ${user.isHost ? "user-host" : ""}">
        <div class="user-name">${escapeHtml(user.name)}${youLabel}</div>
        <div class="user-meta">${user.isHost ? "Host" : "Guest"}</div>
      </div>
    `;
  });
}

export function renderQueue(queue, isHost, voteHandler) {
  const queueEl = document.getElementById("queue");
  if (!queueEl) return;

  const hash = queue.map(item => `${item.id}:${item.votes}:${item.type}`).join("|");
  if (queueEl.dataset.hash === hash) return;
  queueEl.dataset.hash = hash;

  if (!queue.length) {
    queueEl.innerHTML = `<div class="queue-empty">No songs yet. Add one to start the party.</div>`;
    return;
  }

  queueEl.innerHTML = queue
    .map(item => {
      const isSpotify = item.type === "spotify";
      const tag = isSpotify ? "Spotify" : "YouTube";
      return `
        <article class="queue-item">
          <div>
            <div class="queue-title">${escapeHtml(item.title)}</div>
            <div class="queue-meta">${escapeHtml(item.addedByName)} • ${tag}</div>
          </div>
          <div class="queue-actions">
            <button class="vote-btn" data-song-id="${item.id}">▲ ${item.votes}</button>
          </div>
        </article>
      `;
    })
    .join("");

  queueEl.querySelectorAll(".vote-btn").forEach(button => {
    button.addEventListener("click", event => {
      const songId = event.currentTarget.dataset.songId;
      if (songId) voteHandler(songId);
    });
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
