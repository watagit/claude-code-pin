// Renders demo.html frame by frame and encodes it with ffmpeg.
// Usage: node docs/demo/record.js [out.gif]   (needs Playwright and ffmpeg)
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
;(async () => {
  const out = process.argv[2] || path.join(__dirname, 'pin-demo.gif'), fps = 12
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })
  await p.goto('file://' + path.join(__dirname, 'demo.html') + '?capture')
  const total = await p.evaluate(() => TOTAL)
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-filter_complex', 'scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle', out],
    { stdio: ['pipe', 'inherit', 'inherit'] })
  const n = Math.ceil(total / 1000 * fps)
  for (let i = 0; i < n; i++) {
    await p.evaluate(ms => render(ms), i * 1000 / fps)
    const buf = await p.screenshot({ type: 'png' })
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
  }
  ff.stdin.end()
  const code = await new Promise(r => ff.on('close', r))
  await b.close()
  if (code !== 0) process.exit(code)
  console.log('frames', n)
})()
