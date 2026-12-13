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

To test the simulation and refresh the single HTML file served by GitHub Pages:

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

- `W` / `↑`: accelerate. `S` / `↓`: brake, then hold to reverse.
- `A` / `D` or `←` / `→`: progressive steering. `Space`: handbrake.
- `Q` / `E`: downshift / upshift and select manual. `M`: toggle automatic.
- `G`: garage. Pick a car and press Drive to restart with it. `R`: reset.
- `C`: cycle chase, wide chase and bumper cameras. `V`: toggle sound.
- `F`: fullscreen where supported. `Esc` / `P`: pause or resume.
- Touchscreens have independent steering and pedal buttons. Tap the gear
  indicator for auto/manual. Landscape offers more space for the controls.

The driving model uses a fixed 120 Hz simulation with longitudinal drive,
braking, drag, lateral tire forces, yaw inertia and limited rear grip under
handbraking. It models handling on flat streets, not full suspension or damage.
Traffic follows lanes with synchronized lights and makes U-turns at the coast.
Other vehicles act as moving obstacles; collisions transfer momentum to the
player, not back to traffic. The 3D buffer scales down on slow devices during
driving; the instruments stay at their original resolution.
