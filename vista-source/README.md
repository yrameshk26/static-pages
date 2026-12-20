# Vista

Vista is a static browser player for YouTube, MP4, and HLS. It has no Vista account, server, analytics, installation, or paid backend. It is not affiliated with Tesla, NASA, Mozilla, or YouTube.

## Run it

- Public app: <https://yrameshk26.github.io/static-pages/vista/>
- Development: from this directory, run `node build.mjs`; then serve `dist/` using a static server, for example `python3 -m http.server 8080 --directory dist`. Open <http://localhost:8080/> for development. Do not open the HTML directly with `file://`.
- Production: upload the contents of `dist/` (not the `dist` directory itself) to an authorized static HTTPS host. For Cloudflare Pages Direct Upload, choose the production ZIP or unzip it and select its contents. For Netlify, drop the extracted production directory. For Vercel use framework preset Other, build command `npm run build` and output directory `dist`. For GitHub Pages place the built files in the published directory or upload the build output in a Pages workflow. No rewrite rule or absolute root paths are needed.
- Cloudflare Pages and Netlify understand the supplied `_headers` file. For Vercel, set the equivalent headers in the host configuration. GitHub Pages does not honor `_headers`; Vista still applies the meta CSP and referrer policy there (meta CSP cannot set `frame-ancestors`).

## Try it while parked

1. Put the Cybertruck in Park. On its browser, open the public HTTPS URL. If the UA identifies as Tesla, Vista asks for confirmation before loading each new media source.
2. Open **Test clips**. Test **Local MP4** first. Confirm that the counter moves and that pause and fullscreen work.
3. Open **Local HLS**. Test startup and controls separately; this uses the same flower clip as bundled HLS segments. This short clip has one rendition; on a multivariant HLS stream the Quality selector lists available renditions.
4. Open **YouTube**. After the official player loads, tap its own Play button if needed. Embedding restrictions are controlled by YouTube and the owner, not Vista. Use **Open in YouTube** if the embed is refused.
5. If a test fails, open **Settings → Playback diagnostics**. Copy the details if you want help. The diagnostics are not sent automatically.

**For passenger/parked use only. Do not watch while driving.** Vista cannot read vehicle gear and does not work around restrictions. It does not resume on returning to the tab or recovering a network connection. The native video and YouTube use normal browser playback and decoding.

## Playback and privacy

- Enter a supported YouTube video link (including short/share/live/embed forms), or a public HTTPS link ending in `.mp4` or `.m3u8`. The URL can include query parameters when needed. H.264 with AAC in MP4 is a good starting format; browser and vehicle support varies. HLS uses native playback where supported or hls.js on MSE. HLS manifests and segments need cross-origin permission; Vista has no media proxy.
- Stream settings offer Low power (480p, 10 s forward/5 s back), Balanced (720p, 20 s/10 s), and High quality (1080p, 30 s/20 s) targets for hls.js. Auto quality applies the preferred cap if the stream offers a matching rendition and the player supports selection. Quality is controlled by the YouTube embed, or may be native browser-controlled for native HLS. No DRM, account integrations, Plex, Jellyfin, radio, PWA, or remote control in this release.
- In native video: tap on the picture to reveal or hide controls; double-tap a side of the picture to skip 10 seconds. Use the controls for volume, mute, speed, fullscreen, and Live (where the stream supports live seek). The timer and secondary indicator show seek position and available buffered video. YouTube controls remain within the provider embed.
- Playlist imports accept extended M3U paste, CORS-enabled HTTPS URL, or upload. Only add playlists you own or have authorization to use. Up to 300 compatible entries and 500 KB per import. Remote channel logo requests occur while viewing an imported list; Vista uses no-referrer requests for those images.
- Settings, recent YouTube videos and bundled test clips, and their favorites/resume positions are local to this browser. History is capped at 50. External direct links and imported channels are session-only to avoid writing signed URLs or tokenized paths to browser storage. Use the reset feature to clear the local data.
- No provider script, iframe or media starts loading on first render. Playing YouTube or opening a remote media source sends requests directly to that provider; normal provider settings and browser policies apply. Vista itself collects no data or playback diagnostics.
- Background/visibility interruption pauses playback; no automatic restart. HLS can retry fetching playlist/segment data at most twice per failed request with a bounded exponential backoff. If a clip is still taking too long, use **Retry**, **Test clips**, or **Diagnostics**.

## Source and tests

```
src/sources.js         source and playlist parsing; platform and buffer targets
src/storage.js         privacy-preserving local data and session-only media
src/players/          native, HLS and official YouTube adapters; lifecycle manager
src/main.js           controls, panel views and diagnostics
public/               original poster/clip assets, bundled HLS segments, hls.js
tests/                Node unit tests and Chromium integration tests
```

`npm test` exercises URL forms, signed-URL persistence, relative subpaths, playlist ingestion, and bounded history. `npm ci && npm run build && npm run test:browser` runs the included Playwright integration suite (Lambda Chromium dependency targets Linux). Set `VISTA_SCREENSHOTS=/path` to record layouts. The YouTube stub deterministically tests adapter wiring, visibility pause and an error condition; it does not stand in for playback from YouTube. Real vehicle testing is not covered by a Tesla UA.

Official references: [YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference), [hls.js](https://github.com/video-dev/hls.js/), [TeslaPlay YouTube guide](https://teslaplay.net/youtube-on-tesla/), [live TV guide](https://teslaplay.net/live-tv-on-tesla/), [personal media guide](https://teslaplay.net/plex-jellyfin-on-tesla/). Asset credits are in [THIRD-PARTY.md](THIRD-PARTY.md).

## Next

Try all three clips in a parked Cybertruck. Use its diagnostics to decide whether to prioritize a live/multivariant HLS test stream or deeper buffering tuning. Keep provider integrations separate from the three existing player adapters.
