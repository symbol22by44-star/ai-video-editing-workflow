import fs from 'node:fs';
import path from 'node:path';
import {FINAL_AXES, planDigest, ratingErrors, readJson, sha256, writeJson} from './contract.mjs';
import {FFMPEG, FFPROBE, runMedia} from './preview.mjs';

function reportPath(directory) {return path.join(directory, 'critique.json');}

function previousRounds(directory, plan) {
  const entry = reportPath(directory);
  return fs.existsSync(entry) ? readJson(entry) : {timeline_id: plan.timeline.id, max_rounds: 3, rounds: []};
}

function readLoudness(file) {
  const measured = runMedia(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=I=-15:TP=-1:LRA=11:print_format=json', '-f', 'null', '-']);
  const payload = /\{\s*"input_i"[\s\S]+?\}/.exec(measured.stderr);
  if (!payload) return null;
  const parsed = JSON.parse(payload[0]);
  const num = (value) => Number.isFinite(Number(value)) ? Number(value) : null;
  return {integrated_lufs: num(parsed.input_i), true_peak_dbtp: num(parsed.input_tp), range_lu: num(parsed.input_lra)};
}

function namedIssue(plan, id, frames, category, evidence, severity, instruction, owner, eventId = null) {
  const shot = plan.shots.find((item) => item.start_frame <= frames[0] && frames[0] < item.end_frame);
  return {id, shot_id: shot?.id ?? null, event_id: eventId, start_frame: frames[0], end_frame: frames[1],
    start_ms: Math.round(frames[0] * 1000 / plan.timeline.fps), end_ms: Math.round(frames[1] * 1000 / plan.timeline.fps),
    category, evidence, severity, instruction, responsible_skill: owner, status: 'open'};
}

function voiceWindows(log, startMarker, stopMarker, duration) {
  const pattern = new RegExp(`${startMarker}:\\s*([\\d.-]+)|${stopMarker}:\\s*([\\d.-]+)`, 'g');
  const spans = [];
  let start = null;
  for (const match of log.matchAll(pattern)) {
    if (match[1]) start = Math.max(0, Number(match[1]));
    else if (start !== null) {spans.push([start, Number(match[2])]); start = null;}
  }
  if (start !== null) spans.push([start, duration]);
  return spans;
}

function labelledSamples(plan, count) {
  const frames = new Map();
  function tag(value, label) {
    const frame = Math.min(count - 1, Math.max(0, value));
    frames.set(frame, [...(frames.get(frame) ?? []), label]);
  }
  tag(0, '首帧');
  tag(count - 1, '尾帧');
  for (const shot of plan.shots) tag(Math.floor((shot.start_frame + shot.end_frame - 1) / 2), `${shot.id} 稳定`);
  const visualTracks = new Set(['remotion', 'hyperframes', 'broll', 'emphasis', 'documents_data', 'map']);
  for (const track of plan.tracks.filter(({id}) => visualTracks.has(id))) for (const event of track.events) {
    tag(event.start_frame + 2, `${event.id} 入场`);
    tag(event.end_frame - 2, `${event.id} 出场`);
  }
  for (const cue of plan.cues) {
    tag(cue.frame, `${cue.id} 卡点`);
    if (cue.kind === 'motion') tag(cue.frame + 9, `${cue.id} 落位`);
  }
  return [...frames].sort(([a], [b]) => a - b).map(([frame, labels]) => ({frame, labels, time_ms: Math.round(frame * 1000 / plan.timeline.fps)}));
}

function contactSheets(file, plan, video, directory) {
  const count = Number(video.nb_frames);
  const samples = labelledSamples(plan, count);
  const sheets = [];
  for (let offset = 0; offset < samples.length; offset += 15) {
    const part = samples.slice(offset, offset + 15);
    const name = `sheet-${String(sheets.length + 1).padStart(2, '0')}.jpg`;
    const select = part.map(({frame}) => `eq(n,${frame})`).join('+');
    runMedia(FFMPEG, ['-v', 'error', '-y', '-i', file, '-an', '-vf',
      `select='${select}',scale=288:-2,tile=5x${Math.ceil(part.length / 5)}:padding=6:margin=9:color=0x202630`, '-frames:v', 1, path.join(directory, name)]);
    sheets.push({file: name, reading_order: '从左到右、从上到下', samples: part});
  }
  return sheets;
}

export function runQuality(project, filename, {scope = 'render', execution = null} = {}) {
  const {directory, plan} = project;
  const film = path.resolve(filename);
  const digest = planDigest(plan);
  const videoDigest = sha256(fs.readFileSync(film));
  const critique = previousRounds(directory, plan);
  const roundType = scope === 'baseline' ? 'baseline' : 'render';
  const prior = critique.rounds.filter((round) => round.scope === roundType && round.plan_digest === digest);
  if (prior.some((round) => round.video_sha256 === videoDigest)) throw new Error('这份成片已有同版本质检。可继续填写评分。');
  const round = prior.length + 1;
  if (roundType === 'render' && round > 3) throw new Error('此版已完成三轮检查，余下问题交由人工确定');
  const output = path.join(directory, 'qc', `${roundType}-${digest.slice(0, 10)}-${String(round).padStart(2, '0')}`);
  fs.mkdirSync(output, {recursive: true});
  const {timeline} = plan;
  const meta = JSON.parse(runMedia(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', film]).stdout);
  const video = meta.streams.find(({codec_type}) => codec_type === 'video');
  const audio = meta.streams.find(({codec_type}) => codec_type === 'audio');
  if (!video) throw new Error('文件没有可解码的视频轨');
  const pts = JSON.parse(runMedia(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_frames', '-show_entries',
    'frame=best_effort_timestamp_time', '-of', 'json', film]).stdout).frames.map((row) => Number(row.best_effort_timestamp_time));
  const frames = pts.length;
  const issues = [];
  const span = [0, timeline.duration_frames];
  const issue = (...args) => issues.push(namedIssue(plan, ...args));
  if (video.width !== timeline.width || video.height !== timeline.height || frames !== timeline.duration_frames) {
    issue('video-format', span, '格式和帧数', `${video.width} × ${video.height}，${frames} 帧`, 'blocking',
      '按已审批的画幅和帧区间重新合成。', 'Video Director');
  }
  const stride = 1 / timeline.fps;
  const badPts = pts.flatMap((stamp, i) => !Number.isFinite(stamp) || Math.abs(stamp - (i ? pts[i - 1] + stride : 0)) > .002 ? [i] : []);
  if (badPts.length) issue('video-pts', [badPts[0], badPts.at(-1) + 1], '帧时序', `实际有 ${badPts.length} 处时间戳和预定帧率不一致`, 'blocking',
    '检查素材变帧率和合成帧率，再重新渲染对应轨道。', 'Video Director');
  const filtered = runMedia(FFMPEG, ['-hide_banner', '-nostats', '-i', film, '-an', '-vf',
    'blackdetect=d=0.12:pix_th=0.05,freezedetect=n=-52dB:d=2.5', '-f', 'null', '-']).stderr;
  const black = [...filtered.matchAll(/black_start:([\d.]+)\s+black_end:([\d.]+)/g)].map((row) => [Number(row[1]), Number(row[2])]);
  for (const [i, [a, b]] of black.entries()) issue(`black-${i + 1}`, [Math.round(a * timeline.fps), Math.round(b * timeline.fps)],
    '黑场', `成片连续黑场 ${a.toFixed(3)}–${b.toFixed(3)} 秒`, 'blocking', '核对画面缺口和素材可解码性。', 'Motion Design');
  const freezes = voiceWindows(filtered, 'freeze_start', 'freeze_end', frames * stride);
  for (const [i, [a, b]] of freezes.entries()) {
    issue(`still-${i + 1}`, [Math.round(a * timeline.fps), Math.round(b * timeline.fps)], '低运动候选',
      `检测到 ${a.toFixed(2)}–${b.toFixed(2)} 秒画面变化极低`, 'review', '结合叙事核对是否是有意阅读停留，再判断是否需要调整。', 'Motion Design');
  }
  const loudness = audio ? readLoudness(film) : null;
  if (!audio || loudness?.integrated_lufs === null || !loudness) issue('audio-missing', span, '成片无有效音频',
    '成片未测到有效响度', 'blocking', '核对口播、音乐等分轨的映射和总音轨。', 'Rhythm Design');
  if (loudness?.true_peak_dbtp !== null && loudness?.true_peak_dbtp > -1) issue('audio-headroom', span, '真峰值越限',
    `真峰值 ${loudness.true_peak_dbtp} dBTP，高于内审目标 −1 dBTP`, 'blocking', '适当衰减总线，然后重新测量。', 'Rhythm Design');
  if (loudness?.integrated_lufs != null && (loudness.integrated_lufs < -16 || loudness.integrated_lufs > -14)) {
    issue('audio-loudness', span, '响度偏离片内目标', `综合响度 ${loudness.integrated_lufs} LUFS`, 'review', '试听并检查各分轨，确认是否需要修改。', 'Rhythm Design');
  }
  const silence = audio ? voiceWindows(runMedia(FFMPEG, ['-hide_banner', '-nostats', '-i', film, '-vn', '-af',
    'silencedetect=noise=-50dB:d=0.30', '-f', 'null', '-']).stderr, 'silence_start', 'silence_end', frames * stride) : [];
  const dialogue = plan.time_mapping.subtitles;
  for (const [i, [a, b]] of silence.entries()) {
    const hit = dialogue.find((row) => Math.min(row.target_end_ms, b * 1000) - Math.max(row.target_start_ms, a * 1000) > 200);
    if (hit) issue(`unexpected-silence-${i + 1}`, [Math.round(a * timeline.fps), Math.round(b * timeline.fps)], '台词段异常静音候选',
      `静音阈值低于 −50 dB，和字幕 ${hit.target_id} 重合`, 'review', '试听对应语句并核对声部，确认是否丢了口播。', 'Rhythm Design');
  }
  const stems = {};
  for (const [id, item] of Object.entries(execution?.audio_stems ?? {})) if (item && fs.existsSync(item)) stems[id] = readLoudness(item);
  const voiceBedDelta = stems.voice?.integrated_lufs != null && stems.music?.integrated_lufs != null
    ? Number((stems.voice.integrated_lufs - stems.music.integrated_lufs).toFixed(2)) : null;
  const sheets = contactSheets(film, plan, {...video, nb_frames: frames}, output);
  const qc = {schema_version: '2.0', timeline_id: timeline.id, plan_revision: plan.revision, plan_digest: digest, scope: roundType,
    round, render: film, video_sha256: videoDigest, compared_to_approved_execution: roundType === 'render' && execution?.plan_digest === digest,
    video: {width: video.width, height: video.height, frames, fps: video.r_frame_rate, duration: Number(video.duration), irregular_frames: badPts},
    audio: {codec: audio?.codec_name ?? null, loudness, silence_candidates_seconds: silence, stems, voice_minus_bed_lu: voiceBedDelta,
      measured_sfx_sync: execution?.sfx_events ?? []},
    visual: {black_spans_seconds: black, low_motion_seconds: freezes, sheets},
    manual_checks: ['逐段看人物、字幕、来源标记和安全区', '检查字体溢出、变形、数据及品牌一致性', '连续预览判断动画运动自然度', '试听人声清晰度、音乐与音效质感'],
    findings: issues,
  };
  const report = path.join(output, 'qc-report.json');
  writeJson(report, qc);
  writeJson(path.join(directory, 'qc-report.json'), {...qc, evidence_directory: path.relative(directory, output)});
  const scores = Object.keys(FINAL_AXES).map((id) => ({id, score: null, evidence: '', fix: ''}));
  const conclusion = {round, scope: roundType, plan_revision: plan.revision, plan_digest: digest, film,
    video_sha256: videoDigest, evidence: path.relative(directory, report), scores, issues,
    status: issues.some(({severity}) => severity === 'blocking') ? 'technical_blocked' : 'waiting_for_review'};
  critique.rounds.push(conclusion);
  writeJson(reportPath(directory), critique);
  return {output, qc, conclusion};
}

export function recordCritique(project, {scope = 'render', round, scores, issues, by}) {
  const {directory, plan} = project;
  const finding = previousRounds(directory, plan);
  const digest = planDigest(plan);
  const active = finding.rounds.find((item) => item.scope === scope && item.round === round && item.plan_digest === digest);
  if (!active) throw new Error('未找到该版本和轮次的实片质检');
  const errors = ratingErrors(scores, FINAL_AXES);
  if (!by?.trim()) errors.push('请填写成片审核人');
  if (!Array.isArray(issues)) errors.push('请提供具体返修记录');
  if (errors.length) throw new Error(errors.join('\n'));
  for (const issue of issues ?? []) {
    if (!issue.id || !issue.category || !issue.evidence || !issue.instruction || !issue.responsible_skill ||
        !['review', 'blocking', 'minor'].includes(issue.severity) || !['open', 'fixed', 'accepted'].includes(issue.status) ||
        !Number.isInteger(issue.start_frame) || !Number.isInteger(issue.end_frame) || issue.start_frame < 0 ||
        issue.end_frame <= issue.start_frame || issue.end_frame > plan.timeline.duration_frames) errors.push('返修记录缺少有效时间、证据、处理人或指令');
  }
  const low = scores.filter((item) => item.score !== null && item.score < 8);
  for (const item of low) if (!issues?.some((issue) => issue.axis === item.id && issue.status === 'open')) errors.push(`${FINAL_AXES[item.id]}低于 8 分，请对应到有时间码的未解决问题`);
  if (errors.length) throw new Error(errors.join('\n'));
  const measured = active.issues.filter((item) => item.severity === 'blocking');
  const open = [...measured, ...issues.filter((issue) => issue.status === 'open')];
  const unresolved = open.some((issue) => issue.severity === 'blocking') || low.length > 0;
  const incomplete = scores.some(({score}) => score === null);
  active.scores = scores;
  active.manual_issues = issues;
  active.reviewer = by.trim();
  active.reviewed_at = new Date().toISOString();
  active.status = unresolved ? round >= 3 ? 'human_review_required' : 'repair_required' : incomplete ? 'waiting_for_review' : 'passed';
  if (open.length) writeJson(path.join(directory, 'qc', `repair-${digest.slice(0, 10)}-${round}.json`), {plan_digest: digest, next: active.status, tasks: open});
  writeJson(reportPath(directory), finding);
  return active;
}

export function repairHeadroom(project, filename, target) {
  const pending = previousRounds(project.directory, project.plan).rounds.filter((round) => round.scope === 'render' && round.plan_digest === planDigest(project.plan));
  if (pending.length >= 3) throw new Error('自动返修已达三轮，交由人工审核');
  const peak = readLoudness(filename)?.true_peak_dbtp;
  if (peak == null || peak <= -1) throw new Error('没有检测到可以自动返修的真峰值超限');
  if (fs.existsSync(target)) throw new Error('返修输出需另用文件名');
  const gain = -1.3 - peak;
  runMedia(FFMPEG, ['-v', 'error', '-i', filename, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', '-af',
    `volume=${gain.toFixed(3)}dB`, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', target]);
  return runQuality(project, target);
}
