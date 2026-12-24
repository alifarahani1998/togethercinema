'use strict';
const $ = id => document.getElementById(id);
const movie = $('movie'), remote = $('remote'), seek = $('seek');
let role = '', pc = null, channel = null, localURL = '', capture = null;
let sessionId = '', outgoingToken = '', outgoingType = '';
const MAX_TOKEN = 200000, MAX_JSON = 250000;
const relay = typeof BroadcastChannel === 'function' ? new BroadcastChannel('togethercinema-v3-signaling') : null;
let state = { time: 0, duration: 0, paused: true }, dragging = false, busy = false;
const received = new MediaStream(), voiceReceived = new MediaStream();
const voiceAudio = $('voiceAudio'); voiceAudio.srcObject = voiceReceived;
let voiceTransceiver = null, microphone = null, micBusy = false;
function updateChatUI() {
  const online = connected();
  $('chatInput').disabled = $('chatSend').disabled = !online;
  $('chatStatus').textContent = online ? 'Private · messages are not saved' : 'Connect to your friend to chat.';
  $('mic').disabled = !online || !voiceTransceiver || micBusy;
  $('mic').textContent = microphone ? 'Turn microphone off' : 'Turn microphone on';
  $('mic').dataset.active = String(!!microphone);
}
function appendChat(text, mine) {
  const item = document.createElement('div'); item.className = 'chat-entry' + (mine ? ' mine' : '');
  const label = document.createElement('small'); label.textContent = mine ? 'You' : 'Friend';
  const body = document.createElement('div'); body.dir = 'auto'; body.textContent = text;
  item.append(label, body); $('chatLog').append(item); $('chatLog').scrollTop = $('chatLog').scrollHeight;
}
$('chatForm').onsubmit = event => {
  event.preventDefault(); const text = $('chatInput').value.trim();
  if (!connected() || !text || text.length > 1000) return;
  try { channel.send(JSON.stringify({type:'chat', text})); appendChat(text,true); $('chatInput').value = ''; }
  catch { $('chatStatus').textContent = 'Message could not be sent. Try again.'; }
};
async function unlockVoice() {
  if (!voiceReceived.getAudioTracks().length) return;
  try { await voiceAudio.play(); $('voiceUnlock').hidden = true; }
  catch { $('voiceUnlock').hidden = false; }
}
$('voiceUnlock').onclick = unlockVoice;
$('voiceVolume').oninput = () => { voiceAudio.volume = +$('voiceVolume').value; };
function stopMicrophone() {
  if (microphone) { microphone.getTracks().forEach(track => track.stop()); microphone = null; }
  $('micStatus').textContent = 'Microphone off'; updateChatUI();
}
$('mic').onclick = async () => {
  if (micBusy || !connected() || !voiceTransceiver) return;
  micBusy = true; updateChatUI();
  const sender = voiceTransceiver.sender;
  let stream = null;
  try {
    if (microphone) { stopMicrophone(); await sender.replaceTrack(null); }
    else {
      if (!navigator.mediaDevices?.getUserMedia) throw Error('Microphone requires HTTPS and browser support.');
      stream = await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if (!connected() || voiceTransceiver?.sender !== sender) throw Error('Connection closed.');
      const track = stream.getAudioTracks()[0]; if (!track) throw Error('No microphone found.');
      await sender.replaceTrack(track);
      if (!connected() || voiceTransceiver?.sender !== sender) throw Error('Connection closed.');
      microphone = stream; stream = null;
      track.onended = () => { if (microphone?.getAudioTracks()[0] === track) { stopMicrophone(); sender.replaceTrack(null).catch(()=>{}); } };
      $('micStatus').textContent = 'Microphone on';
      void unlockVoice();
    }
  } catch(e) { if (stream) stream.getTracks().forEach(track => track.stop()); $('micStatus').textContent = 'Microphone: ' + e.message; }
  finally { micBusy = false; updateChatUI(); }
};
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
  updateChatUI();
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
$('reset').onclick = () => { if (confirm('Disconnect and reset this session?')) { history.replaceState(null, '', location.pathname + location.search); location.reload(); } };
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
  ch.onclose = () => { if (channel !== ch) return; stopMicrophone(); voiceTransceiver?.sender.replaceTrack(null).catch(()=>{}); updateUI(); if (pc?.connectionState !== 'connected') status('Disconnected', 'failed'); };
  ch.onerror = () => msg('Control channel error. Reset and reconnect if it persists.', true);
  ch.onmessage = event => {
    let data; try { data = JSON.parse(event.data); } catch { return; }
    if (!data || typeof data !== 'object') return;
    if (data.type === 'chat' && typeof data.text === 'string' && data.text.trim() && data.text.length <= 1000) appendChat(data.text, false);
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
    else if (peer.connectionState === 'failed') { stopMicrophone(); voiceTransceiver?.sender.replaceTrack(null).catch(()=>{}); status('Connection failed','failed'); msg('Direct connection failed. Try another network or configure a TURN relay on both devices, then reset and reconnect.',true); }
    else if (peer.connectionState === 'disconnected') { status('Reconnecting…','failed'); msg('Network interrupted. WebRTC may recover automatically; reset if it does not.'); }
    else if (peer.connectionState === 'connecting') status('Connecting…');
  };
  peer.ontrack = event => {
    if (role === 'host' || event.streams.length === 0) {
      if (event.track.kind === 'audio') { voiceReceived.addTrack(event.track); void unlockVoice(); }
      return;
    }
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
function makeSessionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2,'0')).join('');
}
function toBase64(bytes) {
  let binary = ''; for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function fromBase64(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length > MAX_TOKEN) throw Error('Invalid connection data.');
  return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), x => x.charCodeAt(0));
}
async function readLimited(stream, limit) {
  const reader = stream.getReader(); const chunks = []; let size=0;
  try { while (true) { const {done,value} = await reader.read(); if(done) break; size+=value.length; if(size>limit) { await reader.cancel(); throw Error('Connection data is too large.'); } chunks.push(value); } }
  finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset=0; for(const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.length; } return bytes;
}
async function encode(description) {
  if (!globalThis.CompressionStream) throw Error('Gzip is unavailable. Use a current Chrome or Edge browser.');
  const bytes = new TextEncoder().encode(JSON.stringify({version:3,id:sessionId,type:description.type,sdp:description.sdp}));
  const compressed = await readLimited(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')), MAX_TOKEN);
  return 'tc3.' + toBase64(compressed);
}
function extractToken(value) {
  value = String(value).trim(); if (value.length > MAX_TOKEN+4096) throw Error('Connection link is too large.');
  if (value.startsWith('tc3.')) return value;
  let url; try { url = new URL(value); } catch { throw Error('Invalid connection link or file. Use version 3 on both devices.'); }
  if (!['https:','http:'].includes(url.protocol)) throw Error('Invalid connection link.');
  const token = new URLSearchParams(url.hash.slice(1)).get('tc');
  if (!token?.startsWith('tc3.')) throw Error('This link does not contain version 3 connection data.');
  return token;
}
async function decode(value, expected) {
  const token = extractToken(value);
  if (!globalThis.DecompressionStream) throw Error('Gzip is unavailable. Use a current Chrome or Edge browser.');
  let parsed;
  try {
    const bytes = fromBase64(token.slice(4));
    const plain = await readLimited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')), MAX_JSON);
    parsed = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
  } catch { throw Error('Invalid or damaged connection data. Ask your friend to resend it.'); }
  if (parsed?.version !== 3 || !/^[a-f0-9]{32}$/.test(parsed.id) || !['offer','answer'].includes(parsed.type) || (expected && parsed.type !== expected) || typeof parsed.sdp !== 'string' || !parsed.sdp.startsWith('v=0')) throw Error(`Expected valid version 3 ${expected || 'connection'} data.`);
  return {id:parsed.id,type:parsed.type,sdp:parsed.sdp};
}
function makeLink(token) { const url = new URL(location.href); url.hash = 'tc=' + token; return url.href; }
async function showCode(label, completed) {
  outgoingToken = await encode(pc.localDescription); outgoingType = pc.localDescription.type;
  $('outLabel').textContent = label; $('out').value = makeLink(outgoingToken); $('outGroup').hidden = false;
  $('copy').textContent = outgoingType === 'offer' ? 'Copy invitation link' : 'Copy response link';
  $('shareHint').textContent = 'Send the link privately, or download and send the small connection file instead. (' + outgoingToken.length.toLocaleString() + ' characters before URL prefix.)';
  const hasCandidates = /(?:^|\r?\n)a=candidate:/.test(pc.localDescription.sdp);
  msg(!hasCandidates ? 'No network candidates found. Direct connection is unlikely to work; check STUN or configure a TURN relay and reset.' : completed ? 'Share the link or connection file privately.' : 'Network discovery timed out. Try this link; if connection fails, reset and configure a working STUN/TURN server.', !hasCandidates);
}
async function run(button, task, retry) {
  if (busy) return; busy = true; button.disabled = true;
  try { await task(); } catch(e) { msg(e.message || String(e),true); if (retry) { if (pc) { const old = pc; pc = null; old.close(); } channel = null; capture = null; voiceTransceiver = null; stopMicrophone(); $('file').disabled = false; button.disabled = false; status('Not connected'); } else button.disabled = false; }
  finally { busy = false; }
}
$('offer').onclick = () => run($('offer'), async () => {
  if (!hostReady()) throw Error('Select a playable movie first.');
  sessionId = makeSessionId();
  if (!movie.captureStream && !movie.mozCaptureStream) throw Error('Host video capture is unsupported. Use desktop Chrome or Edge.');
  $('file').disabled = true; status('Preparing invitation…'); msg('Discovering network routes…');
  capture = (movie.captureStream || movie.mozCaptureStream).call(movie);
  if (!capture.getVideoTracks().length) throw Error('No video track found. Play the movie briefly, pause, and retry.');
  const peer = createPC(); for (const track of capture.getTracks()) peer.addTrack(track,capture);
  if (!capture.getAudioTracks().length) {
    const audio = peer.addTransceiver('audio',{direction:'sendonly',streams:[capture]});
    capture.addEventListener('addtrack', e => { if (e.track.kind === 'audio') audio.sender.replaceTrack(e.track).catch(err => msg(err.message,true)); });
  }
  voiceTransceiver = peer.addTransceiver('audio',{direction:'sendrecv'});
  configureChannel(peer.createDataChannel('controls'));
  await peer.setLocalDescription(await peer.createOffer()); const completed = await waitICE(peer);
  await showCode('Send the invitation to your friend',completed); $('answerGroup').hidden = false; status('Waiting for response');
},true);
$('answer').onclick = () => run($('answer'), async () => {
  const offer = await decode($('offerIn').value,'offer'); sessionId = offer.id; status('Preparing response…'); msg('Discovering network routes…');
  const peer = createPC(); await peer.setRemoteDescription({type:offer.type,sdp:offer.sdp});
  const audioTransceivers = peer.getTransceivers().filter(t => t.receiver.track.kind === 'audio');
  voiceTransceiver = audioTransceivers.at(-1);
  if (audioTransceivers.length < 2 || !voiceTransceiver) throw Error('Invitation does not contain a voice channel. Use version 3 on both devices.');
  voiceTransceiver.direction = 'sendrecv';
  await peer.setLocalDescription(await peer.createAnswer());
  const completed = await waitICE(peer); await showCode('Send this response back to the host',completed);
  if (!connected()) status('Waiting for host');
},true);
async function acceptAnswer(value) {
  if (role !== 'host' || !pc || pc.signalingState !== 'have-local-offer') throw Error('No pending host invitation. Keep the original host tab open.');
  const answer = await decode(value,'answer');
  if (answer.id !== sessionId) throw Error('This response belongs to a different invitation.');
  await pc.setRemoteDescription({type:answer.type,sdp:answer.sdp});
  $('answerGroup').hidden = true;
  if (!connected()) { status('Connecting…'); msg('Connecting to your friend…'); }
}
$('connect').onclick = () => run($('connect'), () => acceptAnswer($('answerIn').value),false);
async function copyText(value, fallback) {
  try { await navigator.clipboard.writeText(value); msg('Link copied. Share it privately.'); }
  catch { if(fallback) { if(fallback.closest('details')) fallback.closest('details').open=true; fallback.select(); } msg('Clipboard unavailable. Copy the displayed link manually or use the connection file.',true); }
}
$('copy').onclick = () => copyText($('out').value,$('out'));
$('saveConnection').onclick = () => {
  if (!outgoingToken) return;
  const url = URL.createObjectURL(new Blob([outgoingToken+'\n'],{type:'text/plain'}));
  const a = document.createElement('a'); a.href=url; a.download=`togethercinema-${outgoingType}-${sessionId.slice(0,8)}.tc3`; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
};
async function importFile(input,target,button) {
  const file = input.files[0]; if (!file) return;
  try { if (file.size>MAX_TOKEN+4096) throw Error('Connection file is too large.'); target.value = (await file.text()).trim(); if(button.disabled || busy) throw Error('Another connection operation is running.'); button.click(); }
  catch(e) { msg(e.message,true); } finally { input.value=''; }
}
$('offerFile').onchange = () => importFile($('offerFile'),$('offerIn'),$('answer'));
$('answerFile').onchange = () => importFile($('answerFile'),$('answerIn'),$('connect'));
let landingRequest = '', landingTimer = null;
if (relay) relay.onmessage = async ({data}) => {
  if (!data || typeof data !== 'object') return;
  if (data.kind === 'answer' && role === 'host' && !busy && data.id === sessionId && pc?.signalingState === 'have-local-offer' && typeof data.token === 'string') {
    busy=true; $('connect').disabled=true;
    try { await acceptAnswer(data.token); relay.postMessage({kind:'ack',id:sessionId,request:data.request}); }
    catch(e) { msg(e.message,true); $('connect').disabled=false; relay.postMessage({kind:'reject',id:sessionId,request:data.request}); }
    finally { busy=false; }
  } else if (landingRequest && data.request === landingRequest && (data.kind === 'ack' || data.kind === 'reject')) {
    clearTimeout(landingTimer); landingRequest='';
    msg(data.kind === 'ack' ? 'Response accepted. Return to your original host tab. You may close this tab.' : 'The host tab could not accept this response. Try manual import.', data.kind !== 'ack');
  }
};
async function handleLink() {
  const token = new URLSearchParams(location.hash.slice(1)).get('tc'); if (!token) return;
  // Strip the sensitive fragment after reading; the connection is still held in memory.
  history.replaceState(null,'',location.pathname+location.search);
  try {
    const decoded = await decode(token);
    if (decoded.type === 'offer') {
      if (role || busy) throw Error('A session is already open. Open the invitation in a new tab.');
      setRole('guest'); $('offerIn').value=makeLink(token); $('answer').click();
    } else if (role === 'host') {
      $('answerIn').value=makeLink(token); $('connect').click();
    } else {
      if (role || busy) throw Error('Open the response in the host browser, not the guest session.');
      $('roles').hidden=true; $('responseLanding').hidden=false; $('reset').hidden=false;
      $('fallbackLink').value=makeLink(token); $('copyFallback').onclick=()=>copyText($('fallbackLink').value,$('fallbackLink'));
      if (!relay) { msg('Automatic tab communication is unavailable. Copy the response link into the original host tab.',true); return; }
      landingRequest=makeSessionId();
      relay.postMessage({kind:'answer',id:decoded.id,token,request:landingRequest});
      landingTimer=setTimeout(()=>{ landingRequest=''; msg('Original host tab not found or not ready. Keep it open in this browser profile, or copy this response link into it manually.',true); },5000);
    }
  } catch(e) { msg(e.message,true); }
}
window.addEventListener('hashchange',()=>void handleLink());
window.addEventListener('pagehide', () => { stopMicrophone(); pc?.close(); relay?.close(); if (localURL) URL.revokeObjectURL(localURL); });
updateUI(); void handleLink();
