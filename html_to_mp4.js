#!/usr/bin/env node
/**
 * html-to-mp4.js v6
 * Usa CDP Page.screencast — captura nativa de Chrome en tiempo real.
 * Sin aceleración, sin frames perdidos.
 *
 * Uso:
 *   node html_to_mp4.js --input "Video Barbería.html" --duration 35 --fps 30
 */

const puppeteer = require("puppeteer");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const CONFIG = {
  input: null,
  output: null,
  duration: 10,
  fps: 30,
  width: 1080,
  height: 1920,
  crf: 16,
  preset: "slow",
  port: 8765,
};

function parseArgs() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--input":    CONFIG.input    = args[++i]; break;
      case "--output":   CONFIG.output   = args[++i]; break;
      case "--duration": CONFIG.duration = parseFloat(args[++i]); break;
      case "--fps":      CONFIG.fps      = parseInt(args[++i]); break;
      case "--width":    CONFIG.width    = parseInt(args[++i]); break;
      case "--height":   CONFIG.height   = parseInt(args[++i]); break;
      case "--crf":      CONFIG.crf      = parseInt(args[++i]); break;
      case "--preset":   CONFIG.preset   = args[++i]; break;
      case "--port":     CONFIG.port     = parseInt(args[++i]); break;
    }
  }

  if (!CONFIG.input) { console.error("❌ Falta --input"); process.exit(1); }
  if (!fs.existsSync(CONFIG.input)) { console.error(`❌ No existe: ${CONFIG.input}`); process.exit(1); }
  if (!CONFIG.output) {
    CONFIG.output = path.join(
      process.cwd(),
      path.basename(CONFIG.input, path.extname(CONFIG.input)) + ".mp4"
    );
  }
}

// ─── Servidor HTTP ─────────────────────────────────────────────────────────────
function startServer(rootDir) {
  const mimeMap = {
    ".html":"text/html", ".jsx":"application/javascript", ".js":"application/javascript",
    ".css":"text/css", ".json":"application/json", ".png":"image/png",
    ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".gif":"image/gif",
    ".svg":"image/svg+xml", ".webp":"image/webp", ".woff":"font/woff",
    ".woff2":"font/woff2", ".ttf":"font/ttf", ".mp3":"audio/mpeg",
    ".mp4":"video/mp4", ".webm":"video/webm",
  };
  const server = http.createServer((req, res) => {
    let urlPath;
    try {
      urlPath = decodeURIComponent(req.url.split("?")[0]);
    } catch {
      res.writeHead(400); res.end("Bad request"); return;
    }
    // Solo se sirven archivos dentro de la carpeta del HTML (evita ../ y rutas absolutas)
    const filePath = path.resolve(rootDir, "." + path.sep + urlPath);
    const rel = path.relative(rootDir, filePath);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      res.writeHead(403); res.end("Forbidden"); return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404); res.end("Not found"); return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": mimeMap[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise(resolve => server.listen(CONFIG.port, "127.0.0.1", () => resolve(server)));
}

// ─── Captura con CDP Screencast ────────────────────────────────────────────────
async function captureFrames(url, framesDir) {
  fs.mkdirSync(framesDir, { recursive: true });

  const browser = await puppeteer.launch({
    headless: "new",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--autoplay-policy=no-user-gesture-required",
      "--disable-web-security",
      `--window-size=${CONFIG.width},${CONFIG.height}`,
    ],
    defaultViewport: { width: CONFIG.width, height: CONFIG.height },
  });

  const page = await browser.newPage();
  const client = await page.createCDPSession();

  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });

  console.log("⏳ Esperando que cargue React (5s)...");
  await new Promise(r => setTimeout(r, 5000));

  console.log(`⏺  Grabando ${CONFIG.duration}s con CDP Screencast a ${CONFIG.fps}fps...\n`);

  let frameCount = 0;
  const timestamps = []; // instante (s) en que Chrome pintó cada frame
  const startTime = Date.now();

  // CDP Screencast: captura nativa de Chrome en tiempo real
  await client.send("Page.startScreencast", {
    format: "png",
    quality: 100,
    maxWidth: CONFIG.width,
    maxHeight: CONFIG.height,
    everyNthFrame: 1,
  });

  await new Promise((resolve) => {
    client.on("Page.screencastFrame", async ({ data, sessionId, metadata }) => {
      // Confirmar recepción (necesario para que Chrome siga enviando frames)
      await client.send("Page.screencastFrameAck", { sessionId }).catch(() => {});

      const elapsed = (Date.now() - startTime) / 1000;

      // Parar al llegar a la duración
      if (elapsed >= CONFIG.duration) {
        await client.send("Page.stopScreencast").catch(() => {});
        resolve();
        return;
      }
      timestamps.push(metadata && metadata.timestamp ? metadata.timestamp : Date.now() / 1000);

      // Guardar frame
      const framePath = path.join(framesDir, `frame_${String(frameCount).padStart(6, "0")}.png`);
      fs.writeFileSync(framePath, Buffer.from(data, "base64"));
      frameCount++;

      // Progreso
      const pct = Math.round((elapsed / CONFIG.duration) * 100);
      process.stdout.write(`\r  ${pct}% — ${frameCount} frames — ${elapsed.toFixed(1)}s / ${CONFIG.duration}s`);
    });

    // Safety timeout
    setTimeout(async () => {
      await client.send("Page.stopScreencast").catch(() => {});
      resolve();
    }, (CONFIG.duration + 10) * 1000);
  });

  console.log(`\n  ✅ ${frameCount} frames capturados`);
  await browser.close().catch(() => {});
  const endTs = timestamps.length
    ? Math.max(timestamps[0] + CONFIG.duration, timestamps[timestamps.length - 1] + 1 / CONFIG.fps)
    : 0;
  return { frameCount, timestamps, endTs };
}

// ─── Ensamblar MP4 ─────────────────────────────────────────────────────────────
function assembleMp4(framesDir, { frameCount, timestamps, endTs }) {
  return new Promise((resolve, reject) => {
    if (frameCount === 0) return reject(new Error("Chrome no envió ningún frame"));
    console.log(`\n🎥 Ensamblando MP4 a ${CONFIG.fps} fps...`);

    // Cada frame dura hasta que Chrome pintó el siguiente: así se respeta el
    // timing real aunque la página no repinte a ritmo constante.
    const name = i => `frame_${String(i).padStart(6, "0")}.png`;
    const lines = ["ffconcat version 1.0"];
    for (let i = 0; i < frameCount; i++) {
      const next = i + 1 < frameCount ? timestamps[i + 1] : endTs;
      lines.push(`file '${name(i)}'`, `duration ${Math.max(next - timestamps[i], 0.001).toFixed(6)}`);
    }
    lines.push(`file '${name(frameCount - 1)}'`); // el demuxer concat ignora la duración del último
    const listPath = path.join(framesDir, "frames.txt");
    fs.writeFileSync(listPath, lines.join("\n") + "\n");

    const ff = spawn("ffmpeg", [
      "-y",
      "-f", "concat",
      "-i", listPath,
      "-vf", `fps=${CONFIG.fps}`,
      "-c:v", "libx264",
      "-crf", String(CONFIG.crf),
      "-preset", CONFIG.preset,
      "-pix_fmt", "yuv420p",
      "-movflags", "+faststart",
      CONFIG.output,
    ]);

    ff.stderr.on("data", d => {
      const m = d.toString().match(/frame=\s*(\d+)/);
      if (m) process.stdout.write(`\r  ⏳ ensamblando frame ${m[1]}...`);
    });

    ff.on("close", code => {
      if (code === 0) {
        const mb = (fs.statSync(CONFIG.output).size / 1024 / 1024).toFixed(1);
        console.log(`\r  ✅ ${CONFIG.output} (${mb} MB)              `);
        fs.rmSync(framesDir, { recursive: true, force: true });
        resolve();
      } else {
        reject(new Error(`FFmpeg código ${code}`));
      }
    });
  });
}

// ─── Main ──────────────────────────────────────────────────────────────────────
(async () => {
  parseArgs();

  const rootDir   = path.dirname(path.resolve(CONFIG.input));
  const fileName  = path.basename(CONFIG.input);
  const framesDir = path.join(process.cwd(), `_frames_${Date.now()}`);

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  🎬 html-to-mp4 v6");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`  Input  : ${CONFIG.input}`);
  console.log(`  Output : ${CONFIG.output}`);
  console.log(`  Dur.   : ${CONFIG.duration}s @ ${CONFIG.width}×${CONFIG.height}, ${CONFIG.fps} fps\n`);

  const server = await startServer(rootDir);
  const url = `http://127.0.0.1:${CONFIG.port}/${encodeURIComponent(fileName)}`;
  console.log(`🌐 Servidor: ${url}\n`);

  try {
    const capture = await captureFrames(url, framesDir);
    await assembleMp4(framesDir, capture);
    console.log("\n✨ ¡Listo!\n");
  } catch (err) {
    console.error("\n❌ Error:", err.message);
    if (fs.existsSync(framesDir)) fs.rmSync(framesDir, { recursive: true, force: true });
  } finally {
    server.close();
  }
})();
