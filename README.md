# TogetherCinema P2P — v2.0

A two-person private watch party built with static HTML, CSS and JavaScript. No build step, backend, database, or movie upload to GitHub. The host chooses a local video; WebRTC transmits its decoded video and audio in real time. An RTCDataChannel carries playback commands, host position updates, and private text messages. A separate bidirectional WebRTC audio transceiver carries microphone audio independently from the movie audio. The guest sees a live stream, so there can be network-dependent delay rather than exact frame synchronization.

## Deploy on GitHub Pages

1. Create a GitHub repository named `togethercinema` (public on GitHub Free).
2. Upload `index.html`, `style-v2.css`, and `app-v2.js` to the root of the `main` branch. Do not upload movies or connection codes.
3. Open repository **Settings → Pages**. Under **Build and deployment**, select **Deploy from a branch**, branch `main`, folder `/ (root)`, and Save.
4. Open the published HTTPS address shown on the Pages screen, normally `https://YOUR-USERNAME.github.io/togethercinema/`. Share it with the guest.

## Use

1. Both users open the same website, preferably with desktop Chrome or Edge. The host clicks **Host a movie** and selects a local MP4 (H.264/AAC) or WebM. The guest clicks **Join a friend**.
2. Host clicks **Generate invitation**, copies the whole code, and sends it to the guest privately.
3. Guest pastes the invitation, clicks **Generate response**, copies the code, and sends it back privately.
4. Host pastes the response and clicks **Connect**. Wait for Connected on both devices.
5. Host clicks Play. If needed, guest clicks **Enable guest playback / audio**. Both users may request play, pause and seek. The host may need to start playback locally first due to autoplay rules. The host must keep the tab open and computer awake.
6. Use **Live chat** to send messages, including Persian text. Click **Turn microphone on** and grant microphone access to speak; click again to stop capturing your microphone. Each user controls the movie and friend’s voice volume independently. If your friend’s audio is blocked by autoplay policy, click **Enable friend’s audio**. Use headphones to avoid acoustic echo.
7. To change the movie or create a new connection, both users reset the session and repeat the steps.

## Network and limitations

- Default public STUN endpoint: `stun:stun.l.google.com:19302`. This discovers connection candidates; it does not host your movie.
- Direct P2P requires compatible network/NAT/firewall conditions. If it fails, configure a working STUN/TURN relay in Optional network settings before generating connection codes. TURN is not provided, can cost money and relays encrypted traffic. A TURN service reachable from both users is required when direct connections are blocked.
- Actual access from Iran is not guaranteed. GitHub Pages, STUN, and WebRTC connectivity must be tested from both locations. Codes may reveal network addresses, so send them only to the intended recipient. The site has no user accounts or password-based authentication.
- The host browser must support HTMLMediaElement.captureStream; desktop Chrome/Edge recommended. File decoding depends on browser codecs. Safari is not supported as host. The video may be re-encoded by WebRTC, with network-dependent quality/latency. No server-side transcoding, subtitles or camera/video calling. Microphone access requires HTTPS and browser permission. Text messages remain in the current page only; no message history is stored by the application. Both users must use version 2; v1 connection codes are not compatible.
- Use only videos you have the right to share. No movies are stored on GitHub or any application server. A TURN relay, if configured, forwards encrypted media.

## Validation (v2)

- `node --check app-v2.js`: passed.
- Headless Chromium with locally injected page assets: real SDP offer/answer generation and application; separate movie video, movie audio and bidirectional microphone audio transceivers and track routing: passed.
- Text messages in both directions (including Persian and literal HTML-like content) using a simulated data-channel transport: passed.
- Microphone on/off and sender track replacement with a synthetic audio source, as well as local movie play, pause and seek: passed. No uncaught JavaScript errors observed.
- Browser environment blocks normal navigation and direct ICE connectivity. The test did not establish a real WebRTC transport. Actual media and text delivery, microphone hardware permissions, and connectivity between Spain and Iran must be tested after deployment.
