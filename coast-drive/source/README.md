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

## Tracks

Choose Neon City or Glacier Valley in the main menu. Tracks (T) and the pause
menu let you change routes in place. A track change restarts the drive
with the same car. Back to game cancels the switch. Both environments share
the controls and four-car garage. The older alpine.html URL forwards to
the same game.

Glacier Valley features a 2.18 km circuit, 36 m of elevation, timed laps and
96 vehicles in two lanes. Traffic slows through the village and queues behind
slower vehicles. The minimap shows the route and lap time. The best time
lasts until restart. Select the Veloce R in the valley garage to change
its paint. City traffic uses the original intersection and signal system.

## Driving

In Neon City, to try a jump, accelerate straight from the starting lane. The first rise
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

In the city, traffic follows lanes with synchronized lights and makes U-turns at the coast.
Other vehicles act as moving obstacles; collisions transfer momentum to the
player, not back to traffic. The 3D buffer scales down on slow devices during
driving; the instruments stay at their original resolution.

## Rendering notes

The generated material atlas in `src/materials.webp` supplies asphalt, timber,
stone and grass. The generated alpine panorama in `src/alpine/range.webp`
represents only the distant skyline. Roads, terrain, buildings and vehicles
remain 3D. Both images are embedded by the production build.

Traffic uses instanced meshes with separate paint and glass inside 48 metres.
Beyond that distance simpler meshes reduce the cost of the city reflection
pass. The two versions use the same simulation and collision bounds. When
changing traffic geometry, check both tracks in chase view and verify that
vehicles switch detail without disappearing or doubling up.
