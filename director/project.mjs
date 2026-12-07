import fs from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {assertPlan, findTrack, frameToMs, planDigest, readJson, writeJson} from './contract.mjs';
import {availableAsset, projectRegistry} from './registry.mjs';
import {approvedVisuals} from './visual-approval.mjs';

export const PLAN_FILE = 'director-plan.json';

export function loadProject(directory) {
  const registry = projectRegistry(directory);
  const plan = assertPlan(readJson(path.join(directory, PLAN_FILE)), {registry, directory});
  return {directory, plan, registry};
}

const approvalFile = (directory, {revision, approval}) =>
  path.join(directory, 'revisions', `approved-${String(revision).padStart(4, '0')}-${approval.digest.slice(0, 12)}.json`);

function assertRevision(plan, revision) {
  if (revision !== plan.revision) throw new ConflictError('方案已被其他操作更新。请刷新后重试。');
}

export class ConflictError extends Error {}

export function saveRevision(directory, incoming, {by, note, revision}) {
  const {plan, registry} = loadProject(directory);
  assertRevision(plan, revision);
  if (!by?.trim()) throw new Error('请输入修改人');
  if (incoming.project?.id !== plan.project.id ||
      !isDeepStrictEqual(incoming.timeline, plan.timeline) ||
      !isDeepStrictEqual(incoming.time_mapping, plan.time_mapping) ||
      ['aroll', 'subtitles', 'bgm', 'music_ops', 'voice_gaps'].some((id) => !isDeepStrictEqual(incoming.tracks?.find((track) => track.id === id)?.events, findTrack(plan, id)))) {
    throw new Error('导演台修改使用已锁定时间轴。重新定轴后需生成新的方案。');
  }
  const next = {...incoming, revision: plan.revision + 1, approval: {status: 'draft'},
    revision_history: [...plan.revision_history, {revision: plan.revision + 1, action: 'revise',
      by: by.trim(), at: new Date().toISOString(), note: note?.trim() || '导演台修改'}]};
  assertPlan(next, {directory, registry});
  writeJson(path.join(directory, 'revisions', `plan-${String(plan.revision).padStart(4, '0')}.json`), plan);
  writeJson(path.join(directory, PLAN_FILE), next);
  return next;
}

export function reviewPlan(directory, {decision, by, note, revision}) {
  const {plan, registry} = loadProject(directory);
  assertRevision(plan, revision);
  if (plan.approval.status === 'approved') throw new ConflictError('该版本已有审批。修改方案将创建新版本。');
  if (!by?.trim() || !note?.trim()) throw new Error('请填写审核人和此次审批依据或退回意见');
  if (!['approve', 'return'].includes(decision)) throw new Error('未知的审批操作');
  const record = {by: by.trim(), note: note.trim(), at: new Date().toISOString()};
  if (decision === 'approve') {
    plan.approval = {status: 'approved', ...record, revision, digest: planDigest(plan)};
  } else {
    plan.approval = {status: 'changes_requested', ...record};
  }
  plan.revision_history.push({revision, action: decision, ...record});
  assertPlan(plan, {directory, registry});
  if (decision === 'approve') {
    const snapshot = approvalFile(directory, plan);
    if (fs.existsSync(snapshot)) {
      const previous = readJson(snapshot);
      if (previous.approval.digest !== plan.approval.digest) throw new ConflictError('冻结方案已存在且内容不同');
      plan.approval = previous.approval;
      plan.revision_history = previous.revision_history;
    } else writeJson(snapshot, plan, true);
  }
  writeJson(path.join(directory, PLAN_FILE), plan);
  return plan;
}

export function releaseBlockers(project, {publicUse = false, forRender = false} = {}) {
  const {directory, plan, registry} = project;
  const blockers = [];
  if (plan.approval.status !== 'approved') blockers.push('此版本的导演方案等待人工审批');
  else {
    const snapshot = approvalFile(directory, plan);
    if (!fs.existsSync(snapshot) || planDigest(readJson(snapshot)) !== plan.approval.digest) blockers.push('审批快照缺失或内容校验失败');
  }
  const entries = new Map(registry.entries.map((entry) => [entry.id, entry]));
  const reviewed = approvedVisuals(project, forRender);
  for (const shot of plan.shots) {
    if (Object.values(shot.decisions).some(({status}) => status === 'pending') || shot.review.status === 'changes_requested') {
      blockers.push(`镜头 ${shot.id} 还有待决或退回项`);
    }
  }
  for (const rating of plan.reviews.planning) {
    if (rating.score !== null && rating.score < 8) blockers.push(`制作前评分 ${rating.id} 低于 8，修正后重审`);
  }
  const uses = new Set(plan.tracks.flatMap(({events}) => events.map((event) => event.asset_id)).filter(Boolean));
  for (const source of findTrack(plan, 'aroll')) {
    if (source.params.voice_asset_id) uses.add(source.params.voice_asset_id);
    const bed = source.params.music_bed_asset_id ?? (findTrack(plan, 'bgm').length ? 'media.bed' : null);
    if (bed) uses.add(bed);
  }
  if (plan.project.brand_asset_id) uses.add(plan.project.brand_asset_id);
  for (const item of plan.project.native_packaging ?? []) uses.add(item.asset_id);
  for (const id of uses) {
    const entry = entries.get(id);
    if (!availableAsset(entry)) {blockers.push(`资产 ${id} 缺失或本地文件已变更`); continue;}
    const matchingClips = plan.tracks.flatMap((track) => track.events).filter((event) => event.asset_id === id);
    if (['remotion', 'hyperframes'].includes(entry.engine) && entry.review.status !== 'approved' && matchingClips.some((event) => !reviewed[event.id])) blockers.push(`${entry.title} 等待该版本的动效组件审核`);
    if (publicUse && !['cleared', 'owned'].includes(entry.license.status)) blockers.push(`${entry.title} 的公开使用授权还有待核对`);
  }
  if (forRender) {
    for (const {id: track, events} of plan.tracks) for (const event of events) {
      if (track !== 'sfx' && (event.status === 'pending' || event.status === 'prototype' && !reviewed[event.id])) blockers.push(`制作事件 ${event.id} 尚未确认可入轨`);
    }
  }
  return [...new Set(blockers)];
}

function asSrtStamp(milliseconds) {
  const clock = new Date(milliseconds).toISOString().slice(11, 23);
  return clock.replace('.', ',');
}

export function exportDerived(project, destination = project.directory) {
  const {plan, registry} = project;
  fs.mkdirSync(destination, {recursive: true});
  const map = {...plan.time_mapping, plan_revision: plan.revision, fps: plan.timeline.fps,
    duration_frames: plan.timeline.duration_frames};
  const timeline = plan.timeline;
  writeJson(path.join(destination, 'time-mapping.json'), map);
  const srt = map.subtitles.map((cue) => `${cue.target_id}\n${asSrtStamp(cue.target_start_ms)} --> ${asSrtStamp(cue.target_end_ms)}\n${cue.text}`).join('\n\n');
  fs.writeFileSync(path.join(destination, 'retimed.srt'), srt + '\n', 'utf8');
  const stages = [
    {id: 'music_skeleton', tracks: ['aroll', 'subtitles', 'bgm', 'music_ops', 'voice_gaps']},
    {id: 'text_emphasis', tracks: ['emphasis']},
    {id: 'motion_design', tracks: ['remotion', 'hyperframes', 'documents_data', 'map', 'transitions']},
    {id: 'broll_selection', tracks: ['broll']},
    {id: 'fine_sound_mix', tracks: ['sfx', 'ambience']},
  ].map(({id, tracks}) => ({id, events: tracks.flatMap((track) => findTrack(plan, track).map((event) => ({
    ...event, track, source: event.asset_id ? registry.entries.find((entry) => entry.id === event.asset_id)?.path : null,
    start_ms: frameToMs(event.start_frame, timeline.fps), end_ms: frameToMs(event.end_frame, timeline.fps),
  })))}));
  const derived = {timeline, plan_revision: plan.revision, plan_digest: planDigest(plan), brand_asset: plan.project.brand_asset_id,
    native_packaging: plan.project.native_packaging ?? [],
    mode: plan.approval.status === 'approved' ? 'reviewed_plan' : 'planning_preview', stages, cues: plan.cues};
  writeJson(path.join(destination, 'execution-plan.json'), derived);
  const byId = new Map(registry.entries.map((item) => [item.id, item]));
  const motionEvents = stages.find(({id}) => id === 'motion_design').events.filter(({asset_id}) => asset_id);
  writeJson(path.join(destination, 'motion-decisions.json'), {plan_digest: derived.plan_digest, timeline_id: timeline.id,
    shots: plan.shots.map((item) => ({id: item.id, start_frame: item.start_frame, end_frame: item.end_frame, srt_ids: item.srt_ids,
      decision: item.decisions.motion, primary_visual: item.primary_visual,
      events: motionEvents.filter((event) => event.shot_ids.includes(item.id)).map(({id}) => id)}))});
  writeJson(path.join(destination, 'motion-plan.json'), {plan_digest: derived.plan_digest, timeline,
    scenes: motionEvents.map((event) => ({...event, engine: byId.get(event.asset_id)?.engine,
      component_id: byId.get(event.asset_id)?.component_id ?? event.params.scene ?? null, revision: byId.get(event.asset_id)?.revision ?? null,
      cues: plan.cues.filter((cue) => cue.event_id === event.id)}))});
  const storyboard = ['# 动效分镜', '', `方案版本 ${plan.revision} · ${timeline.fps} fps · ${timeline.width} × ${timeline.height}`, ''];
  for (const event of motionEvents) {
    storyboard.push(`## ${event.id} ${event.title}`, '', `${event.start_frame}–${event.end_frame} 帧`, '', event.reason, '');
    for (const id of event.shot_ids) {
      const shot = plan.shots.find((item) => item.id === id);
      storyboard.push(`- 画面。${shot.screen}`, `- 声音。${shot.sound}`);
    }
    for (const cue of plan.cues.filter((item) => item.event_id === event.id)) storyboard.push(`- 第 ${cue.frame} 帧。${cue.description}`);
    storyboard.push('');
  }
  fs.writeFileSync(path.join(destination, 'motion-storyboard.md'), storyboard.join('\n'), 'utf8');
  return derived;
}
