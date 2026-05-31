chrome.runtime.onMessage.addListener(async (message) => {
  if (message.target !== "offscreen") return;

  if (message.type === "process-stream") {
    try {
      // Fetch the stream via getUserMedia
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          mandatory: {
            chromeMediaSource: "tab",
            chromeMediaSourceId: message.streamId,
          },
        },
        video: false,
      });

      // Note: tabCapture mutes the tab audio by default.
      // We route it to AudioContext destination so you can still hear it.
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(audioContext.destination);

      // Record audio for identification
      const mediaRecorder = new MediaRecorder(stream);
      const chunks = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });

        // Stop all tracks to release stream capture
        stream.getTracks().forEach((track) => track.stop());
        audioContext.close();

        chrome.runtime.sendMessage({
          target: "popup",
          type: "status",
          text: "Identifying...",
        });

        await sendToAudD(blob, message.apiKey);
      };

      chrome.runtime.sendMessage({
        target: "popup",
        type: "status",
        text: "Listening (8s)...",
      });

      // Record for 8 seconds
      mediaRecorder.start();
      setTimeout(() => {
        mediaRecorder.stop();
      }, 8000);
    } catch (err) {
      chrome.runtime.sendMessage({
        target: "popup",
        type: "error",
        message: "Capture failed: " + err.message,
      });
      chrome.offscreen.closeDocument();
    }
  }
});

async function sendToAudD(audioBlob, apiKey) {
  const formData = new FormData();
  formData.append("file", audioBlob, "audio.webm");
  formData.append("api_token", apiKey);

  try {
    const response = await fetch("https://api.audd.io/", {
      method: "POST",
      body: formData,
    });
    const result = await response.json();

    chrome.runtime.sendMessage({
      target: "popup",
      type: "result",
      data: result,
    });
  } catch (error) {
    chrome.runtime.sendMessage({
      target: "popup",
      type: "error",
      message: "API Error: " + error.message,
    });
  } finally {
    // Close the offscreen document when work is done
    chrome.offscreen.closeDocument();
  }
}
