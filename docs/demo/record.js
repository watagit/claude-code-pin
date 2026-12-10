// Renders demo.html frame by frame and encodes it with ffmpeg.
// Usage: node docs/demo/record.js [out.mp4]   (needs Playwright and ffmpeg)
const { chromium } = require('playwright')
const { spawn } = require('child_process')
;(async () => {
  const out = process.argv[2] || require('path').join(__dirname, 'pin-demo.mp4'), fps = 30
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })
  await p.goto('file://' + require('path').join(__dirname, 'demo.html') + '?capture')
  const total = await p.evaluate(() => TOTAL)
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
  const n = Math.ceil(total / 1000 * fps)
  for (let i = 0; i < n; i++) {
    await p.evaluate(ms => render(ms), i * 1000 / fps)
    const buf = await p.screenshot({ type: 'jpeg', quality: 95 })
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
  }
  ff.stdin.end()
  await new Promise(r => ff.on('close', r))
  await b.close()
  console.log('frames', n)
})()
