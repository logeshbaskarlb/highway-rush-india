# Highway Rush India

An offline, single-bike 3D arcade racer for Android and WebGL 2 browsers. Download the raw index.html file and open it locally, or install the test APK. Both builds contain Three.js and the entire game. No network permission, backend, account or asset download is needed during play.

## Riding

Auto-acceleration is on. Use the arrow keys to steer, Down to brake, Space for nitro and W for wheelies above 55 km/h. Release nitro to recharge. Press P to pause, then resume or choose Main menu. On mobile hold the matching touch buttons. Close passes earn five coins instead of one.

| Mode | Objective |
| --- | --- |
| Endless | Set a distance record |
| Time attack | Reach 1,500 metres within 60 seconds |
| Police chase | Keep a positive lead until 2 km |
| Career | Finish five stages from 500 metres to 1,500 metres |
| Free ride | Explore without traffic or a timer |

The routes are fictional straight highway environments inspired by Chennai, Bengaluru, Ooty, Kerala and NH 44. Choose sunset, daylight, night, rain or fog. Rain reduces grip and braking. Audio is synthesized locally. Battery saver caps the frame rate at about 30 fps and reduces render resolution. Career stage, settings and distance record use local storage when available.

## Development

Use Node 22 or newer. Run `npm ci`, then `npm run build` and `npm test`. Edit game.ts and shell.html, then rebuild index.html. The Node tests use real Three.js geometry with a mock renderer and cover mode outcomes, controls, traffic, collision bounds, weather and progress.

## Android

The native host uses Android System WebView. It requires Android 8 or newer and WebGL 2. Use a recent WebView. To build locally on Linux, install a JDK, zip, Android SDK Platform 35 and Build Tools 35.0.0. Set ANDROID_HOME, then run `bash android/build.sh` after building the web game. The script creates a local debug key if needed and verifies Highway-Rush-India.apk. Keep the key private and use a separate release signing process for distribution.

Before release, test landscape and portrait touch input, audio, background/resume and frame rate on physical devices. The game uses arcade handling and simplified traffic logic.
