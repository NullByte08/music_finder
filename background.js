// Parse all key-value pairs from the .env file
async function getEnvVariables() {
  try {
    const response = await fetch(chrome.runtime.getURL(".env"));
    const text = await response.text();

    const vars = {};
    const lines = text.split("\n");
    for (let line of lines) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let value = match[2] ? match[2].trim() : "";
        // Strip surrounding quotes if present
        if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
        vars[key] = value;
      }
    }
    return vars;
  } catch (error) {
    console.error("Failed to read .env file:", error);
    return null;
  }
}

chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
  if (message.target === "background" && message.type === "start-capture") {
    try {
      const env = await getEnvVariables();
      if (!env || !env.ACR_ACCESS_KEY || !env.ACR_ACCESS_SECRET || !env.ACR_HOST) {
        chrome.runtime.sendMessage({
          target: "popup",
          type: "error",
          message: "Missing configuration variables in .env file.",
        });
        return;
      }

      const streamId = await chrome.tabCapture.getMediaStreamId({
        targetTabId: message.tabId,
      });

      try {
        await chrome.offscreen.closeDocument();
      } catch (e) {}

      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["USER_MEDIA"],
        justification: "Capture active tab audio for recognition",
      });

      setTimeout(() => {
        chrome.runtime.sendMessage({
          target: "offscreen",
          type: "process-stream",
          streamId: streamId,
          env: env, // Send the whole env configuration object
        });
      }, 500);
    } catch (err) {
      chrome.runtime.sendMessage({
        target: "popup",
        type: "error",
        message: err.message,
      });
    }
  }
});
