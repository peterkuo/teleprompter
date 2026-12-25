# Teleprompter

A minimal, high-contrast offline teleprompter for talks, presentations, and camera shoots on phones, tablets, and desktops.

**Live app:** <https://peterkuo.github.io/teleprompter/>

**Directory:** <https://peterkuo.github.io/webApps/>

## Features

- **Distraction-free high-contrast stage:** Matte obsidian default, **OLED pure black** (reduces glare on 45° beamsplitter glass), and **Paper** light backdrop for bright rehearsal spaces.
- **Adjustable focus guide line:** Softly dimmed surround and crisp amber eyeline markers positioned where your lens sits.
- **Smooth sub-pixel scrolling:** Floating-point `requestAnimationFrame` accumulator with stepless speed control (`10–240 px/s`), live remaining time, and zero jitter tabular readouts.
- **Beamsplitter mirror flip:** Independent **Mirror H** (`scaleX(-1)`) and **Flip V** (`scaleY(-1)`) applied only to the script layer — controls remain upright and readable.
- **Display tuning:** Stepless font size (`24–112 px`), line spacing (`1.2–2.2`), reading width (`45–96%`), eyeline height (`18–65%`), countdown (`Off / 3s / 5s / 10s`), auto-dim controls, optional Screen Wake Lock, and fullscreen toggle.
- **Remote & foot-pedal ready:**
  - `Space` / `K` / tap stage: Play or Pause (cancels active countdown)
  - `↑ / ↓` or `[ / ]`: Adjust speed (`±5 px/s`, hold `Shift` for `±15 px/s`)
  - `← / →` or `PageUp / PageDown`: Jump backward or ahead
  - `R` / `Home`: Reset to top · `End`: Jump to end
  - `H`: Horizontal mirror · `V`: Vertical flip · `G`: Focus guide · `E`: Editor · `F`: Fullscreen · `?`: Help
  - `Ctrl+S` / `⌘S`: Download standalone offline HTML
- **Local multi-script manager:** Create, rename, switch, delete (with Undo), copy, and import/export `.txt` / `.md` files.

## Privacy

All scripts and preferences stay strictly in your browser’s local storage on this device. Nothing is uploaded, no account is required, and no script content is placed in URLs or analytics.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/teleprompter/` using a random cache buster, excluding URL parameters, fragments, scripts, and actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for updates each time you open or reload online. An installed app keeps a separate copy and updates only when you tap **? → Check for updates and install**. Both modes work offline once loaded.

Use `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save a fixed standalone HTML snapshot that never auto-updates.

- **iPhone / iPad:** In Safari, tap **Share → Add to Home Screen → Add**.
- **Android:** In Chrome, tap **⋮ → Install** or **Add to Home screen**.

## Languages

`v001 · Beta` ships polished **English** and **Traditional Chinese (`zh-TW`)** UI, with all 18 localized directory names prepared in `tools/directory-names.json`. Additional UI languages are planned before GA.

## Development

Requires Node.js 22.15+ (or 24+) and Git. Run from this project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Build and verify the standalone offline file via `node tools/offline.mjs`. Releases are published from clean `main` via `node tools/publish.mjs` (or from `../webapp-kit` with `node tools/publish-app.mjs teleprompter --publish --queue`).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
