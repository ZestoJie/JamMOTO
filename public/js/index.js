import { createRoom, joinRoom } from "./room.js";

const joinButton = document.getElementById("joinRoomBtn");
const createButton = document.getElementById("createRoomBtn");
const codeInput = document.getElementById("roomCodeInput");

createButton.addEventListener("click", async () => {
  createButton.disabled = true;
  try {
    await createRoom();
  } catch (error) {
    console.error("Create room error:", error);
    alert(`Error creating room: ${error.message}`);
  }
  createButton.disabled = false;
});

joinButton.addEventListener("click", async () => {
  const code = codeInput.value.trim().toUpperCase();
  if (!code) {
    return alert("Please enter a room code.");
  }

  joinButton.disabled = true;
  try {
    await joinRoom(code);
  } catch (error) {
    console.error("Join room error:", error);
    alert(`Error joining room: ${error.message}`);
  }
  joinButton.disabled = false;
});
