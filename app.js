'use strict';
const $ = id => document.getElementById(id);
const movie = $('movie'), remote = $('remote'), seek = $('seek');
let role = '', pc = null, channel = null, localURL = '', capture = null;
let state = { time: 0, duration: 0, paused: true }, dragging = false, busy = false;
const received = new MediaStream();
const msg = (s, error = false) => { $('message').textContent = s; $('message').classList.toggle('error', error); };
const status = (s, kind = 'idle') => { $('status').textContent = s; $('status').dataset.state = kind; };
const fmt = n => { n = Math.floor(Math.max(0, Number(n) || 0)); return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`; };
const connected = () => channel?.readyState === 'open';
const hostReady = () => role === 'host' && !!localURL && Number.isFinite(movie.duration) && movie.duration > 0;
function updateUI() {
  const ready = role === 'host' ? hostReady() : connected() && state.duration > 0;
  $('toggle').disabled = !ready; seek.disabled = !ready;
  $('fullscreen').disabled = role === 'host' ? !hostReady() : !received.getTracks().length;
  $('toggle').textContent = state.paused ? 'Play' : 'Pause';
  $('clock').textContent = `${fmt(state.time)} / ${fmt(state.duration)}`;
  seek.max = state.duration || 0; if (!dragging) seek.value = state.time || 0;
}
function send(obj) { if (connected()) channel.send(JSON.stringify(obj)); }
function publish() {
  if (!hostReady()) return;
  state = { time: movie.currentTime, duration: movie.duration, paused: movie.paused || movie.ended };
  updateUI(); send({ type:'state', ...state });
}
function setRole(value) {
  role = value; $('roles').hidden = true; $('reset').hidden = false;
  $('hostSetup').hidden = value !== 'host'; $('guestSetup').hidden = value !== 'guest';
  movie.hidden = value !== 'host'; remote.hidden = value !== 'guest';
  $('empty').textContent = value === 'host' ? 'Select your movie below.' : 'Waiting for your friend’s stream…';
  $('playHint').textContent = value === 'host' ? 'Your movie is streamed directly from this browser. Keep this tab open.' : 'Play, pause and seek control the host’s movie. The stream may have a short network delay.';
  if (value === 'guest') { remote.srcObject = received; $('unlock').hidden = false; }
  updateUI();
}
$('hostRole').onclick = () => setRole('host'); $('guestRole').onclick = () => setRole('guest');
$('reset').onclick = () => { if (confirm('Disconnect and reset this session?')) location.reload(); };
$('file').onchange = () => {
  const file = $('file').files[0]; if (!file || pc) return;
  movie.pause(); if (localURL) URL.revokeObjectURL(localURL);
  localURL = URL.createObjectURL(file); movie.src = localURL; movie.load();
  $('offer').disabled = true; $('fileStatus').textContent = `Loading ${file.name}…`;
  $('empty').hidden = false; $('empty').textContent = 'Loading movie…';
};
movie.addEventListener('loadedmetadata', () => {
  if (!hostReady()) { $('fileStatus').textContent = 'This file has no usable duration.'; return; }
  $('offer').disabled = false; $('fileStatus').textContent = `${$('file').files[0]?.name || 'Movie'} · ${fmt(movie.duration)} · Local file only`;
  $('empty').hidden = true; publish();
});
movie.addEventListener('error', () => { $('offer').disabled = true; $('fileStatus').textContent = 'Cannot decode this movie. Try MP4 (H.264/AAC) or WebM.'; state = {time:0,duration:0,paused:true}; updateUI(); });
for (const e of ['play','pause','seeked','timeupdate','ended','durationchange']) movie.addEventListener(e, publish);
async function hostCommand(action, value) {
  if (!hostReady()) return;
  try {
    if (action === 'play') { if (movie.ended) movie.currentTime = 0; await movie.play(); }
    else if (action === 'pause') movie.pause();
    else if (action === 'seek' && Number.isFinite(value)) movie.currentTime = Math.max(0, Math.min(movie.duration, value));
    publish();
  } catch (e) { msg(`Playback failed: ${e.message}. The host may need to press Play locally.`, true); publish(); }
}
function command(action, value) { if (role === 'host') void hostCommand(action, value); else send({type:'control',action,value}); }
$('toggle').onclick = () => { if (role === 'guest') void unlock(); command(state.paused ? 'play' : 'pause'); };
seek.addEventListener('input', () => { dragging = true; $('clock').textContent = `${fmt(+seek.value)} / ${fmt(state.duration)}`; });
seek.addEventListener('change', () => { const val = +seek.value; dragging = false; command('seek', val); });
$('volume').oninput = () => { (role === 'guest' ? remote : movie).volume = +$('volume').value; };
$('fullscreen').onclick = async () => { try { const el = role === 'guest' ? remote : movie; if (el.requestFullscreen) await el.requestFullscreen(); else if (el.webkitEnterFullscreen) el.webkitEnterFullscreen(); } catch(e) { msg(e.message, true); } };
async function unlock() {
  if (role !== 'guest' || !received.getTracks().length) return;
  try { await remote.play(); $('unlock').hidden = true; } catch { $('unlock').hidden = false; }
}
$('unlock').onclick = unlock;
function configureChannel(ch) {
  channel = ch;
  ch.onopen = () => { status('Connected', 'connected'); msg('Connected. The host can start the movie.'); if (role === 'host') publish(); updateUI(); };
  ch.onclose = () => { if (role === 'guest') updateUI(); if (pc?.connectionState !== 'connected') status('Disconnected', 'failed'); };
  ch.onerror = () => msg('Control channel error. Reset and reconnect if it persists.', true);
  ch.onmessage = event => {
    let data; try { data = JSON.parse(event.data); } catch { return; }
    if (role === 'host' && data.type === 'control' && ['play','pause','seek'].includes(data.action)) void hostCommand(data.action, data.value);
    if (role === 'guest' && data.type === 'state' && Number.isFinite(data.time) && Number.isFinite(data.duration) && data.duration > 0) {
      state = {time: Math.max(0, Math.min(data.time,data.duration)), duration:data.duration, paused:!!data.paused}; updateUI();
    }
  };
}
function createPC() {
  if (!window.RTCPeerConnection) throw Error('This browser does not support WebRTC.');
  const iceServers = [];
  const stun = $('stun').value.trim(), turn = $('turn').value.trim();
  if (stun) iceServers.push({urls:stun});
  if (turn) iceServers.push({urls:turn,username:$('turnUser').value,credential:$('turnPass').value});
  const peer = new RTCPeerConnection({iceServers}); pc = peer;
  peer.onconnectionstatechange = () => {
    if (peer !== pc) return;
    if (peer.connectionState === 'connected') { status(connected() ? 'Connected' : 'Opening controls…', 'connected'); }
    else if (peer.connectionState === 'failed') { status('Connection failed','failed'); msg('Direct connection failed. Try another network or configure a TURN relay on both devices, then reset and reconnect.',true); }
    else if (peer.connectionState === 'disconnected') { status('Reconnecting…','failed'); msg('Network interrupted. WebRTC may recover automatically; reset if it does not.'); }
    else if (peer.connectionState === 'connecting') status('Connecting…');
  };
  peer.ontrack = event => {
    if (role !== 'guest') return;
    received.addTrack(event.track); $('empty').hidden = true; $('unlock').hidden = false;
    void unlock(); updateUI();
  };
  peer.ondatachannel = event => { if (role === 'guest' && event.channel.label === 'controls') configureChannel(event.channel); };
  return peer;
}
function waitICE(peer) {
  return new Promise(resolve => {
    if (peer.iceGatheringState === 'complete') return resolve(true);
    const done = () => { clearTimeout(timer); peer.removeEventListener('icegatheringstatechange', check); resolve(peer.iceGatheringState === 'complete'); };
    const check = () => { if (peer.iceGatheringState === 'complete') done(); };
    const timer = setTimeout(done, 15000); peer.addEventListener('icegatheringstatechange', check);
  });
}
function encode(description) { return btoa(JSON.stringify({version:1,type:description.type,sdp:description.sdp})); }
function decode(value, expected) {
  if (value.length > 200000) throw Error('Connection code is too large.');
  let parsed; try { parsed = JSON.parse(atob(value.replace(/\s/g,''))); } catch { throw Error('Invalid connection code. Copy the full code again.'); }
  if (parsed.version !== 1 || parsed.type !== expected || typeof parsed.sdp !== 'string' || !parsed.sdp.startsWith('v=0')) throw Error(`Expected a valid ${expected} code.`);
  return {type:parsed.type,sdp:parsed.sdp};
}
function showCode(label, completed) {
  $('outLabel').textContent = label; $('out').value = encode(pc.localDescription); $('outGroup').hidden = false;
  const hasCandidates = /(?:^|\r?\n)a=candidate:/.test(pc.localDescription.sdp);
  msg(!hasCandidates ? 'No network candidates found. Direct connection is unlikely to work; check STUN or configure a TURN relay and reset.' : completed ? 'Copy the code and send it privately to your friend.' : 'Network discovery timed out. Copy this code to try; if connection fails, reset and configure a working STUN/TURN server.', !hasCandidates);
}
async function run(button, task, retry) {
  if (busy) return; busy = true; button.disabled = true;
  try { await task(); } catch(e) { msg(e.message || String(e),true); if (retry) { if (pc) { const old = pc; pc = null; old.close(); } channel = null; capture = null; $('file').disabled = false; button.disabled = false; status('Not connected'); } else button.disabled = false; }
  finally { busy = false; }
}
$('offer').onclick = () => run($('offer'), async () => {
  if (!hostReady()) throw Error('Select a playable movie first.');
  if (!movie.captureStream && !movie.mozCaptureStream) throw Error('Host video capture is unsupported. Use desktop Chrome or Edge.');
  $('file').disabled = true; status('Preparing invitation…'); msg('Discovering network routes…');
  capture = (movie.captureStream || movie.mozCaptureStream).call(movie);
  if (!capture.getVideoTracks().length) throw Error('No video track found. Play the movie briefly, pause, and retry.');
  const peer = createPC(); for (const track of capture.getTracks()) peer.addTrack(track,capture);
  if (!capture.getAudioTracks().length) {
    const audio = peer.addTransceiver('audio',{direction:'sendonly'});
    capture.addEventListener('addtrack', e => { if (e.track.kind === 'audio') audio.sender.replaceTrack(e.track).catch(err => msg(err.message,true)); });
  }
  configureChannel(peer.createDataChannel('controls'));
  await peer.setLocalDescription(await peer.createOffer()); const completed = await waitICE(peer);
  showCode('3. Send this invitation to your friend',completed); $('answerGroup').hidden = false; status('Waiting for response');
},true);
$('answer').onclick = () => run($('answer'), async () => {
  const offer = decode($('offerIn').value,'offer'); status('Preparing response…'); msg('Discovering network routes…');
  const peer = createPC(); await peer.setRemoteDescription(offer); await peer.setLocalDescription(await peer.createAnswer());
  const completed = await waitICE(peer); showCode('3. Send this response back to the host',completed);
  if (!connected()) status('Waiting for host');
},true);
$('connect').onclick = () => run($('connect'), async () => {
  const answer = decode($('answerIn').value,'answer'); await pc.setRemoteDescription(answer);
  if (!connected()) status('Connecting…'); msg('Connecting to your friend…');
},false);
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('out').value); msg('Code copied. Send it privately.'); } catch { $('out').select(); msg('Select and copy the code manually.'); } };
window.addEventListener('pagehide', () => { pc?.close(); if (localURL) URL.revokeObjectURL(localURL); });
updateUI();
