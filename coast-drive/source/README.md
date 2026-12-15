# Coast Drive

A standalone Three.js driving game. Open `coast-drive/index.html` in a WebGL 2
browser to play offline, or visit `/static-pages/coast-drive/` on GitHub Pages.
The game makes no network requests after the page loads.

## Development

Use Node 22.12+ and run these commands from `coast-drive/source/`:

```sh
npm ci
npm run dev
```

Run the tests before refreshing the single HTML file served by GitHub Pages:

```sh
npm test
npm run build
cp dist/index.html ../index.html
```

Commit the updated `../index.html` with any changes to the game. GitHub Pages
does not run Vite. Keep [the license notices](../THIRD-PARTY-NOTICES.txt)
with the game when redistributing it. Refresh those notices when updating
Three.js, Lucide or the fonts.

## Driving

To try a jump, accelerate straight from the starting lane. The first rise
is just beyond the lights. Cyan chevrons on the map mark all six crests.
Watch for slower traffic just after landing.

- `W` / `↑`: accelerate. `S` / `↓`: brake, then hold to reverse.
- `A` / `D` or `←` / `→`: progressive steering. `Space`: handbrake.
- `Q` / `E`: downshift / upshift and select manual. `M`: toggle automatic.
- `G`: garage. Drag to rotate the preview. Pick a car and press Drive to
  restart with it, or close the garage to continue your current drive.
- `H` or tap Repair: fix the car in place. `R`: restart at the original street.
- `C`: cycle chase, wide chase and bumper cameras. Drag over the scene to
  look around. Release to let the camera follow the car again.
- `V`: mute or unmute. Sound starts with your first key or tap and fades out
  in the menus. Web Audio synthesizes each engine, passing traffic, tire
  squeal and impacts locally.
- `F`: fullscreen where supported. `Esc` / `P`: pause or resume.
- Touchscreens have independent steering and pedal buttons. Tap the gear
  indicator for auto/manual. Landscape offers more space for the controls.

## How the car responds

At 120 Hz, four spring and damper contacts sample the same road heights as the
visible street. A wheel that lifts off stops contributing grip. A hard landing
compresses the springs and kicks the camera. In a slide, the chase camera
follows some of the car's sideways momentum. The system setting for reduced
motion disables camera shake, speed zoom and streaks.

The damage diagram shows which panels took a hit. A front impact
can cut power and steering lock. Damage at the rear reduces grip there,
and a side impact can make the steering pull. Repairs restore handling as
well as the bodywork. Opening and closing the garage does not fix damage.

Traffic follows lanes with synchronized lights and makes U-turns at the coast.
Other vehicles act as moving obstacles; collisions transfer momentum to the
player, not back to traffic. The 3D buffer scales down on slow devices during
driving; the instruments stay at their original resolution.

## Alpine development build

Run `npx vite build --config vite.alpine.js` and copy `dist/alpine.html` to
`../alpine.html`. The original city build stays separate. For local development
open `/alpine.html` on the Vite dev server.

Drag to orbit the parked car, scroll to zoom and pick a paint colour. Drive
with WASD, arrows or the on-screen pedals. C switches view, Space operates
the handbrake, G or Escape pauses in the garage and R resets the car.
The 2.18 km Glacier Valley loop starts in the village, crosses the inlet
and climbs 36 m before descending to the lake. The minimap shows your
location and heading. The timer uses simulation time and pauses in the
garage. Best laps last until reset. Complete the loop in the forward
direction to record a lap. Rails provide a simple rebound. Traffic and
damage are disabled in this mode. The reflection probe is captured
once at startup. The landscape uses synthetic terrain.
