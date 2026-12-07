import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {WORKSPACE} from '../contract.mjs';
import {AGENCY_DIRECTORY} from '../examples/agency.mjs';
import {loadProject} from '../project.mjs';
import {exportBoard, makeDirectorServer} from '../server.mjs';

const require = createRequire(import.meta.url);
const runtime = path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node');
const {chromium} = require(path.join(runtime, 'node_modules/playwright'));
const chrome = path.join(WORKSPACE, 'remotion/node_modules/.remotion/chrome-headless-shell/win64/chrome-headless-shell-win64/chrome-headless-shell.exe');
const demo = fs.mkdtempSync(path.join(WORKSPACE, '.cache/director-browser-test-'));
fs.mkdirSync(path.join(demo, 'previews'));
for (const file of ['director-plan.json', 'design-spec.md', 'asset-registry.json', 'critique.json', 'previews/manifest.json']) {
  fs.copyFileSync(path.join(AGENCY_DIRECTORY, file), path.join(demo, file));
}
const server = makeDirectorServer(demo);
await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/director-board.html`;
const browser = await chromium.launch({executablePath: chrome, headless: true});
try {
  const window = await browser.newPage({viewport: {width: 1440, height: 940}});
  const failures = [];
  window.on('pageerror', (error) => {failures.push(error.message);});
  await window.goto(url);
  await window.getByRole('heading', {name: '独家代理与推广动力', exact: true}).waitFor();
  assert.equal(await window.locator('.track-row').count(), 18);
  assert.equal(await window.locator('.shot-block').count(), 12);
  await window.waitForFunction(() => document.querySelector('video').videoWidth === 1080, {timeout: 15000});
  await window.screenshot({path: path.join(demo, 'desktop.png'), fullPage: true});
  await window.locator('#shot-rail button').filter({hasText: '解释收费条件'}).click();
  await window.getByRole('button', {name: '播此片段', exact: true}).click();
  await window.waitForFunction(() => document.querySelector('video').currentSrc.includes('remotion.director.fees') && document.querySelector('video').duration > 8);
  await window.getByRole('button', {name: '修改设计', exact: true}).click();
  await window.locator('[name="by"]').fill('浏览器测试夹具');
  await window.locator('[name="score"]').fill('8');
  await window.locator('[name="comment"]').fill('仅用于自动测试');
  await window.getByRole('button', {name: '保存镜头', exact: true}).click();
  await window.getByText('当前版本已保存。').waitFor();
  assert.equal(loadProject(demo).plan.shots[2].review.score, 8);
  await window.getByRole('button', {name: '资产库', exact: true}).click();
  await window.locator('#asset-search').fill('Thinking Music');
  await window.locator('.asset-card').filter({hasText: 'Thinking Music'}).first().waitFor();
  assert.ok(await window.locator('.asset-card audio').count() > 0);
  await window.getByRole('button', {name: '方案审核', exact: true}).click();
  await window.getByRole('button', {name: '批准此版方案', exact: true}).click();
  await window.locator('[name="by"]').fill('隔离测试夹具');
  await window.locator('[name="note"]').fill('自动测试批准写入，不代表人工审核');
  await window.getByRole('button', {name: '确认批准', exact: true}).click();
  await window.getByRole('button', {name: '确认批准', exact: true}).waitFor({state: 'hidden'});
  assert.equal(loadProject(demo).plan.approval.status, 'approved');
  const offline = await browser.newPage({viewport: {width: 390, height: 844}});
  await offline.goto(pathToFileURL(exportBoard(demo)).href);
  await offline.getByRole('heading', {name: '独家代理与推广动力', exact: true}).waitFor();
  assert.equal(await offline.locator('body').evaluate((node) => node.scrollWidth), 390);
  await offline.screenshot({path: path.join(demo, 'mobile.png'), fullPage: true});
  const download = offline.waitForEvent('download');
  await offline.getByRole('button', {name: '导出方案', exact: false}).click();
  assert.equal((await download).suggestedFilename(), 'director-plan.json');
  assert.deepEqual(failures, []);
  process.stdout.write(`${demo}\n导演台实测轨道、媒体预览、镜头编辑、审批、移动布局和 JSON 下载通过。\n`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
