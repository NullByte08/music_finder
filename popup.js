const startBtn = document.getElementById("startBtn");
const statusDiv = document.getElementById("status");
const resultDiv = document.getElementById("result");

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
      // ACRCloud returns "status.code === 0" on successful matches
      const song = data.metadata.music[0];
      const title = song.title;
      const artist = song.artists.map((a) => a.name).join(", ");
      const album = song.album ? song.album.name : "Unknown Album";

      resultDiv.innerHTML = `<strong>Found:</strong><br>${title} by ${artist}<br><em>${album}</em>`;
    } else if (data && data.status && data.status.code === 1001) {
      // 1001 is ACRCloud's code for "no match found"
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
