# CFZC Tweaks

Honest Windows tweaks for gaming. 186 options, each explained in a sentence or two, and every one can be undone.

![CFZC Tweaks](docs/screenshot.png)

## What it does

- **Six profiles:** Maximum performance, Competitive, Weak PC, Clean, Private and Undisturbed. You see the full list before anything changes.
- **186 options** for gaming, performance and power, mouse and keyboard, desktop, Explorer, privacy, browsers, updates and services, with search. At least 20 per page.
- **Recommendations:** one button on every page turns on what almost nobody will miss.
- **PC check** finds what really slows you down: a 144 Hz monitor stuck at 60 Hz, RAM without XMP or EXPO, old drivers, a full drive.
- **Real tests** for refresh rate, late frames, mouse polling rate and reaction time.
- **Tools:** choose the fast graphics card per game, see live load, manage startup apps.
- **Care:** clear temp files and the shader cache, create a restore point, repair Windows, optimise and check your drive.
- **Share your setup** as a short, readable code like `CFZC:mouse.sticky.dark`.
- **History and undo:** take back a single change or everything. Each option shows exactly which value it changes.

English and German. Three colour themes.

## What it does not do

- It never runs as admin. Most options only touch your own user settings. The 70 marked "Admin" change Windows itself: Windows asks you first, once per click, and imports exactly the values shown under "What exactly?".
- No internet connection and no data collection.
- It never turns off Windows Defender, the firewall, updates, UAC or memory integrity. A test blocks such changes.
- No "0 delay" promises. That does not exist.

## Install

Download `CFZC-Tweaks-Setup.exe` from **Releases** and run it. If you do not want to install anything, take `CFZC-Tweaks-Portable.zip`, extract all of it and start `CFZC Tweaks.exe`.

Windows shows a blue warning because the app is not signed yet. Every release is built by GitHub Actions from this code, and each one lists its SHA-256 checksum so you can compare your download.

Create a restore point before you start. Your old values are stored in `%APPDATA%\CFZC Tweaks\backup.json`.

## Add your own tweak

All tweaks live in [`app/tweaks.js`](app/tweaks.js). Add one entry with an id, a category, texts in German and English, and the registry or power value. See [CONTRIBUTING](CONTRIBUTING.md) for the rules. Then run:

```
npm install
npm test
npm start
```

`npm run build` creates the Windows app in `dist`.

## Deutsch

Ehrliche Windows-Tweaks fürs Gaming: 186 Optionen, jede erklärt, jede lässt sich zurücknehmen. Keine Datensammlung. `CFZC-Tweaks-Setup.exe` unter **Releases** laden und starten.

## Licence

[MIT](LICENSE). The Mona Sans font is under the [SIL Open Font License](app/mona-LICENSE.txt).
