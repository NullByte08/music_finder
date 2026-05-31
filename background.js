// Helper function to read and parse the local .env file
async function getApiKeyFromEnv() {
  try {
    const response = await fetch(chrome.runtime.getURL(".env"));
    const text = await response.text();

    // Regular expression to find the key in the .env format
    const match = text.match(/AUDD_API_KEY\s*=\s*([^\s#]+)/);
    return match ? match[1].trim() : null;
  } catch (error) {
    console.error("Failed to read .env file:", error);
    return null;
  }
}

chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
  if (message.target === "background" && message.type === "start-capture") {
    try {
      // Retrieve the key from the .env file
      const apiKey = await getApiKeyFromEnv();
      if (!apiKey) {
        chrome.runtime.sendMessage({
          target: "popup",
          type: "error",
          message: "API Key (AUDD_API_KEY) not found in .env file.",
        });
        return;
      }

      const streamId = await chrome.tabCapture.getMediaStreamId({
        targetTabId: message.tabId,
      });

      try {
        await chrome.offscreen.closeDocument();
      } catch (e) {
        // Safe to ignore if no document was open
      }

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
          apiKey: apiKey, // Pass the key retrieved from .env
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
