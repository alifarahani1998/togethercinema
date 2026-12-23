# TogetherCinema P2P

A two-person private watch party built with static HTML, CSS and JavaScript. No build step, backend, database, or movie upload to GitHub. The host chooses a local video; WebRTC transmits its decoded video and audio in real time. An RTCDataChannel carries playback commands and host position updates. The guest sees a live stream, so there can be network-dependent delay rather than exact frame synchronization.

## Deploy on GitHub Pages

1. Create a GitHub repository named `togethercinema` (public on GitHub Free).
2. Upload `index.html`, `style.css`, and `app.js` to the root of the `main` branch. Do not upload movies or connection codes.
3. Open repository **Settings → Pages**. Under **Build and deployment**, select **Deploy from a branch**, branch `main`, folder `/ (root)`, and Save.
4. Open the published HTTPS address shown on the Pages screen, normally `https://YOUR-USERNAME.github.io/togethercinema/`. Share it with the guest.

## Use

1. Both users open the same website, preferably with desktop Chrome or Edge. The host clicks **Host a movie** and selects a local MP4 (H.264/AAC) or WebM. The guest clicks **Join a friend**.
2. Host clicks **Generate invitation**, copies the whole code, and sends it to the guest privately.
3. Guest pastes the invitation, clicks **Generate response**, copies the code, and sends it back privately.
4. Host pastes the response and clicks **Connect**. Wait for Connected on both devices.
5. Host clicks Play. If needed, guest clicks **Enable guest playback / audio**. Both users may request play, pause and seek. The host may need to start playback locally first due to autoplay rules. The host must keep the tab open and computer awake.
6. To change the movie or create a new connection, both users reset the session and repeat the steps.

## Network and limitations

- Default public STUN endpoint: `stun:stun.l.google.com:19302`. This discovers connection candidates; it does not host your movie.
- Direct P2P requires compatible network/NAT/firewall conditions. If it fails, configure a working STUN/TURN relay in Optional network settings before generating connection codes. TURN is not provided, can cost money and relays encrypted traffic. A TURN service reachable from both users is required when direct connections are blocked.
- Actual access from Iran is not guaranteed. GitHub Pages, STUN, and WebRTC connectivity must be tested from both locations. Codes may reveal network addresses, so send them only to the intended recipient. The site has no user accounts or password-based authentication.
- The host browser must support HTMLMediaElement.captureStream; desktop Chrome/Edge recommended. File decoding depends on browser codecs. Safari is not supported as host. The video may be re-encoded by WebRTC, with network-dependent quality/latency. No server-side transcoding, subtitles, voice chat or text chat in this initial version.
- Use only videos you have the right to share. No movies are stored on GitHub or any application server. A TURN relay, if configured, forwards encrypted media.

## Validation

- `node --check app.js`: passed.
- Headless Chromium: local WebM selection, play, pause, seek; captured audio/video tracks; valid offer/answer generation and application; invalid code handling; control message handlers with a mock transport: passed, no uncaught JavaScript errors observed.
- End-to-end streaming test was attempted, but the managed Chromium environment blocks non-proxied UDP and returned no ICE candidates. Actual peer-to-peer media delivery, latency, replay, and connection from Spain to Iran remain unverified. Test with two normal browsers after deployment.
