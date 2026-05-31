const startBtn = document.getElementById("startBtn");
const statusDiv = document.getElementById("status");
const resultDiv = document.getElementById("result");
const historyList = document.getElementById("historyList");
const clearAllBtn = document.getElementById("clearAllBtn");

// Load and display previous history upon popup open
document.addEventListener("DOMContentLoaded", loadHistory);

startBtn.addEventListener("click", async () => {
  statusDiv.textContent = "Capturing tab audio...";
  resultDiv.innerHTML = "";
  startBtn.disabled = true;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    chrome.runtime.sendMessage({
      target: "background",
      type: "start-capture",
      tabId: tab.id,
    });
  } else {
    statusDiv.textContent = "No active tab found.";
    startBtn.disabled = false;
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.target !== "popup") return;

  if (message.type === "status") {
    statusDiv.textContent = message.text;
  } else if (message.type === "result") {
    startBtn.disabled = false;
    statusDiv.textContent = "Complete";

    const data = message.data;

    if (data && data.status && data.status.code === 0 && data.metadata && data.metadata.music) {
      const song = data.metadata.music[0];
      const title = song.title;
      const artist = song.artists.map((a) => a.name).join(", ");
      const album = song.album ? song.album.name : "Unknown Album";

      resultDiv.innerHTML = `<strong>Found:</strong><br>${title} by ${artist}<br><em>${album}</em>`;

      // Save result to Chrome's local storage
      saveToHistory(title, artist, album);
    } else if (data && data.status && data.status.code === 1001) {
      resultDiv.textContent = "Audio captured, but no matching song was found in the database.";
    } else if (data && data.status) {
      resultDiv.innerHTML = `<span style="color: red;">API Error:</span><br>${data.status.msg} (Code: ${data.status.code})`;
    } else {
      resultDiv.textContent = "Unexpected response format received.";
    }
  } else if (message.type === "error") {
    startBtn.disabled = false;
    statusDiv.textContent = "Error";
    resultDiv.textContent = message.message;
  }
});

// Save a newly identified song to the beginning of the history list
function saveToHistory(title, artist, album) {
  chrome.storage.local.get({ history: [] }, (res) => {
    const history = res.history;
    const newSong = {
      id: Date.now(), // unique timestamp ID for filtering
      title,
      artist,
      album,
      timestamp: new Date().toLocaleString(),
    };

    history.unshift(newSong);

    chrome.storage.local.set({ history }, () => {
      renderHistory(history);
    });
  });
}

// Retrieve history list from local storage
function loadHistory() {
  chrome.storage.local.get({ history: [] }, (res) => {
    renderHistory(res.history);
  });
}

// Render history items in HTML
function renderHistory(history) {
  historyList.innerHTML = "";

  if (history.length === 0) {
    historyList.innerHTML = '<div class="empty-history">No search history yet.</div>';
    return;
  }

  history.forEach((item) => {
    const li = document.createElement("li");
    li.className = "history-item";
    li.innerHTML = `
      <div class="history-details" title="Album: ${item.album}\nIdentified: ${item.timestamp}">
        <div class="history-song">${item.title}</div>
        <div class="history-artist">${item.artist}</div>
      </div>
      <button class="delete-item-btn" data-id="${item.id}" title="Delete">&times;</button>
    `;
    historyList.appendChild(li);
  });
}

// Handle deleting a single item (uses event delegation)
historyList.addEventListener("click", (e) => {
  if (e.target.classList.contains("delete-item-btn")) {
    const idToDelete = parseInt(e.target.getAttribute("data-id"), 10);

    chrome.storage.local.get({ history: [] }, (res) => {
      const updatedHistory = res.history.filter((item) => item.id !== idToDelete);

      chrome.storage.local.set({ history: updatedHistory }, () => {
        renderHistory(updatedHistory);
      });
    });
  }
});

// Wipe entire history list with a confirmation dialog
clearAllBtn.addEventListener("click", () => {
  if (confirm("Are you sure you want to clear your entire search history?")) {
    chrome.storage.local.set({ history: [] }, () => {
      renderHistory([]);
    });
  }
});
