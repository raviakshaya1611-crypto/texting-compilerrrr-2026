const roomInput = document.getElementById("room");
const passphraseInput = document.getElementById("passphrase");
const connectButton = document.getElementById("connect");
const statusText = document.getElementById("status");
const copyButton = document.getElementById("copy");
const messagesEl = document.getElementById("messages");
const composer = document.getElementById("composer");
const aliasInput = document.getElementById("alias");
const messageInput = document.getElementById("message");
const mediaInput = document.getElementById("media");

const encoder = new TextEncoder();
const decoder = new TextDecoder();
let currentKey = null;
let currentRoomKey = null;

const storageKey = (room) => `texting-compilerrrr-room:${room}`;

const formatTime = (timestamp) =>
  new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

const setStatus = (text) => {
  statusText.textContent = text;
};

const deriveKey = async (room, passphrase) => {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode(room),
      iterations: 150000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

const encryptPayload = async (payload) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = encoder.encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    currentKey,
    encoded
  );
  return {
    iv: Array.from(iv),
    data: Array.from(new Uint8Array(encrypted)),
  };
};

const decryptPayload = async (payload) => {
  const iv = new Uint8Array(payload.iv);
  const data = new Uint8Array(payload.data);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    currentKey,
    data
  );
  return JSON.parse(decoder.decode(decrypted));
};

const readMediaAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const saveMessages = (room, encryptedMessages) => {
  localStorage.setItem(storageKey(room), JSON.stringify(encryptedMessages));
};

const loadMessages = (room) => {
  const stored = localStorage.getItem(storageKey(room));
  if (!stored) return [];
  try {
    return JSON.parse(stored);
  } catch (error) {
    console.error("Failed to parse messages", error);
    return [];
  }
};

const renderMessages = async () => {
  if (!currentKey || !currentRoomKey) return;
  const encryptedMessages = loadMessages(currentRoomKey);
  messagesEl.innerHTML = "";

  if (encryptedMessages.length === 0) {
    messagesEl.innerHTML = `<div class="message"><div class="bubble">No encrypted whispers yet. Say hi!</div></div>`;
    return;
  }

  for (const encrypted of encryptedMessages) {
    try {
      const message = await decryptPayload(encrypted);
      const item = document.createElement("article");
      item.className = "message";
      item.innerHTML = `
        <header>
          <span>${message.alias || "Anonymous"}</span>
          <span>${formatTime(message.timestamp)}</span>
        </header>
        <div class="bubble"></div>
      `;

      const bubble = item.querySelector(".bubble");
      if (message.text) {
        bubble.textContent = message.text;
      }

      if (message.mediaUrl && message.mediaType) {
        const media = document.createElement(
          message.mediaType.startsWith("video/") ? "video" : "img"
        );
        media.className = "media";
        media.src = message.mediaUrl;
        if (media.tagName === "VIDEO") {
          media.controls = true;
        }
        item.appendChild(media);
      }

      messagesEl.appendChild(item);
    } catch (error) {
      console.error("Decrypt failed", error);
      const item = document.createElement("article");
      item.className = "message";
      item.innerHTML = `<div class="bubble">Unable to decrypt one message.</div>`;
      messagesEl.appendChild(item);
    }
  }

  messagesEl.scrollTop = messagesEl.scrollHeight;
};

const connectRoom = async () => {
  const room = roomInput.value.trim();
  const passphrase = passphraseInput.value.trim();

  if (!room || !passphrase) {
    setStatus("Add both a room + secret passphrase.");
    return;
  }

  currentKey = await deriveKey(room, passphrase);
  currentRoomKey = room;
  setStatus(`Synced in ${room}. Encrypted + ready.`);
  await renderMessages();
};

const handleSend = async (event) => {
  event.preventDefault();
  if (!currentKey || !currentRoomKey) {
    setStatus("Connect a room before sending.");
    return;
  }

  const text = messageInput.value.trim();
  const file = mediaInput.files[0];

  if (!text && !file) {
    setStatus("Write a message or add media first.");
    return;
  }

  let mediaUrl = "";
  let mediaType = "";
  if (file) {
    mediaUrl = await readMediaAsDataUrl(file);
    mediaType = file.type;
  }

  const payload = {
    id: crypto.randomUUID(),
    alias: aliasInput.value.trim(),
    text,
    mediaUrl,
    mediaType,
    timestamp: Date.now(),
  };

  const encrypted = await encryptPayload(payload);
  const encryptedMessages = loadMessages(currentRoomKey);
  encryptedMessages.push(encrypted);
  saveMessages(currentRoomKey, encryptedMessages);

  messageInput.value = "";
  mediaInput.value = "";
  await renderMessages();
};

copyButton.addEventListener("click", async () => {
  const room = roomInput.value.trim();
  if (!room) {
    setStatus("Add a room name first.");
    return;
  }
  const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(room)}`;
  try {
    await navigator.clipboard.writeText(url);
    setStatus("Room link copied. Share it privately! ");
  } catch (error) {
    console.error("Clipboard failed", error);
    setStatus("Copy failed. You can still share the room name.");
  }
});

window.addEventListener("storage", (event) => {
  if (event.key && currentRoomKey && event.key === storageKey(currentRoomKey)) {
    renderMessages();
  }
});

connectButton.addEventListener("click", connectRoom);
composer.addEventListener("submit", handleSend);

const params = new URLSearchParams(window.location.search);
if (params.has("room")) {
  roomInput.value = params.get("room");
}
