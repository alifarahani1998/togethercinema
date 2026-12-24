# TogetherCinema P2P — v3.0

A two-person private watch party built with static HTML, CSS and JavaScript. No build step, backend, Firebase, database, or movie upload to GitHub. Version 3 replaces manual WebRTC code exchange with Gzip-compressed invitation/response links and small `.tc3` connection files. The movie, playback controls, text chat and voice chat still use WebRTC. The guest sees a live stream, so synchronization is subject to network delay.

## Deploy or update GitHub Pages

1. Upload `index.html`, `style-v3.css`, `app-v3.js` and optionally `README.md` to the root of your existing repository's `main` branch. Replace the old `index.html`. The old CSS/JS are no longer used and can be removed.
2. If Pages is already enabled, no settings change is required. Otherwise, go to **Settings → Pages**, choose **Deploy from a branch**, `main`, `/ (root)`, and Save.
3. Open the published HTTPS address, normally `https://YOUR-USERNAME.github.io/togethercinema/`. Both users must use version 3. Reload if an older cached page appears.

## Connect using links (recommended)

1. Host opens the website in desktop Chrome or Edge, clicks **Host a movie**, and selects a local MP4 (H.264/AAC) or WebM.
2. Click **Create invitation**, then **Copy invitation link**. Send this link privately to the guest. Keep the original host tab open, without reloading it.
3. Guest opens the invitation in a current desktop browser. The guest role and WebRTC response are generated automatically. Once ready, click **Copy response link** and send it back privately. Keep the guest tab open.
4. Host opens the response link in a **new tab in the same browser and browser profile** as the original host tab (not an in-app browser, private window or another browser). The response is forwarded to the original tab via BroadcastChannel. When the response tab says it was accepted, return to the original tab and close the response tab if desired. Response accepted means signaling succeeded; wait for Connected on both devices before playing.
5. Host presses Play. Both users can control playback and use text and voice chat. If needed, guest presses **Enable guest playback / audio** or **Enable friend's audio**. Use headphones to avoid acoustic echo.

If automatic link forwarding does not work, copy the response link into **Or paste the response link here** on the original host tab and click **Connect manually**. If a messaging service truncates long links or strips their URL fragments, use the file method below. Links contain compressed connection data and may still be a few thousand characters; there is no short-link server. Two transfers (invitation and reply) are necessary without a signaling service.

## Connect using files (alternative)

1. Host selects a movie and creates an invitation as above. Click **Download connection file** and send the `.tc3` invitation file to the guest as a document.
2. Guest opens the normal website, selects **Join a friend**, and imports the invitation using **Or import invitation file**. A response is generated automatically.
3. Guest downloads the response connection file and sends it back. Host imports it using **Or import response file** in the original host tab. The response is applied automatically.
4. Wait for Connected and start playback. Do not upload `.tc3` files to the GitHub repository.

## Text and voice chat

Live chat supports Unicode including Persian. Click **Turn microphone on** and grant microphone access to speak; click again to stop capturing. Each person can adjust movie volume and friend's voice independently. No camera calling. Messages are not stored by the application. To change the movie or start a new session, both users reset and repeat the invitation process.

## Network and limitations

- Default STUN: `stun:stun.l.google.com:19302` (network discovery only). No Firebase or external signaling service is used. If you need a custom STUN/TURN server, configure **Optional network settings** before generating the invitation/response. Guest should use manual link entry or file import after configuring those settings rather than opening the invitation directly, which starts generation immediately.
- Direct P2P depends on compatible network/NAT/firewall conditions. If blocked, a working TURN relay accessible to both users may be necessary. TURN is not provided and may cost money. Actual access to GitHub Pages, STUN and WebRTC from Iran is not guaranteed.
- The host browser must support HTMLMediaElement.captureStream; desktop Chrome/Edge recommended. Current browsers with CompressionStream and DecompressionStream are required. Safari is not supported as host. Microphone requires HTTPS and browser permission. The host must keep the original tab open and computer awake. File decoding and streaming quality depend on browser codecs and network.
- Links/files contain SDP connection details (including possible network addresses). Share them only with your intended recipient. The link's URL fragment is not sent in normal HTTP requests and is removed from the address bar after processing, but messaging apps/browser history may retain it. BroadcastChannel forwards the answer locally between same-origin tabs in the same browser profile. This is not account-based authentication. A random session identifier prevents accidental cross-session answer application. Anyone with the invitation could attempt to answer, so keep it private.
- Use only videos you have the right to share. No movies are stored on GitHub or any application server. A TURN relay, if configured, forwards encrypted media.

## Validation

- JavaScript syntax checked with Node.js.
- Browser tests with injected page assets: real SDP offer/answer generation, Gzip/base64url round trip, automatic guest response generation from invitation data, response file import, host movie retained, and voice transceivers present. No uncaught JavaScript errors observed in these tests.
- Simulated BroadcastChannel delivery and acknowledgment across host/response pages, applying real SDP and rejecting a mismatched session identifier: passed. Actual cross-tab browser transport was not independently verified.
- In one test, a v2-style Base64 invitation of 9,588 characters became a v3 invitation link of 2,252 characters (approximately 77% shorter); lengths depend on SDP and network candidates.
- The test environment blocks normal browser navigation and does not establish real ICE connectivity. End-to-end testing via a deployed GitHub Pages URL and between the two real devices remains necessary.
