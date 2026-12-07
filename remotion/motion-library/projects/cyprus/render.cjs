const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const cli = createRequire(require.resolve('@remotion/cli'));
const {bundle} = cli('@remotion/bundler');
const {getCompositions, openBrowser, renderMedia, renderStill} = cli('@remotion/renderer');

const work = path.resolve(process.argv[2]);
const timing = JSON.parse(fs.readFileSync(path.join(work, 'timing.json'), 'utf8'));
const renders = path.join(work, 'renders');
const wanted = process.argv.slice(3);
const scenes = timing.visual.filter(({engine, id}) =>
  engine === 'remotion' && (wanted.length === 0 || wanted.includes(id)));
const sample = {
  B01: [55], M01: [45], B02: [55], B04: [50], M02: [55, 155, 269],
};

async function main() {
  fs.mkdirSync(renders, {recursive: true});
  const serveUrl = await bundle({
    entryPoint: path.join(__dirname, 'index.tsx'),
    publicDir: path.join(work, 'public'),
  });
  const browser = await openBrowser('chrome');
  try {
    const comps = await getCompositions(serveUrl, {puppeteerInstance: browser});
    for (const scene of scenes) {
      const composition = comps.find(({id}) => id.startsWith(scene.id + '-'));
      if (!composition || composition.fps !== timing.fps ||
          composition.durationInFrames !== scene.end - scene.start) {
        throw new Error('Wrong locked duration for ' + scene.id);
      }
      for (const frame of sample[scene.id]) {
        await renderStill({
          serveUrl, composition, puppeteerInstance: browser, frame, scale: .5,
          isProduction: false, output: path.join(renders, scene.id + '-' + frame + '.png'),
        });
      }
      await renderMedia({
        serveUrl, composition, puppeteerInstance: browser,
        codec: 'h264', crf: 18, imageFormat: 'jpeg', jpegQuality: 93, muted: true,
        concurrency: 4, isProduction: false,
        outputLocation: path.join(renders, scene.id + '.mp4'),
      });
      process.stdout.write('Rendered ' + scene.id + '\n');
    }
  } finally {
    await browser.close({silent: true});
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
