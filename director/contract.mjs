import {createHash, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const WORKSPACE = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(new URL('../remotion/package.json', import.meta.url));
const Ajv = require('ajv/dist/2020').default;
export const schema = readJson(new URL('./director-plan.schema.json', import.meta.url));
const ajv = new Ajv({allErrors: true, allowUnionTypes: true});
const shape = ajv.compile(schema);

export const TRACKS = {
  aroll: 'A-roll 口播', subtitles: '字幕', bgm: 'BGM', music_ops: '音乐操作',
  broll: 'B-roll 实拍', emphasis: '字体强调', remotion: 'Remotion', hyperframes: 'HyperFrames',
  documents_data: '文件与数据', map: '地图动效', sfx: 'SFX 音效', ambience: '环境音',
  transitions: '章节转场', voice_gaps: '无人声留白',
};
export const PLANNING_AXES = {
  narrative: '叙事逻辑', hook: '开头吸引力', emotion: '情绪曲线', music: '音乐编排',
  broll: '素材介入合理性', visuals: '视觉表达', components: '动效组件匹配', brand: '品牌一致性',
  sync: '音画协同', feasibility: '技术可执行性',
};
export const FINAL_AXES = {
  hook: '开头吸引力', narrative: '叙事连贯性', composition: '画面构图', motion: '动效审美',
  readability: '字幕及文字可读性', music: '音乐节奏', sfx: '音效质感', sync: '音画同步',
  brand: '品牌一致性', completion: '整体完成度',
};

export function readJson(source) {
  return JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));
}

export function writeJson(destination, data, exclusive = false) {
  fs.mkdirSync(path.dirname(destination), {recursive: true});
  const body = JSON.stringify(data, null, 2) + '\n';
  if (exclusive) {
    fs.writeFileSync(destination, body, {encoding: 'utf8', flag: 'wx'});
    return;
  }
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, body, 'utf8');
    fs.renameSync(temporary, destination);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

function canonical(data) {
  if (Array.isArray(data)) return data.map(canonical);
  return data !== null && typeof data === 'object'
    ? Object.fromEntries(Object.keys(data).sort().map((key) => [key, canonical(data[key])]))
    : data;
}

export function planDigest({approval, revision_history, ...subject}) {
  return sha256(JSON.stringify(canonical(subject)));
}

export const msToFrame = (ms, fps) => Math.round(ms * fps / 1000);
export const frameToMs = (frame, fps) => Math.round(frame * 1000 / fps);
export const intersects = (a, b) => a.start_frame < b.end_frame && b.start_frame < a.end_frame;
export const findTrack = (plan, id) => plan.tracks.find((track) => track.id === id).events;
const contains = (outer, inner) => outer.start_frame <= inner.start_frame && inner.end_frame <= outer.end_frame;

function indexUnique(items, idOf, label, errors) {
  const index = new Map();
  for (const item of items) {
    const id = idOf(item);
    if (index.has(id)) errors.push(`${label} ID 重复 ${id}`);
    index.set(id, item);
  }
  return index;
}

function rangeError(start, end, limit) {
  return start < 0 || start >= end || end > limit;
}

function cover(items, duration, label, errors) {
  let cursor = 0;
  for (const item of items) {
    if (item.start_frame !== cursor || rangeError(item.start_frame, item.end_frame, duration)) {
      errors.push(`${label}在 ${cursor} 帧与 ${item.id} 不连续、重叠或越界`);
    }
    cursor = item.end_frame;
  }
  if (cursor !== duration) errors.push(`${label}未覆盖到第 ${duration} 帧`);
}

export function ratingErrors(ratings, axes) {
  if (!Array.isArray(ratings) || ratings.some((item) => !item || typeof item.id !== 'string')) return ['评分需为含有效 ID 的条目数组'];
  const errors = [];
  const index = indexUnique(ratings, (rating) => rating.id, '评分项', errors);
  for (const id of Object.keys(axes)) {
    const rating = index.get(id);
    if (!rating) {errors.push(`缺少评分项 ${axes[id]}`); continue;}
    if (typeof rating.evidence !== 'string' || typeof rating.fix !== 'string') {
      errors.push(`${axes[id]}的依据和修改说明必须是文字`);
      continue;
    }
    if (rating.score !== null && (!Number.isInteger(rating.score) || rating.score < 1 || rating.score > 10)) {
      errors.push(`${axes[id]}须为 1–10 的整数或待验证`);
    } else if (rating.score !== null && !rating.evidence.trim()) {
      errors.push(`${axes[id]}需要实际评分依据`);
    }
    if (rating.score !== null && rating.score < 8 && !rating.fix.trim()) {
      errors.push(`${axes[id]}低于 8 分，请填写具体修改`);
    }
  }
  for (const id of index.keys()) if (!Object.hasOwn(axes, id)) errors.push(`未知评分项 ${id}`);
  return errors;
}

export function validatePlan(plan, {registry, directory} = {}) {
  if (!shape(plan)) return shape.errors.map((error) => `${error.instancePath || '/'} ${error.message}`);
  const errors = [];
  const {timeline, chapters, shots, time_mapping: map} = plan;
  const duration = timeline.duration_frames;
  const chapterIndex = indexUnique(chapters, (item) => item.id, '章节', errors);
  const shotIndex = indexUnique(shots, (item) => item.id, '镜头', errors);
  const optionIndex = indexUnique(plan.creative_direction.options, (item) => item.id, '创意方向', errors);
  const trackIndex = indexUnique(plan.tracks, (item) => item.id, '轨道', errors);
  const subtitleIndex = indexUnique(map.subtitles, (item) => item.target_id, '字幕', errors);
  indexUnique(map.subtitles, (item) => item.source_id, '源字幕', errors);
  const assets = indexUnique(plan.assets, (item) => item.id, '资产', errors);
  if (!optionIndex.has(plan.creative_direction.selected_id)) errors.push('选中的创意方向不存在');
  if (plan.project.brand_asset_id && !assets.has(plan.project.brand_asset_id)) errors.push('缺少品牌复合片段引用');
  if (map.target_timeline_id !== timeline.id) errors.push('时间码映射的目标轴与项目不同');
  const alignment = [];
  const gaps = new Map();
  let sourceEnd = 0;
  for (const [i, segment] of map.segments.entries()) {
    const [start, end] = segment.target_frames;
    alignment.push({id: `mapping-${i + 1}`, start_frame: start, end_frame: end});
    if (segment.kind === 'source') {
      const [a, b] = segment.source_frames;
      if (a !== sourceEnd || a >= b || b - a !== end - start) errors.push(`原始口播有缺口、重复或变速，映射段 ${i + 1}`);
      sourceEnd = b;
    } else {
      if (segment.source_anchor_frame !== sourceEnd) errors.push(`留白 ${segment.gap_id} 的源锚点错误`);
      if (gaps.has(segment.gap_id)) errors.push(`留白 ID 重复 ${segment.gap_id}`);
      gaps.set(segment.gap_id, segment.target_frames);
    }
  }
  if (sourceEnd !== map.source_duration_frames) errors.push('映射没有完整保留已确认粗剪');
  cover(alignment, duration, '映射', errors);
  cover(chapters, duration, '章节', errors);
  cover(shots, duration, '镜头', errors);
  let lastEmotion = -1;
  for (const point of plan.emotion_curve) {
    if (point.frame <= lastEmotion || point.frame > duration) errors.push(`情绪点顺序或范围错误 ${point.frame}`);
    lastEmotion = point.frame;
  }
  const durationMs = frameToMs(duration, timeline.fps);
  const roughMs = frameToMs(map.source_duration_frames, timeline.fps);
  const gapMs = [...gaps.values()].map(([start, end]) => [frameToMs(start, timeline.fps), frameToMs(end, timeline.fps)]);
  for (const item of map.subtitles) {
    if (rangeError(item.source_start_ms, item.source_end_ms, roughMs) || rangeError(item.target_start_ms, item.target_end_ms, durationMs)) {
      errors.push(`字幕 ${item.target_id} 越界`);
    }
    if (gapMs.some(([a, b]) => item.target_start_ms < b && a < item.target_end_ms)) errors.push(`字幕 ${item.target_id} 穿过无人声留白`);
    const source = map.segments.find((segment) => segment.kind === 'source' &&
      frameToMs(segment.source_frames[0], timeline.fps) <= item.source_start_ms && item.source_end_ms <= frameToMs(segment.source_frames[1], timeline.fps));
    if (source) {
      const delta = (source.target_frames[0] - source.source_frames[0]) * 1000 / timeline.fps;
      if (Math.abs(item.target_start_ms - item.source_start_ms - delta) > 1.01 || Math.abs(item.target_end_ms - item.source_end_ms - delta) > 1.01) {
        errors.push(`字幕 ${item.target_id} 与锁轴映射偏移不符`);
      }
    } else errors.push(`字幕 ${item.target_id} 的原始范围横跨留白锚点或超出粗剪`);
  }
  const events = new Map();
  const actualGaps = new Set();
  const actualCaptions = new Set();
  const exclusive = new Set(['aroll', 'broll', 'emphasis', 'remotion', 'hyperframes', 'documents_data', 'map', 'transitions', 'voice_gaps']);
  for (const id of Object.keys(TRACKS)) if (!trackIndex.has(id)) errors.push(`缺少轨道 ${id}`);
  for (const track of plan.tracks) {
    let previousEnd = -1;
    for (const event of [...track.events].sort((a, b) => a.start_frame - b.start_frame)) {
      if (events.has(event.id)) errors.push(`轨道事件 ID 重复 ${event.id}`);
      events.set(event.id, {event, track: track.id});
      if (rangeError(event.start_frame, event.end_frame, duration)) errors.push(`轨道事件 ${event.id} 帧区间错误`);
      if (exclusive.has(track.id) && event.start_frame < previousEnd) errors.push(`${TRACKS[track.id]}有重叠片段 ${event.id}`);
      previousEnd = Math.max(previousEnd, event.end_frame);
      if (event.asset_id && !assets.has(event.asset_id)) errors.push(`事件 ${event.id} 引用了未登记资产`);
      for (const id of event.shot_ids) {
        const shot = shotIndex.get(id);
        if (!shot || !intersects(event, shot)) errors.push(`事件 ${event.id} 的镜头引用无效 ${id}`);
      }
      for (const id of event.srt_ids ?? []) if (!subtitleIndex.has(id)) errors.push(`事件 ${event.id} 的字幕引用无效 ${id}`);
      if (track.id === 'voice_gaps') {
        const expected = gaps.get(event.id);
        if (expected?.[0] !== event.start_frame || expected?.[1] !== event.end_frame) errors.push(`留白事件 ${event.id} 与映射不符`);
        actualGaps.add(event.id);
      }
      if (track.id === 'subtitles') {
        const id = event.srt_ids?.[0];
        const row = subtitleIndex.get(id);
        if (actualCaptions.has(id) || event.srt_ids?.length !== 1 || !row || event.title !== row.text ||
          event.start_frame !== msToFrame(row.target_start_ms, timeline.fps) ||
          event.end_frame !== Math.max(event.start_frame + 1, msToFrame(row.target_end_ms, timeline.fps))) errors.push(`字幕事件 ${event.id} 与映射不符`);
        actualCaptions.add(id);
      }
      if (['remotion', 'hyperframes', 'broll', 'emphasis', 'bgm', 'sfx', 'map', 'documents_data', 'ambience'].includes(track.id) && !event.asset_id) {
        errors.push(`事件 ${event.id} 需标注使用或拟调用的资产`);
      }
    }
  }
  if (gaps.size !== actualGaps.size || map.subtitles.length !== actualCaptions.size) errors.push('留白或字幕轨事件数与映射不一致');
  const usedVisuals = {emphasis: ['emphasis'], motion: ['remotion', 'hyperframes', 'documents_data', 'map'], broll: ['broll']};
  for (const shot of shots) {
    const chapter = chapterIndex.get(shot.chapter_id);
    if (!chapter || !contains(chapter, shot)) errors.push(`镜头 ${shot.id} 没有归入覆盖它的章节`);
    for (const id of shot.srt_ids) if (!subtitleIndex.has(id)) errors.push(`镜头 ${shot.id} 的字幕引用无效 ${id}`);
    if (shot.review.score !== null && !shot.review.comment.trim()) errors.push(`镜头 ${shot.id} 的评分需要依据${shot.review.score < 8 ? '和调整意见' : ''}`);
    if (shot.primary_visual !== 'hold' && !trackIndex.get(shot.primary_visual)?.events.some((event) => event.shot_ids.includes(shot.id))) {
      errors.push(`${shot.id} 的主视觉焦点缺入轨计划`);
    }
    for (const [decision, tracks] of Object.entries(usedVisuals)) {
      const status = shot.decisions[decision].status;
      const hasClip = tracks.some((id) => trackIndex.get(id)?.events.some((event) => event.shot_ids.includes(shot.id)));
      if ((status === 'use' && !hasClip) || (status === 'hold' && hasClip)) errors.push(`${shot.id} 的 ${decision} 决策与入轨计划不符`);
    }
  }
  indexUnique(plan.cues, (item) => item.id, '卡点', errors);
  for (const cue of plan.cues) {
    const link = events.get(cue.event_id)?.event;
    if (cue.frame >= duration || !link || cue.frame < link.start_frame || cue.frame >= link.end_frame) errors.push(`卡点 ${cue.id} 超出所引用事件的范围`);
  }
  errors.push(...ratingErrors(plan.reviews.planning, PLANNING_AXES));
  if (plan.approval.status === 'approved') {
    const approval = plan.approval;
    if (!approval.by || !approval.at || !approval.note || approval.revision !== plan.revision || approval.digest !== planDigest(plan)) {
      errors.push('人工审批记录与本方案版本或内容摘要不匹配');
    }
    if (map.music_gate.status !== 'confirmed' || !map.music_gate.evidence || !map.music_gate.by) errors.push('声音骨架尚未完成确认');
  }
  if (directory) {
    const specPath = path.resolve(directory, plan.design_spec.path);
    const relative = path.relative(directory, specPath);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || !fs.existsSync(specPath)) errors.push('项目规格文件缺失或不在项目目录');
    else if (sha256(fs.readFileSync(specPath)) !== plan.design_spec.sha256) errors.push('设计规格已改变，请刷新方案并重新审批');
  }
  const nativeLayers = plan.project.native_packaging ?? [];
  const layerEnds = new Map();
  const layerIds = new Set();
  for (const layer of [...nativeLayers].sort((a, b) => a.start_frame - b.start_frame)) {
    if (layerIds.has(layer.id) || layer.start_frame >= layer.end_frame || layer.end_frame > plan.timeline.duration_frames
        || layer.start_frame < (layerEnds.get(layer.track) ?? 0)) errors.push(`原生包装 ${layer.id} 重复、跨轨重叠或超出范围`);
    if (!plan.assets.some((asset) => asset.id === layer.asset_id)) errors.push(`原生包装 ${layer.id} 缺少登记资产`);
    layerIds.add(layer.id);
    layerEnds.set(layer.track, layer.end_frame);
  }
  if (registry) {
    const entries = new Map(registry.entries.map((entry) => [entry.id, entry]));
    for (const asset of plan.assets) {
      const entry = entries.get(asset.id);
      if (!entry || asset.revision !== entry.revision) errors.push(`资产 ${asset.id} 在注册中心缺失或版本发生变化`);
    }
    for (const track of plan.tracks) for (const event of track.events) {
      const asset = entries.get(event.asset_id);
      if (!asset) continue;
      if (track.id === 'remotion' && asset.engine !== 'remotion' || track.id === 'hyperframes' && asset.engine !== 'hyperframes' ||
          track.id === 'emphasis' && asset.engine !== 'jianying' || track.id === 'bgm' && asset.category !== 'bgm' ||
          track.id === 'sfx' && asset.category !== 'sfx') errors.push(`事件 ${event.id} 的资产类别或引擎不符`);
    }
    for (const layer of nativeLayers) {
      const asset = entries.get(layer.asset_id);
      const role = layer.track === 'transitions' ? 'transition' : layer.track;
      if (asset?.engine !== 'jianying' || !asset.native_preset?.available || asset.native_preset.role !== role) {
        errors.push(`原生包装 ${layer.id} 与预设分组不符或未下载`);
      }
    }
  }
  return errors;
}

export function assertPlan(plan, options) {
  const errors = validatePlan(plan, options);
  if (errors.length) throw new Error(errors.join('\n'));
  return plan;
}
