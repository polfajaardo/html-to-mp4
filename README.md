# 🎬 html-to-mp4

Convert HTML animations (including React) to MP4 video using Puppeteer + FFmpeg.

Built to solve a real problem: Claude and other AI tools generate animated HTML files that are impossible to export as video natively. This tool does it automatically.

---

## ✨ Features

- ✅ Works with React/JSX animations
- ✅ Serves files via local HTTP server (solves CORS errors from `file://`)
- ✅ Uses **CDP Screencast** — Chrome's native frame capture protocol
- ✅ Real-time recording (no fast-forward, no skipped frames)
- ✅ High quality H.264 output via FFmpeg
- ✅ Batch convert multiple files

---

## 📋 Requirements

- [Node.js](https://nodejs.org) v18+
- [FFmpeg](https://www.gyan.dev/ffmpeg/builds/) (must be in PATH)
- npm

---

## 🚀 Installation

```bash
git clone https://github.com/YOUR_USERNAME/html-to-mp4.git
cd html-to-mp4
npm install puppeteer
```

### Install FFmpeg

**Windows:**
```powershell
winget install ffmpeg
# or download manually from https://www.gyan.dev/ffmpeg/builds/
```

**macOS:**
```bash
brew install ffmpeg
```

**Linux:**
```bash
sudo apt install ffmpeg
```

---

## 📖 Usage

```bash
node html_to_mp4.js --input animation.html --duration 35
```

### Options

| Option | Description | Default |
|--------|-------------|---------|
| `--input` | Path to HTML file **(required)** | — |
| `--output` | Output MP4 path | same folder as input |
| `--duration` | Recording duration in seconds | `10` |
| `--fps` | Frames per second | `30` |
| `--width` | Viewport width in px | `1080` |
| `--height` | Viewport height in px | `1920` |
| `--crf` | Video quality (0=best, 51=worst) | `16` |
| `--preset` | FFmpeg preset (`slow`, `fast`, `medium`) | `slow` |
| `--port` | Local server port | `8765` |

---

## 💡 Examples

```bash
# Basic usage
node html_to_mp4.js --input animation.html --duration 35

# Custom resolution (landscape)
node html_to_mp4.js --input animation.html --width 1920 --height 1080 --duration 10

# Maximum quality
node html_to_mp4.js --input animation.html --crf 12 --preset veryslow --duration 35
```

### Batch convert (PowerShell)

```powershell
$folder = "C:\path\to\your\files"

@("video1", "video2", "video3") | ForEach-Object {
    Write-Host "Converting: $_"
    node html_to_mp4.js --input "$folder\$_.html" --output "$folder\$_.mp4" --duration 35
}
```

---

## 🔧 How it works

1. **Local HTTP server** — Spins up a Node.js HTTP server so React/JSX files load without CORS errors
2. **Puppeteer** — Opens the HTML in a headless Chrome instance via the local server
3. **CDP Screencast** — Uses Chrome DevTools Protocol's `Page.startScreencast` to capture frames natively in real time
4. **FFmpeg** — Assembles the captured PNG frames into a high-quality H.264 MP4

> This approach guarantees real-time recording — no fast-forward, no dropped frames, even with complex React animations.

---

## 🐛 Troubleshooting

**Black video / animation not playing**
- Make sure all assets (images, fonts, JSX files) are in the same folder as the HTML
- Try increasing the wait time by opening an issue

**CORS errors in console**
- The script handles this automatically via the local HTTP server
- If you still see errors, check that all referenced files exist in the same folder

**FFmpeg not found**
- Make sure FFmpeg is installed and added to your system PATH
- Restart your terminal after installing FFmpeg

---

## 📄 License

MIT
