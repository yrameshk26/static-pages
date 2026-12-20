# Vista verification

Build under test: the files in the accompanying production ZIP. Run on Chromium 158 with Playwright 1.66.1 in fresh browser contexts.

| Check | Result |
| --- | --- |
| Node source/playlist/privacy unit tests | 7 passed |
| Responsive layout | Passed at 1920×1080, 1600×900, 1280×720, touchscreen landscape 1024×600, and mobile Chromium profile 390×844 |
| No initial video/iframe | Passed; first render waits for user input |
| Native MP4 | Bundled Flower video actually advanced; Chromium fullscreen entered and exited |
| HLS via MSE | Bundled HLS reached advancing media time through a blob MediaSource; quality choices exposed |
| Video-switch cleanup | Previous media node detached; only one active player element |
| Local storage | Favorite and recent saved clip survived reload; signed M3U URL not written to storage |
| Errors and recovery | Unsafe URI rejected; simulated stalled MP4 yielded timeout, then manual Retry advanced |
| Tesla UA simulation | Confirmed Park prompted before YouTube iframe creation and again when retry was tapped; no vehicle gear access; autoplay disabled for that iframe |
| YouTube adapter | Approved iframe/official API integration implemented; controlled API stub verified initialization, visibility pause and actionable error 153. Public YouTube streaming was not verified in the test browser |
| Runtime exceptions | No unexpected JavaScript exceptions during the above checks |

These checks do not establish compatibility on an actual Cybertruck. Test all three clips while parked, as described in the README.
