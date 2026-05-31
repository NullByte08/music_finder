chrome.runtime.onMessage.addListener(async (message) => {
  if (message.target !== "offscreen") return;

  if (message.type === "process-stream") {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          mandatory: {
            chromeMediaSource: "tab",
            chromeMediaSourceId: message.streamId,
          },
        },
        video: false,
      });

      // Route stream to output so the user can still hear it
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(audioContext.destination);

      const mediaRecorder = new MediaRecorder(stream);
      const chunks = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });

        stream.getTracks().forEach((track) => track.stop());
        audioContext.close();

        chrome.runtime.sendMessage({
          target: "popup",
          type: "status",
          text: "Identifying...",
        });

        await sendToACRCloud(blob, message.env);
      };

      chrome.runtime.sendMessage({
        target: "popup",
        type: "status",
        text: "Listening (8s)...",
      });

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

// Helper function to sign the request using the Web Crypto API
async function generateSignature(signString, secret) {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const messageData = encoder.encode(signString);

  const cryptoKey = await window.crypto.subtle.importKey("raw", keyData, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);

  const signatureBuffer = await window.crypto.subtle.sign("HMAC", cryptoKey, messageData);

  return btoa(String.fromCharCode(...new Uint8Array(signatureBuffer)));
}

async function sendToACRCloud(audioBlob, env) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signatureVersion = "1";
  const dataType = "audio";
  const uri = "/v1/identify";

  // ACRCloud signature generation format
  const signString = `POST\n${uri}\n${env.ACR_ACCESS_KEY}\n${dataType}\n${signatureVersion}\n${timestamp}`;

  try {
    const signature = await generateSignature(signString, env.ACR_ACCESS_SECRET);

    const formData = new FormData();
    formData.append("sample", audioBlob);
    formData.append("access_key", env.ACR_ACCESS_KEY);
    formData.append("data_type", dataType);
    formData.append("signature_version", signatureVersion);
    formData.append("signature", signature);
    formData.append("timestamp", timestamp.toString());

    const response = await fetch(`https://${env.ACR_HOST}${uri}`, {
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
      message: "ACRCloud request failed: " + error.message,
    });
  } finally {
    chrome.offscreen.closeDocument();
  }
}
