# Highway Rush India

Ride a fixed sport bike along a fictional Chennai East Coast Road. The offline 3D prototype uses Three.js, with arcade steering, lean, braking pitch and rechargeable nitro. Traffic includes auto-rickshaws, city buses, cargo trucks, motorcycles and cars.

## Play offline

Download the raw index.html file and open it locally in a WebGL 2 browser with hardware acceleration. Everything needed to play is bundled. No server or installation is required.

- Steer with the left and right arrows. Hold Down to brake or Space to boost.
- Press P to pause or resume. Enter starts or retries. Touch controls support simultaneous input.
- Overtakes earn one coin, or five if clearance is under 85 cm. Best distance persists when browser storage is available.

## Development

Use Node 22 or newer. Run `npm ci` once, then `npm run build` and `npm test`.
Edit game.ts and shell.html, then commit the regenerated index.html alongside the source.
Tests exercise the simulation and scene geometry with a mock renderer. Check GPU rendering and touch controls separately on a device.

Traffic holds its lane and travels at 42 km/h. Handling is a simplified arcade model with rectangular collision bounds.
