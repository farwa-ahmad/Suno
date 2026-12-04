/* Browser test line: plays the "other person" on a call, using this device's mic and speaker. */
(function () {
  const { api, withKey, alertUser, icon } = window.MA;
  const $ = (id) => document.getElementById(id);
  $("ring-avatar").innerHTML = icon("phone-in", 34);
  $("call-avatar").innerHTML = icon("wave", 34);
  $("end").innerHTML = icon("phone-off", 26);
  let ws = null, micCtx = null, micStream = null, playCtx = null, playHead = 0, sources = [], muted = false, ringingId = null;

  function show(section) {
    ["idle", "ringing", "oncall"].forEach((id) => $(id).classList.toggle("hidden", id !== section));
  }

  function status(text) { $("line-status").textContent = text; }
  function error(text) { $("line-error").textContent = text || ""; }

  // Rings from the app ("Browser test line" chosen for a call back or booking).
  const events = new EventSource(withKey("/api/events"));
  events.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    if (ev.type === "web_line_ring" && !ws) {
      ringingId = ev.call_id;
      $("ring-detail").textContent = ev.mode === "booking" ? "It wants to book an appointment. Play the receptionist." : "It's calling back about a missed call. Play the rider or caller.";
      show("ringing");
      alertUser("urgent");
    }
  };

  $("call-user").onclick = async () => {
    error("");
    try {
      const call = await api("/api/web-line/incoming", { method: "POST" });
      await connect(call.id, call.token);
    } catch (err) { error(err.message); show("idle"); }
  };

  $("answer").onclick = async () => {
    error("");
    try {
      const call = await api(`/api/web-line/answer/${ringingId}`, { method: "POST" });
      await connect(call.id, call.token);
    } catch (err) { error(err.message); show("idle"); }
  };

  $("mute").onclick = () => {
    muted = !muted;
    $("mute").setAttribute("aria-pressed", String(muted));
    $("mute").textContent = muted ? "Muted" : "Mute";
  };

  $("end").onclick = () => {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "hangup" }));
    finish("You hung up.");
  };

  async function connect(id, token) {
    show("oncall");
    status("Connecting…");
    // Audio must start from a tap (we are inside a click handler here).
    playCtx = new AudioContext({ sampleRate: 24000 });
    micCtx = new AudioContext();
    await micCtx.audioWorklet.addModule("mic-worklet.js");
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const source = micCtx.createMediaStreamSource(micStream);
    const worklet = new AudioWorkletNode(micCtx, "mic-processor");
    const silent = micCtx.createGain();
    silent.gain.value = 0;
    source.connect(worklet);
    worklet.connect(silent).connect(micCtx.destination); // keeps the worklet running without echo

    const proto = location.protocol === "https:" ? "wss" : "ws";
    ws = new WebSocket(`${proto}://${location.host}/web/media/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`);
    ws.binaryType = "arraybuffer";
    worklet.port.onmessage = (e) => {
      $("mic-level").style.width = `${Math.min(100, Math.round(e.data.level * 140))}%`;
      if (ws && ws.readyState === WebSocket.OPEN && !muted) ws.send(e.data.pcm);
    };
    ws.onmessage = (e) => {
      if (typeof e.data === "string") control(JSON.parse(e.data));
      else play(e.data);
    };
    ws.onclose = () => finish("Call ended.");
    ws.onerror = () => error("The line dropped. Check your connection.");
  }

  function control(msg) {
    if (msg.type === "ready") status("Connected. The assistant will speak first.");
    if (msg.type === "clear") stopPlayback();
    if (msg.type === "hangup") finish("The assistant hung up.");
  }

  function play(buffer) {
    if (!playCtx) return;
    const pcm = new Int16Array(buffer);
    const floats = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) floats[i] = pcm[i] / 32768;
    const audio = playCtx.createBuffer(1, floats.length, 24000);
    audio.copyToChannel(floats, 0);
    const node = playCtx.createBufferSource();
    node.buffer = audio;
    node.connect(playCtx.destination);
    const startAt = Math.max(playCtx.currentTime + 0.05, playHead);
    node.start(startAt);
    playHead = startAt + audio.duration;
    sources.push(node);
    node.onended = () => { sources = sources.filter((s) => s !== node); };
    status("The assistant is speaking…");
    clearTimeout(play.timer);
    play.timer = setTimeout(() => status("Your turn to speak."), Math.max(0, (playHead - playCtx.currentTime) * 1000) + 300);
  }

  function stopPlayback() {
    sources.forEach((s) => { try { s.stop(); } catch (_) { /* already stopped */ } });
    sources = [];
    playHead = 0;
  }

  function finish(text) {
    stopPlayback();
    if (micStream) micStream.getTracks().forEach((t) => t.stop());
    if (micCtx) micCtx.close().catch(() => {});
    if (playCtx) playCtx.close().catch(() => {});
    if (ws && ws.readyState === WebSocket.OPEN) ws.close();
    ws = micCtx = playCtx = micStream = null;
    status(text);
    setTimeout(() => show("idle"), 2500);
  }
})();
