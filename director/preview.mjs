import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {findTrack, frameToMs, planDigest, readJson, sha256, WORKSPACE, writeJson} from './contract.mjs';
import {localRevision, writeRegistry} from './registry.mjs';

export const FFMPEG = path.join(WORKSPACE, '.tools', 'ffmpeg-9.1-essentials_build', 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
export const FFPROBE = path.join(path.dirname(FFMPEG), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');

export function runMedia(binary, args, {cwd, capture = true} = {}) {
  const ran = spawnSync(binary, args.map(String), {cwd, windowsHide: true, encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', maxBuffer: 32 * 1024 * 1024});
  if (ran.error) throw ran.error;
  if (ran.status !== 0) throw new Error(`${path.basename(binary)} ${ran.status}\n${ran.stderr ?? ''}`);
  return ran;
}

const settings = {
  fees: {composition: 'DirectorFeeConditions', title: '什么时候收成功费？', phases: ['earned_frame', 'sides_frame', 'no_sale_frame']},
  promotion: {composition: 'DirectorPromotionPath', title: '推广回报为什么会错位？', phases: ['promotion_frame', 'sale_frame', 'outcome_frame']},
};

const fileHash = (file) => sha256(fs.readFileSync(file));
export const previewIdentity = (event, timeline) => sha256(JSON.stringify({timeline, event}));

function draftSubtitles(plan, event) {
  const start = frameToMs(event.start_frame, plan.timeline.fps);
  const end = frameToMs(event.end_frame, plan.timeline.fps);
  const stamp = (value) => new Date(value).toISOString().slice(11, 23).replace('.', ',');
  return plan.time_mapping.subtitles.filter((row) => row.target_start_ms < end && start < row.target_end_ms)
    .map((row, i) => `${i + 1}\n${stamp(Math.max(0, row.target_start_ms - start))} --> ${stamp(Math.min(end, row.target_end_ms) - start)}\n${row.text}`).join('\n\n') + '\n';
}

export function buildPreviews(project, requested) {
  const {directory, plan, registry} = project;
  const native = findTrack(plan, 'remotion').filter((event) => settings[event.params.scene]);
  const events = native.filter((event) => requested.includes(event.id));
  if (!events.length || events.length !== new Set(requested).size) throw new Error('预览只接受已登记的图解事件 ID');
  const previewRoot = path.join(directory, 'previews');
  const manifestFile = path.join(previewRoot, 'manifest.json');
  const manifest = fs.existsSync(manifestFile) ? readJson(manifestFile) : {scope: '局部原型，等待人工审批', scenes: {}};
  const entry = (id) => registry.entries.find((asset) => asset.id === id);
  const voice = entry('media.voice')?.path;
  const bed = entry('media.bed')?.path;
  if (!voice || !bed) throw new Error('局部带声预览需要锁轴的口播与音乐分轨');
  const remotion = path.join(WORKSPACE, 'remotion');
  for (const event of events) {
    const {fps, width, height} = plan.timeline;
    const len = event.end_frame - event.start_frame;
    const config = settings[event.params.scene];
    const [phaseOne, phaseTwo, phaseThree] = config.phases.map((key) => event.params[key]);
    if (![phaseOne, phaseTwo, phaseThree].every((frame) => Number.isInteger(frame) && frame >= event.start_frame && frame < event.end_frame) ||
        phaseOne > phaseTwo || phaseTwo > phaseThree) throw new Error(`${event.id} 的动效分段不在镜头中或顺序不正确`);
    const signature = previewIdentity(event, plan.timeline);
    const folder = path.join(previewRoot, `${event.id.toLowerCase()}-${signature.slice(0, 10)}`);
    fs.mkdirSync(folder, {recursive: true});
    const graphic = path.join(folder, 'graphic.mp4');
    const preview = path.join(folder, 'preview.mp4');
    const thumbnail = path.join(folder, 'poster.jpg');
    const props = path.join(folder, 'props.json');
    writeJson(props, {fps, width, height, frames: len, startFrame: event.start_frame, phaseOne, phaseTwo, phaseThree,
      label: '口播示例', title: config.title});
    runMedia(process.execPath, [path.join(remotion, 'node_modules/@remotion/cli/remotion-cli.js'), 'render',
      'director-preview/index.tsx', config.composition, graphic, `--props=${props}`, '--codec=h264',
      '--muted', '--concurrency=2', '--is-production=false', '--log=warn'], {cwd: remotion, capture: false});
    fs.writeFileSync(path.join(folder, 'overlay.srt'), draftSubtitles(plan, event), 'utf8');
    const start = (event.start_frame / fps).toFixed(9);
    const length = (len / fps).toFixed(9);
    const graph = '[1:a][2:a]amix=inputs=2:normalize=0:duration=shortest[a]';
    const captions = "subtitles=overlay.srt:force_style='FontName=Microsoft YaHei,FontSize=13,PrimaryColour=&H00FFFFFF,BackColour=&H66000000,BorderStyle=3,Outline=2,Shadow=0,MarginV=18'";
    runMedia(FFMPEG, ['-v', 'error', '-y', '-i', graphic, '-ss', start, '-t', length, '-i', voice,
      '-ss', start, '-t', length, '-i', bed, '-filter_complex', graph, '-map', '0:v', '-map', '[a]',
      '-vf', captions, '-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-t', length, '-movflags', '+faststart', preview], {cwd: folder});
    const stateFrame = Math.min(len - 1, phaseThree - event.start_frame + 11);
    runMedia(FFMPEG, ['-v', 'error', '-y', '-ss', (stateFrame / fps).toFixed(6), '-i', preview,
      '-frames:v', '1', '-vf', 'scale=540:720', thumbnail]);
    const info = JSON.parse(runMedia(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
      'stream=width,height,nb_frames', '-of', 'json', preview]).stdout).streams[0];
    if (info.width !== width || info.height !== height || Number(info.nb_frames) !== len) throw new Error(`${event.id} 的预览画幅或帧数不符`);
    manifest.scenes[event.id] = {event_id: event.id, plan_revision: plan.revision, plan_digest: planDigest(plan), event_digest: signature,
      composition: config.composition, start_frame: event.start_frame, end_frame: event.end_frame,
      graphic, graphic_sha256: fileHash(graphic), video: preview, thumbnail, audio: '已确认口播与音乐分轨，未混入候选音效', frames: len};
    const asset = entry(event.asset_id);
    asset.preview = preview;
    asset.thumbnail = thumbnail;
    asset.preview_revision = localRevision(preview);
    writeJson(manifestFile, manifest);
    writeRegistry(directory, registry, false);
    process.stdout.write(`已生成 ${event.id} ${preview}\n`);
  }
  writeMotionEvidence(project, manifest);
  return manifest;
}

export function writeMotionEvidence(project, manifest = readJson(path.join(project.directory, 'previews/manifest.json'))) {
  const {directory, plan, registry} = project;
  const events = [...findTrack(plan, 'remotion'), ...findTrack(plan, 'hyperframes')];
  const results = events.map((event) => {
    const existing = manifest.scenes[event.id];
    const asset = registry.entries.find(({id}) => id === event.asset_id);
    const fromOriginal = asset?.engine === 'hyperframes' && asset.preview && fs.existsSync(asset.preview);
    const matching = existing?.event_digest === previewIdentity(event, plan.timeline);
    return {id: event.id, start_frame: event.start_frame, end_frame: event.end_frame, asset_id: event.asset_id,
      preview: matching ? existing.video : fromOriginal ? asset.preview : null,
      checks: matching ? ['实际文件已渲染并核对画幅和帧数'] : fromOriginal ? ['沿用此前实际渲染的转章文件'] : [],
      review: '等待人工同意此版运动和构图', notes: '局部预览层。正式成片还需复核字幕、声音和预设轨道叠加。'};
  });
  const result = {timeline_id: plan.timeline.id, plan_digest: planDigest(plan), scope: 'local_prototype', scenes: results};
  writeJson(path.join(directory, 'motion-qc.json'), result);
  return result;
}
