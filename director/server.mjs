import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {FINAL_AXES, PLANNING_AXES, planDigest, readJson, TRACKS} from './contract.mjs';
import {ConflictError, loadProject, releaseBlockers, reviewPlan, saveRevision} from './project.mjs';
import {previewIdentity} from './preview.mjs';
import {approvedVisuals, approveVisuals} from './visual-approval.mjs';
import {recordCritique} from './qc.mjs';

const SOURCE = path.dirname(fileURLToPath(import.meta.url));
const staticFiles = {'/': ['director-board.html', 'text/html; charset=utf-8'], '/director-board.html': ['director-board.html', 'text/html; charset=utf-8'],
  '/board.css': ['board.css', 'text/css; charset=utf-8'], '/board.js': ['board.js', 'text/javascript; charset=utf-8']};
const files = {'director-plan.json': 'application/json; charset=utf-8', 'design-spec.md': 'text/plain; charset=utf-8', 'critique.json': 'application/json; charset=utf-8',
  'time-mapping.json': 'application/json; charset=utf-8', 'asset-registry.json': 'application/json; charset=utf-8', 'qc-report.json': 'application/json; charset=utf-8'};
const types = {'.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac',
  '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp'};

function optionalJson(filename) {
  return fs.existsSync(filename) ? readJson(filename) : null;
}

function registryForDisplay(project) {
  const {directory, registry, plan} = project;
  const manifest = optionalJson(path.join(directory, 'previews/manifest.json'));
  const entries = registry.entries.map((entry) => {
    if (!entry.id.startsWith('remotion.director.')) return entry;
    const event = plan.tracks.find(({id}) => id === 'remotion').events.find(({asset_id}) => asset_id === entry.id);
    const row = manifest?.scenes[event?.id];
    return {...entry, preview: event && row?.event_digest === previewIdentity(event, plan.timeline) ? row.video : null,
      thumbnail: event && row?.event_digest === previewIdentity(event, plan.timeline) ? row.thumbnail : null};
  });
  return {...registry, entries};
}

function displayState(directory, token) {
  const project = loadProject(directory);
  const registry = registryForDisplay(project);
  const known = new Map(registry.entries.map((item) => [item.id, item]));
  const approved = approvedVisuals(project);
  const visualCandidates = project.plan.tracks.filter(({id}) => ['remotion', 'hyperframes'].includes(id)).flatMap(({events}) => events)
    .filter((event) => known.get(event.asset_id)?.preview).map((event) => ({id: event.id, title: event.title, asset_id: event.asset_id, approved: Boolean(approved[event.id])}));
  return {plan: project.plan, plan_digest: planDigest(project.plan), registry, tracks: TRACKS, planningAxes: PLANNING_AXES, finalAxes: FINAL_AXES,
    blockers: releaseBlockers(project), visualCandidates, critique: optionalJson(path.join(directory, 'critique.json')), token, offline: token === null};
}

function statFile(response, filename, type, request) {
  if (!fs.existsSync(filename)) return false;
  const {size} = fs.statSync(filename);
  let [start, end] = [0, size - 1];
  if (request.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
    if (!match || !match[1] && !match[2]) {
      response.writeHead(416, {'Content-Range': `bytes */${size}`}).end();
      return true;
    }
    if (!match[1]) start = Math.max(0, size - Number(match[2]));
    else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    }
    if (start > end || start >= size) {
      response.writeHead(416, {'Content-Range': `bytes */${size}`}).end();
      return true;
    }
  }
  const headers = {'Content-Type': type, 'Content-Length': Math.max(0, end - start + 1), 'Accept-Ranges': 'bytes'};
  if (request.headers.range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  response.writeHead(request.headers.range ? 206 : 200, headers);
  if (request.method === 'HEAD' || size === 0) response.end();
  else {
    const stream = fs.createReadStream(filename, {start, end});
    stream.on('error', () => response.destroy());
    response.on('close', () => stream.destroy());
    stream.pipe(response);
  }
  return true;
}

function json(response, code, data) {
  const body = JSON.stringify(data);
  response.writeHead(code, {'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body)}).end(body);
}

async function payload(request) {
  const maxBytes = 4 * 1024 * 1024;
  const parts = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('请求数据太大');
    parts.push(chunk);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

export function makeDirectorServer(directory) {
  loadProject(directory);
  const token = randomUUID();
  return http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    try {
      const origin = `http://127.0.0.1:${response.socket.localPort}`;
      if (request.headers.host !== new URL(origin).host) {json(response, 403, {error: '本地导演台只响应启动时显示的 127.0.0.1 地址'}); return;}
      const url = new URL(request.url, origin);
      const route = url.pathname;
      if (request.method === 'POST') {
        if (request.headers.origin !== origin || request.headers['x-director-session'] !== token) {
          json(response, 403, {error: '请在当前导演台页面重新打开此操作'});
          return;
        }
        const data = await payload(request);
        if (route === '/api/plan') saveRevision(directory, data.plan, data);
        else if (route === '/api/review') reviewPlan(directory, data);
        else if (route === '/api/visual-review' || route === '/api/critique') {
          const project = loadProject(directory);
          if (data.revision !== project.plan.revision) throw new ConflictError('方案已更新。请刷新再提交审核。');
          if (route === '/api/visual-review') approveVisuals(project, data);
          else recordCritique(project, data);
        }
        else {json(response, 404, {error: '没有此操作'}); return;}
        json(response, 200, displayState(directory, token));
        return;
      }
      if (!['GET', 'HEAD'].includes(request.method)) {json(response, 405, {error: '此接口仅支持打开或读取'}); return;}
      if (route === '/api/state') {json(response, 200, displayState(directory, token)); return;}
      const page = staticFiles[route];
      if (page && statFile(response, path.join(SOURCE, page[0]), page[1], request)) return;
      if (route.startsWith('/download/')) {
        const name = route.slice('/download/'.length);
        if (Object.hasOwn(files, name) && statFile(response, path.join(directory, name), files[name], request)) return;
      }
      const media = /^\/media\/([^/]+)\/(source|preview|thumbnail)$/.exec(route);
      if (media) {
        const displayed = registryForDisplay(loadProject(directory));
        const entry = displayed.entries.find(({id}) => id === decodeURIComponent(media[1]));
        if (entry) {
          const filename = media[2] === 'thumbnail' ? entry.thumbnail : media[2] === 'source' ? entry.path : entry.preview ?? entry.path;
          const type = filename && types[path.extname(filename).toLowerCase()];
          if (type && statFile(response, filename, type, request)) return;
        }
      }
      json(response, 404, {error: '没有找到该文件'});
    } catch (error) {
      if (!response.headersSent) json(response, error instanceof ConflictError ? 409 : 400, {error: error.message});
      else response.destroy();
    }
  });
}

export function exportBoard(directory) {
  const html = fs.readFileSync(path.join(SOURCE, 'director-board.html'), 'utf8');
  const css = fs.readFileSync(path.join(SOURCE, 'board.css'), 'utf8');
  const js = fs.readFileSync(path.join(SOURCE, 'board.js'), 'utf8');
  const data = JSON.stringify(displayState(directory, null)).replaceAll('<', '\\u003c');
  const offline = html.replace('<link rel="stylesheet" href="/board.css">', () => `<style>${css}</style>`)
    .replace('<script src="/board.js" defer></script>', '')
    .replace('</body>', () => `<script type="application/json" id="director-data">${data}</script>\n<script>${js}</script>\n</body>`);
  const filename = path.join(directory, 'director-board.html');
  fs.writeFileSync(filename, offline, 'utf8');
  return filename;
}
