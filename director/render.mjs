import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {findTrack, planDigest, sha256, WORKSPACE, writeJson} from './contract.mjs';
import {approvedVisuals} from './visual-approval.mjs';
import {exportDerived, releaseBlockers} from './project.mjs';
import {FFMPEG, FFPROBE, runMedia} from './preview.mjs';
import {HYPERFRAMES_ROOT} from './registry.mjs';

const remotionRoot = path.join(WORKSPACE, 'remotion');
const cli = path.join(remotionRoot, 'node_modules/@remotion/cli/remotion-cli.js');
const stillFile = /\.(png|jpe?g|webp)$/i;
const videoFile = /\.(mp4|mov|webm)$/i;
const rate = 48000;
const visualOrder = ['background', 'brand', 'frame', 'disclaimer', 'broll', 'remotion', 'hyperframes',
  'documents_data', 'map', 'portrait', 'transitions', 'source_label', 'outro'];

function binaryRun(binary, args) {
  const result = spawnSync(binary, args.map(String), {windowsHide: true, encoding: null, maxBuffer: 32 * 1024 * 1024});
  if (result.error || result.status !== 0) throw new Error(result.error?.message ?? result.stderr.toString('utf8'));
  return result.stdout;
}

function exactVideo(file, timeline, minimumFrames, checkSize = false) {
  const video = JSON.parse(runMedia(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,r_frame_rate,nb_frames,duration', '-of', 'json', file]).stdout).streams[0];
  if (!video) throw new Error(`未读到视频 ${file}`);
  const [n, d] = video.r_frame_rate.split('/').map(Number);
  const actual = Number(video.nb_frames) || Math.round(Number(video.duration) * n / d);
  if (!Number.isFinite(actual) || Math.abs(n / d - timeline.fps) > .001 || actual < minimumFrames ||
      checkSize && (video.width !== timeline.width || video.height !== timeline.height || actual !== minimumFrames)) {
    throw new Error(`视频规格或长度与计划不符 ${file}`);
  }
  return actual;
}

export function lockedSources(project) {
  const {plan, registry} = project;
  const entries = new Map(registry.entries.map((entry) => [entry.id, entry]));
  const roll = findTrack(plan, 'aroll');
  if (!roll.length || new Set(roll.map(({asset_id}) => asset_id)).size !== 1) throw new Error('正式合成需一条和锁轴帧数一致的 A-roll 底片');
  const first = roll[0];
  const picture = entries.get(first.asset_id)?.path;
  const voice = entries.get(first.params.voice_asset_id)?.path;
  const music = entries.get(first.params.music_bed_asset_id ?? 'media.bed')?.path;
  if (!picture || !voice || (findTrack(plan, 'bgm').length && !music)) throw new Error('缺少锁轴画面、人声或已确认 BGM 分轨');
  return {picture, voice, music};
}

function hardlink(source, filename) {
  try {fs.linkSync(source, filename);}
  catch (error) {
    if (!['EPERM', 'EXDEV', 'EACCES', 'ENOTSUP'].includes(error.code)) throw error;
    fs.copyFileSync(source, filename, fs.constants.COPYFILE_EXCL);
  }
}

function renderCatalogClip(event, asset, timeline, work) {
  const len = event.end_frame - event.start_frame;
  const file = path.join(work, `${event.id}.mov`);
  const props = path.join(work, `${event.id}-props.json`);
  writeJson(props, {plan: {timeline: {width: timeline.width, height: timeline.height, fps: timeline.fps, durationInFrames: len},
    scenes: [{id: event.id, component_id: asset.component_id, decision: 'USE_MOTION', start_frame: 0, end_frame: len,
      params: event.params.component_params ?? event.params}]}});
  runMedia(process.execPath, [cli, 'render', 'motion-library/production-entry.tsx', 'MotionLibraryProduction', file, `--props=${props}`,
    '--codec=prores', '--prores-profile=4444', '--pixel-format=yuva444p10le', '--image-format=png', '--is-production=false', '--concurrency=2',
    '--log=warn'], {cwd: remotionRoot, capture: false});
  return file;
}

function visualInputs(project, output) {
  const {plan, registry} = project;
  const approved = approvedVisuals(project, true);
  const assets = new Map(registry.entries.map((entry) => [entry.id, entry]));
  const order = ['remotion', 'hyperframes', 'documents_data', 'map', 'broll', 'transitions'];
  const files = [];
  for (const track of order) for (const event of findTrack(plan, track)) {
    if (track === 'transitions' && !event.asset_id) continue;
    const asset = assets.get(event.asset_id);
    if (!asset) throw new Error(`视觉事件 ${event.id} 缺少素材`);
    let file = approved[event.id]?.graphic;
    if (!file && asset.engine === 'remotion') file = renderCatalogClip(event, asset, plan.timeline, output);
    if (!file && asset.engine === 'hyperframes') file = path.join(HYPERFRAMES_ROOT, 'remotion-public',
      'hyperframes-library', asset.component_id, asset.revision, 'asset.mov');
    if (!file) file = asset.path;
    if (!fs.existsSync(file) || !stillFile.test(file) && !videoFile.test(file)) throw new Error(`${event.id} 需已批准且可解码的视觉媒体`);
    const len = event.end_frame - event.start_frame;
    const fadeIn = Math.min(Math.floor(len / 3), event.params.fade_in_frames ?? (track === 'remotion' ? 5 : 0));
    const fadeOut = Math.min(Math.floor(len / 3), event.params.fade_out_frames ?? (track === 'remotion' ? 7 : 0));
    const inFrame = event.params.source_in_frame ?? 0;
    if (![fadeIn, fadeOut, inFrame].every((val) => Number.isInteger(val) && val >= 0)) throw new Error(`视觉事件 ${event.id} 带有无效入点`);
    if (videoFile.test(file)) exactVideo(file, plan.timeline, len + inFrame);
    const role = event.params.layer_role ?? track;
    if (!visualOrder.includes(role)) throw new Error(`${event.id} 的独立画面轨道类型不支持 ${role}`);
    files.push({id: event.id, track: role, file, start: event.start_frame, end: event.end_frame, fadeIn, fadeOut, inFrame,
      still: stillFile.test(file), engine: asset.engine, asset_id: asset.id});
  }
  return files.sort((a, b) => visualOrder.indexOf(a.track) - visualOrder.indexOf(b.track) || a.start - b.start);
}

function observeAction(event, overlay, timeline) {
  const target = event.params.outcome_frame - overlay.start;
  if (event.params.scene !== 'promotion' || !Number.isInteger(target) || target < 4) return null;
  const {width, height} = timeline;
  const even = (number) => Math.floor(number / 2) * 2;
  const crop = `crop=${even(width * .8)}:${even(height * .058)}:${even(width * .1)}:${even(height * .66)}`;
  const pixels = 64 * 12;
  const first = target - 4;
  const count = Math.min(15, overlay.end - overlay.start - first);
  if (count < 13) return null;
  const input = binaryRun(FFMPEG, ['-v', 'error', '-ss', (first / timeline.fps).toFixed(9), '-i', overlay.file,
    '-an', '-vf', `${crop},scale=64:12,format=gray`, '-frames:v', count, '-f', 'rawvideo', '-']);
  if (input.length < count * pixels) return null;
  const reference = (count - 1) * pixels;
  const differences = Array.from({length: count}, (_, j) => {
    let sum = 0;
    for (let i = 0; i < pixels; i++) sum += Math.abs(input[j * pixels + i] - input[reference + i]);
    return sum / pixels;
  });
  if (differences[0] < 12) return null;
  const settled = differences.findIndex((mean, i) => i >= 4 && i + 2 < count && mean < 2 && differences[i + 1] < 2 && differences[i + 2] < 2);
  return settled < 0 ? null : {frame: overlay.start + first + settled, method: '实际图形帧的结果条 ROI，连续三帧与最终状态平均灰度差小于 2',
    start_frame: overlay.start + first, samples: differences.map((val) => Number(val.toFixed(2)))};
}

function writePcm16(file, pcm) {
  const body = Buffer.alloc(44 + pcm.length * 2);
  body.write('RIFF', 0); body.writeUInt32LE(body.length - 8, 4); body.write('WAVEfmt ', 8);
  body.writeUInt32LE(16, 16); body.writeUInt16LE(1, 20); body.writeUInt16LE(2, 22);
  body.writeUInt32LE(rate, 24); body.writeUInt32LE(rate * 4, 28); body.writeUInt16LE(4, 32);
  body.writeUInt16LE(16, 34); body.write('data', 36); body.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) body.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, body);
}

function buildAmbience(project, output) {
  const {plan, registry} = project;
  const events = findTrack(plan, 'ambience');
  if (!events.length) return null;
  const {fps, duration_frames: duration} = plan.timeline;
  const pcm = new Float32Array(Math.round(duration * rate / fps) * 2);
  for (const event of events) {
    const file = registry.entries.find(({id}) => id === event.asset_id).path;
    const start = Math.round(event.start_frame * rate / fps);
    const count = Math.round(event.end_frame * rate / fps) - start;
    const offset = event.params.source_in_ms ?? 0;
    const volume = event.params.gain_db ?? -22;
    if (!Number.isFinite(offset) || offset < 0 || !Number.isFinite(volume) || volume > 0 || volume < -60) {
      throw new Error(`环境音 ${event.id} 的源入点或增益无效`);
    }
    const excerpt = binaryRun(FFMPEG, ['-v', 'error', '-ss', (offset / 1000).toFixed(6), '-i', file,
      '-t', (count / rate).toFixed(9), '-ac', '2', '-ar', rate, '-f', 'f32le', '-']);
    const available = Math.floor(excerpt.length / 8);
    if (available < count - Math.ceil(rate / fps)) throw new Error(`环境音 ${event.id} 的文件不足所选区间`);
    const gain = 10 ** (volume / 20);
    const fade = Math.min(Math.round(rate * .18), Math.floor(count / 3));
    for (let i = 0; i < Math.min(count, available); i++) {
      const envelope = Math.min(1, (i + 1) / Math.max(1, fade), (count - i) / Math.max(1, fade));
      for (let channel = 0; channel < 2; channel++) pcm[(start + i) * 2 + channel] += excerpt.readFloatLE(i * 8 + channel * 4) * gain * envelope;
    }
  }
  const file = path.join(output, 'ambience.wav');
  writePcm16(file, pcm);
  return file;
}

export function postSound(project, visuals, output) {
  const {plan, registry} = project;
  const samples = Math.round(plan.timeline.duration_frames / plan.timeline.fps * rate);
  const tracks = new Map();
  const notes = [];
  for (const event of findTrack(plan, 'sfx')) {
    const related = findTrack(plan, 'remotion').find(({id}) => id === event.params.related_event_id);
    const clip = related && visuals.find(({id}) => id === related.id);
    const observed = clip ? observeAction(related, clip, plan.timeline) : null;
    const cue = plan.cues.find((node) => node.event_id === event.id && node.precision === 'observed_frame');
    const frame = observed?.frame ?? cue?.frame;
    if (frame == null || frame < event.start_frame || frame >= event.end_frame) {
      notes.push({id: event.id, status: 'held', reason: '尚未确认和候选区间一致的实际动作落位。', observed});
      continue;
    }
    const pathToSound = registry.entries.find(({id}) => id === event.asset_id)?.path;
    if (!pathToSound) throw new Error(`音效 ${event.id} 未登记音频路径`);
    const sourceIn = event.params.source_in_ms ?? 0;
    const duration = event.params.source_duration_ms ?? 220;
    const peakDb = event.params.peak_dbfs ?? -32;
    if (!Number.isFinite(sourceIn) || sourceIn < 0 || !Number.isFinite(duration) ||
        duration < 1 || duration > 60000 || !Number.isFinite(peakDb)) {
      throw new Error(`音效 ${event.id} 的源入点、时长或峰值无效`);
    }
    const excerpt = binaryRun(FFMPEG, ['-v', 'error', '-ss', (sourceIn / 1000).toFixed(6), '-i', pathToSound,
      '-t', (duration / 1000).toFixed(6), '-ac', '2', '-ar', rate, '-f', 'f32le', '-']);
    const count = Math.floor(excerpt.length / 8);
    let peak = 0;
    let at = 0;
    for (let i = 0; i < count; i++) {
      const volume = Math.max(Math.abs(excerpt.readFloatLE(i * 8)), Math.abs(excerpt.readFloatLE(i * 8 + 4)));
      if (volume > peak) {peak = volume; at = i;}
    }
    const start = Math.round(frame / plan.timeline.fps * rate) - at;
    if (!peak || start < 0 || start + count > samples) throw new Error(`音效 ${event.id} 空白或超出可放区间`);
    const target = Math.max(-54, Math.min(-16, peakDb));
    const gain = 10 ** (target / 20) / peak;
    const role = event.params.sound_track ?? 'sfx';
    if (!['sfx', 'transition_sfx', 'outro_audio'].includes(role)) throw new Error(`音效事件 ${event.id} 的轨道类型不支持 ${role}`);
    if (!tracks.has(role)) tracks.set(role, new Float32Array(samples * 2));
    const pcm = tracks.get(role);
    for (let i = 0; i < count; i++) {
      const envelope = Math.min(1, (i + 1) / Math.max(1, Math.min(144, at + 1)), (count - i) / Math.max(1, Math.min(960, count - at)));
      for (let channel = 0; channel < 2; channel++) pcm[(start + i) * 2 + channel] += excerpt.readFloatLE(i * 8 + channel * 4) * gain * envelope;
    }
    notes.push({id: event.id, status: 'applied', track: role, at_frame: frame, peak_sample: start + at,
      target_peak_dbfs: target, source_transient_samples: at, scene: related?.id ?? null,
      source_in_ms: sourceIn, source_requested_duration_ms: duration, source_rendered_duration_ms: count * 1000 / rate,
      sync_delta_ms: Number(((start + at) * 1000 / rate - frame * 1000 / plan.timeline.fps).toFixed(3)), observed});
  }
  const stems = {};
  for (const [role, pcm] of tracks) {
    const file = path.join(output, role === 'sfx' ? 'post-visual-sfx.wav' : `${role}.wav`);
    writePcm16(file, pcm);
    stems[role] = file;
  }
  return {stems, notes};
}

export function renderMaster(project, output, {native = true, internalTestFrames = null} = {}) {
  const {plan, registry} = project;
  const blockers = releaseBlockers(project, {forRender: true});
  if (blockers.length) throw new Error(blockers.join('\n'));
  const {picture, voice, music} = lockedSources(project);
  exactVideo(picture, plan.timeline, plan.timeline.duration_frames, true);
  if (fs.existsSync(output)) throw new Error('正式输出需要未使用过的工作目录');
  fs.mkdirSync(output, {recursive: true});
  const frozen = path.join(output, 'director-plan.json');
  writeJson(frozen, plan, true);
  const stages = exportDerived(project, output);
  const visuals = visualInputs(project, output);
  const {stems: effects, notes: sfxEvents} = postSound(project, visuals, output);
  const ambience = buildAmbience(project, output);
  const publicFolder = path.join(output, 'remotion-media');
  fs.mkdirSync(publicFolder);
  const stage = (filename, label) => {
    if (!filename) return undefined;
    const name = label + path.extname(filename);
    hardlink(filename, path.join(publicFolder, name));
    return name;
  };
  const fps = plan.timeline.fps;
  const masterProps = {width: plan.timeline.width, height: plan.timeline.height, fps, frames: plan.timeline.duration_frames,
    picture: stage(picture, 'picture'), voice: stage(voice, 'voice'), music: stage(music, 'music'), sfx: stage(effects.sfx, 'sfx'),
    ambience: stage(ambience, 'ambience'), transitionSfx: stage(effects.transition_sfx, 'transition-sfx'),
    outroAudio: stage(effects.outro_audio, 'outro-audio'),
    overlays: visuals.map((item, i) => ({...item, source: stage(item.file, `visual-${i + 1}`)})),
    captions: findTrack(plan, 'subtitles').map((cue) => ({id: cue.id, start: cue.start_frame, end: cue.end_frame, text: cue.title}))};
  const props = path.join(output, 'remotion-props.json');
  writeJson(props, masterProps);
  const film = path.join(output, internalTestFrames ? 'render-contract-test.mp4' : 'V2.0_Remotion声画版.mp4');
  const testFlags = internalTestFrames ? [`--frames=${internalTestFrames[0]}-${internalTestFrames[1]}`] : [];
  runMedia(process.execPath, [cli, 'render', 'director-composition/index.tsx', 'DirectorMaster', film, `--props=${props}`, `--public-dir=${publicFolder}`,
    '--codec=h264', '--concurrency=2', '--is-production=false', '--log=warn', ...testFlags], {cwd: remotionRoot, capture: false});
  const audioStems = {voice, music, sfx: effects.sfx ?? null, ambience, ...effects};
  const record = {plan_digest: planDigest(plan), revision: plan.revision, engine: 'remotion', video: film, video_sha256: sha256(fs.readFileSync(film)), scope: internalTestFrames ? 'isolated_demo' : 'internal_review',
    video_verified: !internalTestFrames && exactVideo(film, plan.timeline, plan.timeline.duration_frames, true) === plan.timeline.duration_frames,
    audio_stems: audioStems, overlays: visuals, sfx_events: sfxEvents,
    scope_note: 'Remotion 声画版含新动效、字幕和实际音轨。剪映原生文字强调与麦哥套装通过同版独立工程入轨。'};
  writeJson(path.join(output, 'sfx_selection.json'), {events: sfxEvents});
  if (native && !internalTestFrames) {
    const payload = path.join(output, 'jianying-input.json');
    const byId = (id) => registry.entries.find((entry) => entry.id === id)?.path ?? null;
    writeJson(payload, {timeline: plan.timeline, picture, ...audioStems, chapters: plan.chapters,
      subtitles: plan.time_mapping.subtitles, overlays: visuals,
      brand: byId(plan.project.brand_asset_id), emphasis: findTrack(plan, 'emphasis').map((item) => ({...item, preset: byId(item.asset_id)})),
      native_packaging: (plan.project.native_packaging ?? []).map((item) => ({...item, preset: byId(item.asset_id)})),
      plan: frozen, derived: output, digest: stages.plan_digest});
    const result = spawnSync(process.env.DIRECTOR_PYTHON ?? 'python', ['-B', '-X', 'utf8', path.join(WORKSPACE, 'director/jianying_delivery.py'), payload],
      {cwd: WORKSPACE, stdio: 'inherit', windowsHide: true, env: {...process.env, PATH: path.dirname(FFMPEG) + path.delimiter + process.env.PATH}});
    if (result.error || result.status !== 0) throw new Error(result.error?.message ?? '剪映草稿生成失败。请查看执行日志。');
    record.jianying = path.join(output, 'V2.0_剪映工程.zip');
  }
  writeJson(path.join(output, 'execution-record.json'), record);
  return record;
}
