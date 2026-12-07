import fs from 'node:fs';
import path from 'node:path';
import {readJson} from './contract.mjs';

export const MAIGE_FIXED_PRESET = '麦哥套装';
const emphasisTypes = new Set(['核心观点', '关键数据', '逻辑转折', '风险警示', '专业概念', '并列结构', '情绪价值']);
const reviewed = {
  '字体预设1': {layout: 'statement', minWidth: 3, maxWidth: 10, placeholder: '默认文本'},
  '我的预设4': {layout: 'keyword', minWidth: 3, maxWidth: 5, placeholder: '避税天堂'},
  '文本框_四字强调': {layout: 'keyword', minWidth: 3, maxWidth: 5, placeholder: '默认文本'},
};
const namedLayouts = [
  [/百分比|百分数/, {layout: 'percent', minWidth: 2, maxWidth: 7}],
  [/日期|年份/, {layout: 'date', minWidth: 3, maxWidth: 14}],
  [/并列|双栏|对照/, {layout: 'comparison', minWidth: 3, maxWidth: 12}],
  [/四字|短词|关键词/, {layout: 'keyword', minWidth: 2, maxWidth: 6}],
  [/结论句|长句|核心观点/, {layout: 'statement', minWidth: 5, maxWidth: 13}],
];
const roleNames = [
  ['outro', /视频结尾|视屏结尾|片尾|结尾/], ['background', /背景/],
  ['disclaimer', /避险标识|免责声明|顶端说明/], ['brand', /麦哥套装|视觉锤/],
  ['frame', /视频边框/], ['broll', /b.?roll包装|图像解释/i],
  ['transition', /片段转换|转场/], ['emphasis', /文本框|字体|四字|短词|逻辑强调|数字/],
];

export function virtualFolders(root) {
  const file = path.join(root, 'CombinationPresetVirtualStore.json');
  if (!fs.existsSync(file)) return new Map();
  const store = readJson(file).preset_virtual_store ?? [];
  const entries = new Map((store.find(({type}) => type === 0)?.value ?? []).map((item) => [item.id.toLowerCase(), item]));
  const parent = new Map((store.find(({type}) => type === 1)?.value ?? []).map((edge) =>
    [edge.child_id.toLowerCase(), edge.parent_id.toLowerCase()]));
  const byPreset = new Map();
  for (const [id, item] of entries) {
    if (item.type !== 1) continue;
    const group = [];
    const seen = new Set([id]);
    let current = parent.get(id);
    while (current && entries.has(current) && !seen.has(current)) {
      seen.add(current);
      group.unshift(entries.get(current).name);
      current = parent.get(current);
    }
    byPreset.set(id, group);
  }
  return byPreset;
}

function textSlots(document, inherited = new Map(), visited = new Set()) {
  const slots = new Set();
  const materials = new Map(inherited);
  for (const kind of ['texts', 'drafts']) for (const item of document.materials?.[kind] ?? []) materials.set(item.id, item);
  for (const track of document.tracks ?? []) for (const segment of track.segments ?? []) {
    if (track.type === 'text') {
      const value = materials.get(segment.material_id)?.content;
      if (typeof value !== 'string') continue;
      try {
        const text = JSON.parse(value).text;
        if (text?.trim() && !/^[.\s]+$/.test(text)) slots.add(text);
      } catch { /* Unsupported effect text stays ineligible for automatic replacement. */ }
    }
    for (const id of segment.extra_material_refs ?? []) {
      const child = materials.get(id)?.draft;
      if (!child || visited.has(id)) continue;
      visited.add(id);
      for (const text of textSlots(child, materials, visited)) slots.add(text);
    }
  }
  return [...slots];
}

export function inspectNativePreset(metadataPath, groupById, rootGroup = null) {
  const metadata = readJson(metadataPath);
  const name = metadata.name || path.parse(metadataPath).name;
  const group = groupById.get(metadata.id?.toLowerCase()) ?? [];
  if (rootGroup && group[0] !== rootGroup) return null;
  const role = roleNames.find(([, pattern]) => pattern.test(name))?.[0]
    ?? roleNames.find(([, pattern]) => pattern.test(group.at(-1) ?? ''))?.[0] ?? 'unclassified';
  const draft = path.join(path.dirname(metadataPath), 'preset_draft', 'draft_content.json');
  const available = fs.existsSync(draft);
  const slots = available ? textSlots(readJson(draft)) : [];
  // Group paths classify a preset. The reachable draft text controls whether it can be edited.
  let fit = reviewed[name];
  if (!fit && role === 'emphasis' && slots.length === 1) {
    const format = namedLayouts.find(([pattern]) => pattern.test([group.at(-1), name].join(' ')))?.[1];
    if (format && slots[0] === '默认文本') fit = {...format, placeholder: slots[0]};
  }
  if (role !== 'emphasis' || slots.length !== 1 || slots[0] !== fit?.placeholder) fit = null;
  return {group, role, slots, fit, available};
}

function displayWidth(text) {
  return [...text.normalize('NFC')].reduce((total, char) => total + (/^[\x00-\x7F]$/.test(char) ? .58 : 1), 0);
}

const matchesGroup = (asset, group) => !group || asset.native_preset.group.join('/') === group
  || asset.native_preset.group.join('/').startsWith(`${group}/`);

function desiredLayouts(type, text) {
  if (type === '关键数据') {
    if (/\d\D{0,4}[→↗]|(?:到|至)\s*\d/.test(text)) return ['comparison'];
    if (/\d{2,4}\s*年|\d{1,2}\s*月/.test(text)) return ['date'];
    if (/\d\s*[%％]/.test(text)) return ['percent'];
    return [];
  }
  if (type === '并列结构') return ['comparison'];
  if (type === '专业概念' || type === '风险警示') return ['keyword', 'statement'];
  if (type === '核心观点' || type === '逻辑转折' || type === '情绪价值') return ['statement', 'keyword'];
  return [];
}

export function matchNativePresets(entries, requests, {group, allowPending = false} = {}) {
  return requests.map((request) => {
    const {id, title, type, level, role = 'emphasis', preset} = request;
    if (!id || (role === 'emphasis' && (!title?.trim() || !emphasisTypes.has(type) || !['S', 'A', 'B', 'C'].includes(level)))) {
      throw new Error('文字强调输入需要原文、类型及 S/A/B/C 等级');
    }
    if (role === 'emphasis' && ['B', 'C'].includes(level)) {
      return {id, title, status: 'caption_only', reason: '根据现有强调等级保留为字幕'};
    }
    let candidates = entries.filter((asset) => asset.native_preset?.available && asset.native_preset.role === role
      && (matchesGroup(asset, request.group ?? group) || (preset && role === 'brand' && asset.title === MAIGE_FIXED_PRESET))
      && (preset ? asset.title === preset || asset.id === preset : allowPending || !asset.native_preset.group.includes('待分类')));
    if (role === 'emphasis') {
      const width = displayWidth(title);
      const layouts = desiredLayouts(type, title);
      candidates = candidates.filter(({native_preset: {fit}}) => fit && layouts.includes(fit.layout)
        && !/[\r\n]/.test(title) && width >= fit.minWidth && width <= fit.maxWidth);
      candidates.sort((a, b) => layouts.indexOf(a.native_preset.fit.layout) - layouts.indexOf(b.native_preset.fit.layout)
        || a.native_preset.fit.maxWidth - b.native_preset.fit.maxWidth);
    } else if (!preset) {
      return {id, title, role, status: 'needs_choice', candidates: candidates.map((asset) => asset.title),
        reason: '已有分组按该客户筛选，背景和片尾由本片指定具体预设'};
    }
    const [asset] = candidates;
    if (!asset) return {id, title, role, status: 'no_fit', reason: '当前分组没有满足用途、字数和可替换文字条件的预设'};
    const {fit, group: selectedGroup} = asset.native_preset;
    return {id, title, role, status: 'matched', asset_id: asset.id, preset: asset.path, preset_name: asset.title,
      group: selectedGroup, params: fit ? {placeholder: fit.placeholder} : {},
      reason: fit ? `匹配${type}及${fit.layout}，模板有经核对的单一文字槽` : '使用本片指定的原生预设'};
  });
}
