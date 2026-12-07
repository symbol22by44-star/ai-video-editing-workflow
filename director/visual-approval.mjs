import fs from 'node:fs';
import path from 'node:path';
import {findTrack, planDigest, readJson, sha256, writeJson} from './contract.mjs';
import {previewIdentity} from './preview.mjs';

const reviewFile = (directory) => path.join(directory, 'revisions', 'visual-approvals.json');

export function approvedVisuals(project, verifyBytes = false) {
  const {directory, plan, registry} = project;
  const file = reviewFile(directory);
  if (!fs.existsSync(file)) return {};
  const ledger = readJson(file);
  if (ledger.plan_digest !== planDigest(plan) || plan.approval.status !== 'approved') return {};
  const assets = new Map(registry.entries.map((entry) => [entry.id, entry]));
  const events = [...findTrack(plan, 'remotion'), ...findTrack(plan, 'hyperframes')];
  const entries = {};
  for (const event of events) {
    const row = ledger.clips[event.id];
    if (row && row.asset_revision === assets.get(event.asset_id)?.revision && row.event_digest === previewIdentity(event, plan.timeline) &&
      fs.existsSync(row.graphic) && (!verifyBytes || sha256(fs.readFileSync(row.graphic)) === row.graphic_sha256)) entries[event.id] = row;
  }
  return entries;
}

export function approveVisuals(project, {ids, by, note}) {
  const {directory, plan, registry} = project;
  if (plan.approval.status !== 'approved') throw new Error('先由人工审批该版本方案，再登记已审看的具体动效');
  if (!ids?.length || !by?.trim() || !note?.trim()) throw new Error('需要指出已审看的动效事件、审核人和依据');
  const manifestPath = path.join(directory, 'previews/manifest.json');
  const manifest = fs.existsSync(manifestPath) ? readJson(manifestPath) : {scenes: {}};
  const events = [...findTrack(plan, 'remotion'), ...findTrack(plan, 'hyperframes')];
  const clips = {...approvedVisuals(project, true)};
  for (const id of ids) {
    const event = events.find((item) => item.id === id);
    if (!event) throw new Error(`没有可审核的动效事件 ${id}`);
    const asset = registry.entries.find((item) => item.id === event.asset_id);
    const eventDigest = previewIdentity(event, plan.timeline);
    const rendered = manifest.scenes[id];
    const raw = rendered?.event_digest === eventDigest ? rendered.graphic : asset.engine === 'hyperframes' && asset.preview ? asset.preview : null;
    if (!raw || !fs.existsSync(raw)) throw new Error(`事件 ${id} 缺少与当前时间段相符的实际预览`);
    const digest = sha256(fs.readFileSync(raw));
    if (rendered && digest !== rendered.graphic_sha256) throw new Error(`事件 ${id} 的实际图形文件与预览记录不同`);
    clips[id] = {by: by.trim(), note: note.trim(), at: new Date().toISOString(), event_id: id, asset_id: asset.id, asset_revision: asset.revision,
      event_digest: eventDigest, graphic: raw, graphic_sha256: digest, scope: '仅限本片已审阅版本'};
  }
  const ledger = {plan_digest: planDigest(plan), revision: plan.revision, clips};
  writeJson(reviewFile(directory), ledger);
  return ledger;
}
