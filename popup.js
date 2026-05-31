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

    if (message.data && message.data.status === "success" && message.data.result) {
      const { title, artist, album } = message.data.result;
      resultDiv.innerHTML = `<strong>Found:</strong><br>${title} by ${artist}<br><em>${album}</em>`;
    } else {
      resultDiv.textContent = "No music identified or error occurred.";
    }
  } else if (message.type === "error") {
    startBtn.disabled = false;
    statusDiv.textContent = "Error";
    resultDiv.textContent = message.message;
  }
});
