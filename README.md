# html-to-mp4

Record an HTML animation (plain HTML, CSS, or React/JSX loaded in the page) and get an MP4 out of it.

I built this because AI tools like Claude are great at generating animated HTML, but there's no clean way to export that as a video for social media. Screen-recording by hand was slow and inconsistent, so I automated it: open the page in headless Chrome, capture what it paints, and hand the frames to FFmpeg.

```bash
node html_to_mp4.js --input animation.html --duration 15
```

Default output is a vertical **1080×1920** H.264 MP4, ready for Reels, Shorts or TikTok.

## How it works

```
animation.html ──► local HTTP server ──► headless Chrome (Puppeteer)
                    (127.0.0.1:8765)            │
                                                │  CDP Page.startScreencast
                                                ▼
                                       PNG frames on disk ──► FFmpeg ──► animation.mp4
```

1. **Local server.** The HTML's folder is served on `127.0.0.1`, so pages that load `.jsx`, fonts or images don't break the way they do over `file://`.
2. **Puppeteer** opens the page, waits for the network to go idle and then **5 more seconds** so React has time to mount.
3. **CDP screencast.** Chrome pushes every frame it paints through the DevTools Protocol (`Page.startScreencast`), in real time, for `--duration` seconds.
4. **FFmpeg** places each PNG at the moment Chrome painted it, resamples to a constant `--fps` and encodes an H.264 MP4 (`yuv420p`, `+faststart`). The temporary frames are then deleted.

## Requirements

- [Node.js](https://nodejs.org) 18 or newer
- [FFmpeg](https://ffmpeg.org/download.html) available in your `PATH`

| OS | Install FFmpeg |
|---|---|
| Windows | `winget install ffmpeg` |
| macOS | `brew install ffmpeg` |
| Debian / Ubuntu | `sudo apt install ffmpeg` |

## Install

```bash
git clone https://github.com/polfajaardo/html-to-mp4.git
cd html-to-mp4
npm install puppeteer
```

Puppeteer downloads its own Chrome the first time (around 150 MB).

## Usage

```bash
node html_to_mp4.js --input <file.html> [options]
```

| Option | What it does | Default |
|---|---|---|
| `--input` | HTML file to record **(required)** | — |
| `--output` | Where to save the MP4 | `<input name>.mp4` in the current folder |
| `--duration` | Seconds to record | `10` |
| `--fps` | Frame rate of the output video | `30` |
| `--width` | Viewport width (px) | `1080` |
| `--height` | Viewport height (px) | `1920` |
| `--crf` | Quality: lower is better, 0–51 | `16` |
| `--preset` | FFmpeg speed/size trade-off (`veryslow` … `ultrafast`) | `slow` |
| `--port` | Port for the local server | `8765` |

### Examples

```bash
# Landscape 1080p
node html_to_mp4.js --input intro.html --width 1920 --height 1080 --duration 10

# Squeeze out more quality (bigger file, slower)
node html_to_mp4.js --input intro.html --crf 12 --preset veryslow --duration 20
```

Several files at once in PowerShell:

```powershell
Get-ChildItem .\videos\*.html | ForEach-Object {
    node html_to_mp4.js --input $_.FullName --output ($_.FullName -replace '\.html$', '.mp4') --duration 30
}
```

## Things to know

- **Timing follows the page, not the frame count.** Chrome only sends a frame when the page repaints, so each frame is kept on screen until the next one was painted (using Chrome's own timestamps), and FFmpeg then resamples to `--fps`. Pauses and still moments in the animation last exactly as long in the video.
- **Recording is real time.** A 30-second animation takes about 30 seconds to capture, plus encoding.
- **Keep everything in one folder.** Only the HTML's folder (and its subfolders) is served, so images, fonts and `.jsx` files need to live there. Requests that try to escape it with `../` get a `403`.
- **Only record pages you trust.** Chrome is launched with `--no-sandbox` and `--disable-web-security` so local React setups load without fuss. That's fine for your own animations, but don't point it at random HTML from the internet.

## Troubleshooting

**The video is black or the animation doesn't start.** Check the browser console for missing files, and make sure every asset is in the same folder as the HTML. If your app takes longer than 5 seconds to mount, increase the wait in `captureFrames()`.

**`FFmpeg código 1` / `ffmpeg` not found.** FFmpeg isn't in your `PATH`. Install it and open a new terminal.

**`EADDRINUSE`.** Something else is using port 8765. Run with `--port 8790` (or any free port).

## License

[MIT](LICENSE)
