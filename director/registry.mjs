import fs from 'node:fs';
import path from 'node:path';
import {WORKSPACE, readJson, sha256, writeJson} from './contract.mjs';
import {inspectNativePreset, MAIGE_FIXED_PRESET, virtualFolders} from './native-presets.mjs';

export const MUSIC_ROOT = path.resolve(WORKSPACE, process.env.AUTO_EDITOR_MUSIC_ROOT || '../音乐库');
export const HYPERFRAMES_ROOT = path.resolve(
  WORKSPACE, process.env.AUTO_EDITOR_HYPERFRAMES_ROOT || 'hyperframes-library',
);
export const REMOTION_ROOT = path.join(WORKSPACE, 'remotion/motion-library');
export const JIANYING_ROOT = path.resolve(
  WORKSPACE, process.env.AUTO_EDITOR_JIANYING_PRESETS_ROOT || 'D:/JianyingPro Presets/Combination/Presets',
);
export const JIANYING_PRESET_GROUP = '已分类预设';
const AUDIO = new Set(['.wav', '.mp3', '.aac', '.flac', '.m4a', '.ogg']);

export function localRevision(file) {
  const info = fs.statSync(file);
  return `${info.size}-${Math.trunc(info.mtimeMs)}`;
}

export function localAsset({id, title, category, engine = 'media', file, preview = null,
  thumbnail = null, source = '用户本地资产', approval = 'internal', rights = 'internal_review',
  license = '用于本地试剪，公开使用前核对授权。', tags = [], notes = '', params = null}) {
  const resolved = path.resolve(file);
  return {id, title, category, engine, revision: localRevision(resolved), revision_method: 'file_stat',
    source, license: {status: rights, detail: license}, path: resolved, preview, thumbnail,
    tags, suitable_for: notes ? [notes] : [], excluded_for: [], parameters: params,
    review: {status: approval}};
}

const absoluteIfPresent = (root, value) => value ? path.resolve(root, value) : null;

function remotionEntries() {
  const catalog = readJson(path.join(REMOTION_ROOT, 'catalog.json'));
  const ledger = readJson(path.join(REMOTION_ROOT, 'approvals.json'));
  return catalog.components.map((item) => {
    const approval = ledger[item.id];
    const status = approval?.revision === item.revision ? approval.status : 'pending';
    return {id: `remotion.${item.id}`, title: item.title, category: item.id === 'GreeceMap' ? 'map' : 'motion',
      engine: 'remotion', revision: String(item.revision), revision_method: 'catalog', source: '本地 Remotion 组件库',
      path: path.join(REMOTION_ROOT, 'registry.ts'), component_id: item.id,
      preview: absoluteIfPresent(REMOTION_ROOT, item.preview?.video), thumbnail: absoluteIfPresent(REMOTION_ROOT, item.preview?.thumbnail),
      license: {status: 'internal_review', detail: '本地组件和设计令牌。带第三方数据或媒体时按该镜头来源复核。'},
      tags: [item.purpose], suitable_for: item.applicable, excluded_for: item.exclusions,
      parameters: item.parameters, review: {status, evidence: approval ?? null}};
  });
}

function hyperframesEntries() {
  if (!fs.existsSync(path.join(HYPERFRAMES_ROOT, 'catalog.json'))) return [];
  const catalog = readJson(path.join(HYPERFRAMES_ROOT, 'catalog.json'));
  return catalog.components.map((item) => ({
    id: `hyperframes.${item.id}.${item.revision.slice(0, 12)}`, component_id: item.id,
    title: item.name, category: item.id.includes('flight') ? 'map' : 'motion', engine: 'hyperframes',
    revision: item.revision, revision_method: 'catalog', source: item.source?.url,
    path: absoluteIfPresent(HYPERFRAMES_ROOT, item.source?.path),
    preview: absoluteIfPresent(HYPERFRAMES_ROOT, item.preview?.video),
    thumbnail: absoluteIfPresent(HYPERFRAMES_ROOT, item.preview?.thumbnail),
    license: {status: 'internal_review', detail: `${item.license?.upstream ?? '待确认'}。附带媒体和字体按各自来源核对。`},
    review: item.review ?? {status: 'pending'}, tags: [item.category],
    suitable_for: item.suitableFor, excluded_for: [], parameters: item.parameters,
  }));
}

function diskAudio(root, category, directory = root, tree = []) {
  if (!fs.existsSync(directory)) return [];
  const entries = [];
  for (const item of fs.readdirSync(directory, {withFileTypes: true})) {
    const file = path.join(directory, item.name);
    if (item.isDirectory()) entries.push(...diskAudio(root, category, file, [...tree, item.name]));
    if (item.isFile() && AUDIO.has(path.extname(item.name).toLowerCase())) {
      const id = `${category}.local.${sha256(path.relative(root, file).replaceAll('\\', '/')).slice(0, 16)}`;
      entries.push(localAsset({id, title: path.parse(item.name).name, category, file,
        approval: 'pending', rights: 'unknown', tags: tree,
        license: '来自本地分类库。选用时在项目记录来源和批准用途。'}));
    }
  }
  return entries;
}

export function nativePresets() {
  if (!fs.existsSync(JIANYING_ROOT)) return [];
  const entries = [];
  const groups = virtualFolders(JIANYING_ROOT);
  for (const directory of fs.readdirSync(JIANYING_ROOT, {withFileTypes: true})) {
    if (!directory.isDirectory()) continue;
    const name = directory.name;
    const file = path.join(JIANYING_ROOT, name, `${name}.json`);
    if (!fs.existsSync(file)) continue;
    const fixedBrand = name === MAIGE_FIXED_PRESET;
    let preset;
    try { preset = inspectNativePreset(file, groups, fixedBrand ? null : JIANYING_PRESET_GROUP); }
    catch { continue; }
    if (!preset) continue;
    const cover = path.join(JIANYING_ROOT, name, `${name}.jpeg`);
    const asset = localAsset({id: `jianying.local.${sha256(name).slice(0, 16)}`, title: name,
      category: fixedBrand ? 'brand' : 'preset', engine: 'jianying', file,
      thumbnail: fs.existsSync(cover) ? cover : null, source: '剪映本地预设库',
      notes: '保留可编辑复合片段，由剪映工作副本验证实际资源。', tags: [...preset.group, preset.role]});
    asset.native_preset = preset;
    entries.push(asset);
  }
  return entries;
}

export function buildRegistry(projectAssets) {
  const usedFiles = new Set(projectAssets.map(({path: value}) => value && path.normalize(value).toLowerCase()).filter(Boolean));
  const bgm = fs.existsSync(MUSIC_ROOT)
    ? fs.readdirSync(MUSIC_ROOT, {withFileTypes: true}).filter((item) => item.isDirectory() && /^0[1-8]_/.test(item.name)) : [];
  const inventory = [
    ...remotionEntries(), ...hyperframesEntries(), ...nativePresets(),
    ...bgm.flatMap((item) => diskAudio(MUSIC_ROOT, 'bgm', path.join(MUSIC_ROOT, item.name), [item.name])),
    ...diskAudio(MUSIC_ROOT, 'sfx', path.join(MUSIC_ROOT, '音效_二次分类')),
  ];
  const catalog = inventory.filter((entry) => entry.revision_method !== 'file_stat' || !usedFiles.has(path.normalize(entry.path).toLowerCase()));
  const entries = [...projectAssets, ...catalog];
  if (new Set(entries.map((entry) => entry.id)).size !== entries.length) throw new Error('资产注册中心出现重复 ID');
  return {schema_version: '1.0', created_at: new Date().toISOString(), entries};
}

export function projectRegistry(directory) {
  return readJson(path.join(directory, 'asset-registry.json'));
}

export function writeRegistry(directory, registry, exclusive = true) {
  writeJson(path.join(directory, 'asset-registry.json'), registry, exclusive);
}

export function availableAsset(entry) {
  if (!entry?.path || !fs.existsSync(entry.path)) return false;
  if (entry.revision_method === 'file_stat') return localRevision(entry.path) === entry.revision;
  if (entry.revision_method === 'source_hash') return sha256(fs.readFileSync(entry.path)).slice(0, 20) === entry.revision;
  return true;
}
