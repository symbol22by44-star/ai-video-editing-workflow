import fs from 'node:fs';
import path from 'node:path';
import {assertPlan, intersects, msToFrame, PLANNING_AXES, readJson, sha256, TRACKS, WORKSPACE, writeJson} from '../contract.mjs';
import {exportDerived, PLAN_FILE} from '../project.mjs';
import {buildRegistry, JIANYING_ROOT, localAsset, nativePresets, writeRegistry} from '../registry.mjs';

export const AGENCY_DIRECTORY = path.join(WORKSPACE, 'output/导演V2.0/独家代理与推广动力');
const prior = path.join(WORKSPACE, 'output/03-独家代理与推广动力/节奏V0.2试听');
const priorDelivery = path.join(prior, '锁轴包装交付');
const oldDraft = path.join(priorDelivery, '剪映草稿_独家代理与推广动力_节奏V0.2_原生修复');
const reference = path.join(priorDelivery, '独家代理与推广动力_节奏V0.2_成片.mp4');
const fps = 30;
const frame = (ms) => msToFrame(ms, fps);
const decision = (status, reason) => ({status, reason});

const creative = [
  {id: 'guided', name: '口播主导 · 两处关系图解', narration: '保留人物问答，在条件与因果处交给图解。',
    visual: '蓝白构图，关键条件及角色关系各组织为一张可发展的画面。', music: '延用已试听的分析型音乐与纪录感收尾。',
    emotion: '提问带来好奇，收费和服务解释降低信息压力，推广回报形成最后一个认知转折。',
    broll: '仅在雅典语境使用本地库存空镜。', motion: '条件分支、角色路径和一次章节色块。',
    pacing: '先人物开口，问答短收，留白转章，尾段给因果示意稳定停留。', memory_points: ['成交和未成交的差别', '推广者与成交者可以是不同的人']},
  {id: 'board', name: '白板讲解 · 连续推演', narration: '人物提供口播，在收费、责任、推广三段逐步发展同一张白板。',
    visual: '统一资产、委托方和中介节点，状态在同一构图上渐变。', music: '轻分析底乐贯穿讲解，转章只用减弱与再进入。',
    emotion: '从易到难地累积理解，结末回到人声观点。', broll: '减少空镜，人物小窗保留空间信息。',
    motion: '同一节点系统随口播改线和改状态，开发量较大。', pacing: '减少镜头更换，主要靠图形逐项出现。',
    memory_points: ['角色位置保持一致', '同一张图逐步变复杂']},
  {id: 'voice', name: '访谈切片 · 人物与停顿', narration: '人物全程主导，靠原有语气、问答和字幕组织。',
    visual: '克制调用原预设，雅典场景用于换气。', music: '两段主题音乐明显区分，反问处让原声独立。',
    emotion: '更亲切，知识密集段由听众跟随口播理解。', broll: '只用真实库存及已核对的场景。',
    motion: '仅轻量转章，无整屏内容图解。', pacing: '保持口播原节奏，问答与反问有更多人物表现。',
    memory_points: ['你要选好', '主讲人的反问']},
];

const shotSpecs = [
  [0, '提出卖房委托', '好奇', 'voice', 'aroll', 'full', '保持人物，提出独家前提。', '开头先人声，音乐低位进入。',
    decision('hold', '先交代卖房语境。'), decision('hold', '前提由人物设问建立。'), decision('hold', '人物足以表达。')],
  [225, '揭晓成功费', '注意', 'voice', 'emphasis', 'full', '剪映原预设依次强调「独家代理」「成功费」。', '提问前音乐短收，让成功费由人声揭晓。',
    decision('use', '两个词承担术语记忆和问答揭示。'), decision('hold', '此处单词强调已经足够。'), decision('hold', '维持说话人的连贯语气。')],
  [413, '解释收费条件', '理解', 'information', 'remotion', 'replace', '用两条分支呈现成交、双方各两个点及未成交时的处理。口播开头和「独家前提」处保留人物。', '保留已确认的分析音乐。关键状态读清前不叠强音效。',
    decision('hold', '主焦点交给条件图。'), decision('use', '收费条件、两方及例外需要一起看到。'), decision('hold', '缺少真实合同页，保留口播示意。')],
  [783, '多家挂牌', '理解', 'voice', 'aroll', 'full', '保留人物讲述找多家中介挂牌。', '同一段音乐低位延续。',
    decision('hold', '术语不重复强调。'), decision('hold', '此处主要铺垫后续服务。'), decision('hold', '没有对应房源证据。')],
  [1001, '不在雅典的场景', '具象理解', 'voice', 'broll', 'picture_in_picture', '本地雅典航拍，左上来源标签，右上同步说话人。', '沿用口播和音乐，不额外叠城市音。',
    decision('hold', '空镜与口播字幕已经够用。'), decision('hold', '地图会重复这里的地理语境。'), decision('use', '让观众看到主讲人在讨论的地点。')],
  [1088, '带看和推广', '具象理解', 'voice', 'emphasis', 'full', '回到口播，用两个剪映原预设提示服务。', '让口播结束，音乐为随后留白抬升。',
    decision('use', '带看和推广可分开记忆。'), decision('hold', '人物示例和重点词已交代两项服务。'), decision('hold', '先听清例子，保留人物表情。')],
  [1213, '换章', '期待', 'transition', 'hyperframes', 'hold', '蓝色块引出「独家代理的利与弊」。', '无人声留白由音乐接力。',
    decision('hold', '避免转章叠字。'), decision('use', '可选已试用的色块部件承担章节交接。'), decision('hold', '留出章节阅读时间。')],
  [1264, '提出利弊问题', '思考', 'voice', 'aroll', 'full', '回到人物发问。', '下一句进入时迅速退回低音乐位。',
    decision('hold', '章节已经交代问题。'), decision('hold', '让问题落地。'), decision('hold', '保持提问和回答连贯。')],
  [1360, '说明责任清晰', '理解', 'information', 'aroll', 'full', '保留人物说明责任归属，给后续图解留出视觉变化。', '后一曲渐入。上一版勾选音效与旧画面一并退出。',
    decision('hold', '话意清楚。'), decision('hold', '旧卡片复述文字，本版用两处核心图解承担解释。'), decision('hold', '没有实际合同可作证据。')],
  [1489, '提醒选好并引出动力', '谨慎', 'voice', 'emphasis', 'full', '保留表情和「你要选好」原生复合片段。', '人物继续解释义务和积极性，配乐维持低位。',
    decision('use', '一句直给提醒值得停留。'), decision('hold', '给下段因果图留出对比。'), decision('hold', '需要人物建立判断的语气。')],
  [1654, '推广投入与回报错位', '恍然', 'information', 'remotion', 'replace', '同一套房连接推广者 A 和成交者 B，图解显示示例中 A 未得到回报。', '以人声为主。只在结果节点考虑极轻反馈，实际渲染后验证。',
    decision('hold', '把注意力交给角色与箭头。'), decision('use', '逐一揭示角色和落点，解释推广动力的因果。'), decision('hold', '任意房源画面无法表达回报关系。')],
  [1830, '观点收束', '落地', 'voice', 'aroll', 'full', '回到人物，保留完整一句结尾。', '音乐渐弱，在台词结束后自然收。',
    decision('hold', '结论留给人物和字幕。'), decision('hold', '避免重复因果图。'), decision('hold', '结尾以人声落点收住。')],
];

function nativePreset(id, name, category = 'preset') {
  return localAsset({id, title: name, category, engine: 'jianying',
    file: path.join(JIANYING_ROOT, name, `${name}.json`), thumbnail: path.join(JIANYING_ROOT, name, `${name}.jpeg`),
    source: '用户剪映原预设', notes: '已在《独家代理与推广动力》的历史工程中实际调用。'});
}

export function createAgency(directory = AGENCY_DIRECTORY) {
  if (fs.existsSync(directory)) throw new Error(`目标已存在，请另选工作目录 ${directory}`);
  const oldMap = readJson(path.join(prior, 'timeline_map.json'));
  const rhythm = readJson(path.join(prior, 'rhythm_plan.json'));
  const bgm = readJson(path.join(prior, 'bgm_selection.json'));
  const clips = readJson(path.join(oldDraft, '剪映原预设调用.json'));
  const post = readJson(path.join(priorDelivery, 'sfx_selection.json')).post_visual[0];
  const map = {source_timeline_id: oldMap.source_timeline_id, target_timeline_id: oldMap.target_timeline_id,
    source_duration_frames: frame(oldMap.source_duration_ms),
    segments: oldMap.timeline_map.map((s) => s.kind === 'source'
      ? {kind: 'source', source_frames: s.source_frames, target_frames: s.target_frames}
      : {kind: 'gap', source_anchor_frame: frame(s.source_anchor_ms), target_frames: s.target_frames, gap_id: s.gap_id}),
    subtitles: oldMap.subtitle_map.map(({source_cue_id, target_cue_id, ...cue}) => ({...cue, source_id: source_cue_id, target_id: target_cue_id})),
    music_gate: {status: oldMap.gate_A?.confirmed_by ? 'confirmed' : 'pending', by: '用户',
      evidence: '上一轮 63.3 秒音乐骨架试听已获用户确认。沿用同一声音底稿和时间轴。'},
  };
  const timeline = {id: map.target_timeline_id, width: 1080, height: 1440, fps, duration_frames: frame(oldMap.duration_ms)};
  const span = (start_frame, end_frame) => ({start_frame, end_frame});
  const captions = map.subtitles.map((cue) => ({...cue, ...span(frame(cue.target_start_ms), Math.max(frame(cue.target_start_ms) + 1, frame(cue.target_end_ms)))}));
  const chapters = [
    {id: 'C1', title: '成交怎么收费', function: '从独家委托设问转入成功费的条件', ...span(0, 783)},
    {id: 'C2', title: '谁来带看推广', function: '用异地业主的例子说明服务', ...span(783, 1264)},
    {id: 'C3', title: '独家怎么分工', function: '解释责任与推广回报，收束独家委托价值', ...span(1264, timeline.duration_frames)},
  ];
  const shots = shotSpecs.map(([start, role, emotion, driver, visual, aroll, screen, sound, emphasis, motion, broll], index) => {
    const range = span(start, shotSpecs[index + 1]?.[0] ?? timeline.duration_frames);
    return {id: `S${String(index + 1).padStart(2, '0')}`, ...range,
      chapter_id: chapters.find((c) => c.start_frame <= start && start < c.end_frame).id,
      srt_ids: captions.filter((cue) => intersects(cue, range)).map((cue) => cue.target_id),
      function: role, emotion, driver, primary_visual: visual, aroll, screen, sound,
      decisions: {emphasis, motion, broll}, review: {status: 'pending', score: null, comment: ''}};
  });

  const scenePath = path.join(WORKSPACE, 'remotion/director-preview/scenes.tsx');
  const sceneAsset = (id, title, params) => ({id, title, revision: sha256(fs.readFileSync(scenePath)).slice(0, 20), revision_method: 'source_hash',
    engine: 'remotion', category: 'motion', path: scenePath, source: '项目本地蓝白动态图解',
    preview: null, thumbnail: null, tags: ['麦哥', '内容解释'], suitable_for: [title], excluded_for: ['未经口播或素材证实的事实'],
    license: {status: 'owned', detail: '本工程原创示意图代码，文本按原口播转述。'}, parameters: params, review: {status: 'pending'}});
  const currentPresets = nativePresets();
  const fontByText = {
    '独家代理': '文本框_四字强调', '成功费': '文本框_三字强调',
    '带看': '文本框_并列元素使用', '推广': '文本框_并列元素使用', '你要选好': '文本框_四字强调',
  };
  const fontAssets = clips.map((clip, index) => {
    const preset = currentPresets.find(({title, native_preset: info}) =>
      title === fontByText[clip.text] && info.available && info.slots.length === 1);
    if (!preset) throw new Error(`找不到示例「${clip.text}」对应的已分类文字预设`);
    return {...preset, id: `jy.E${index + 1}`};
  });
  const music = [...new Set(rhythm.tracks.bgm.map((item) => item.asset_id))].map((id) => {
    const item = bgm.choices[id];
    return localAsset({id: `bgm.${id}`, file: item.path, title: item.title, category: 'bgm',
      license: `${item.license}。${item.attribution}`, source: item.source_url, tags: item.emotion_tags});
  });
  const assets = [
    localAsset({id: 'media.picture', title: '锁轴口播底画面', category: 'aroll', file: path.join(prior, 'work/retimed_picture.mp4')}),
    localAsset({id: 'media.voice', title: '锁轴口播音轨', category: 'voice', file: path.join(prior, 'work/retimed_voice.wav')}),
    localAsset({id: 'media.bed', title: '已确认音乐分轨', category: 'bgm', file: path.join(prior, 'work/music_bed.wav')}),
    localAsset({id: 'media.audition', title: '已确认音乐骨架试听', category: 'reference', file: path.join(prior, '音乐节奏骨架_审听.mp4'),
      thumbnail: path.join(prior, 'work/原生质检-00.5.jpg')}),
    localAsset({id: 'media.baseline', title: '历史剪映成片', category: 'reference', file: reference,
      thumbnail: path.join(prior, 'work/原生质检-00.5.jpg')}),
    localAsset({id: 'broll.athens', title: '雅典城区航拍 · 来源与圆窗版', category: 'broll',
      file: path.join(prior, 'work/雅典空镜_来源和同步小窗.mp4'), source: '蓝郡房产本地库存素材'}),
    localAsset({id: 'sfx.click', title: 'Button Click Dull', category: 'sfx', file: post.path, source: '用户本地音效库 · Glitchedtones'}),
    nativePreset('jy.brand', '麦哥套装', 'brand'), ...fontAssets, ...music,
    sceneAsset('remotion.director.fees', '成交条件', {states: ['成交', '双方各两个点', '未成交'], timeline: '帧数'}),
    sceneAsset('remotion.director.promo', '推广回报关系', {states: ['A 投入推广', 'B 成交', 'A 无回报'], timeline: '帧数'}),
  ];
  const registry = buildRegistry(assets);
  const chapterAsset = registry.entries.find((entry) => entry.component_id === 'lt-color-block');
  if (!chapterAsset) throw new Error('HyperFrames 本地 lt-color-block 归档缺失');
  chapterAsset.preview = path.join(prior, 'work/hyperframes-chapter/章节交接.mp4');
  const events = Object.fromEntries(Object.keys(TRACKS).map((id) => [id, []]));
  function add(track, id, a, b, title, reason, extra = {}) {
    const range = span(a, b);
    const row = {id, ...range, title, reason, status: 'ready',
      shot_ids: shots.filter((shot) => intersects(shot, range)).map((shot) => shot.id), params: {}, ...extra};
    events[track].push(row);
    return row;
  }
  for (const [index, segment] of map.segments.entries()) {
    if (segment.kind === 'source') add('aroll', `A${index + 1}`, ...segment.target_frames, '麦哥口播', '由粗剪映射到锁轴后的画面和人声。',
      {asset_id: 'media.picture', params: {voice_asset_id: 'media.voice', source_frames: segment.source_frames}});
    else add('voice_gaps', segment.gap_id, ...segment.target_frames, '转章留白', '音乐在语义结束后接管 50 帧。');
  }
  for (const cue of captions) add('subtitles', `CAP${cue.target_id}`, cue.start_frame, cue.end_frame, cue.text,
    '按锁轴后的配套字幕和原始原文定位。', {srt_ids: [cue.target_id]});
  for (const [i, clip] of clips.entries()) add('emphasis', `E${i + 1}`, frame(clip.start_ms), frame(clip.end_ms), clip.text,
    '从已分类预设调用剪映字体强调，字体、底板和动画保留为复合片段。', {asset_id: fontAssets[i].id,
      params: {placeholder: fontAssets[i].native_preset.slots[0], scale: .79, transform_y: [-.48, 0, 0, 0, -.05][i],
        fade_out_frames: 7, time_precision: 'inherited_srt_segment'}});
  for (const entry of rhythm.tracks.bgm) {
    const start = frame(entry.start_ms);
    const end = frame(entry.end_ms);
    add('bgm', entry.id, start, end, music.find(({id}) => id === `bgm.${entry.asset_id}`).title, entry.reason,
      {asset_id: `bgm.${entry.asset_id}`, srt_ids: entry.anchor_srt_ids,
        params: {source_in_ms: entry.source_in_ms, source_out_ms: entry.source_out_ms, fade_in_ms: entry.fade_in_ms,
          fade_out_ms: entry.fade_out_ms, actions: entry.action, gain_db_points: entry.gain_db_points, beat_alignment: entry.beat_alignment ?? null}});
    let count = 0;
    for (const op of entry.action.filter((action) => ['START', 'RE_ENTRY', 'SWITCH', 'HARD_STOP', 'BUILD_UP', 'DUCK', 'CROSSFADE', 'FADE_OUT'].includes(action))) {
      const [a, b] = {
        HARD_STOP: [frame(10200), end], BUILD_UP: [1213, 1263], DUCK: [1263, end],
        CROSSFADE: [1358, 1374], FADE_OUT: [frame(61790), end],
      }[op] ?? [start, Math.min(start + 14, end)];
      add('music_ops', `OP${entry.id}-${++count}`, a, b, {START: '音乐进入', RE_ENTRY: '音乐回归', SWITCH: '更换曲目',
        HARD_STOP: '问句前收音乐', BUILD_UP: '留白渐强', DUCK: '避让人声', CROSSFADE: '交叉淡化', FADE_OUT: '片尾渐弱'}[op],
      entry.reason, {params: {music_event_id: entry.id, operation: op}});
    }
  }
  add('broll', 'BROLL-ATHENS', 1001, 1086, '雅典城区航拍', '补足「不在雅典」地理语境。保留来源及同步圆窗。',
    {asset_id: 'broll.athens', params: {source_label: '蓝郡房产素材库', baked_crop: true, fade_in_frames: 5, fade_out_frames: 7}});
  add('hyperframes', 'HF-CHAPTER', 1213, 1263, '独家代理的利与弊', '用已渲染色块版本承接无人声留白。',
    {asset_id: chapterAsset.id, status: 'prototype', params: {composition: 'lt-color-block', title: '独家代理的利与弊', role: 'transition'}});
  add('transitions', 'TRANSITION-C3', 1213, 1263, '章节交接', '多家挂牌与实际服务结束，转入独家代理利弊。',
    {params: {visual_event_id: 'HF-CHAPTER', audio_event_id: 'B02'}});
  add('remotion', 'RM-FEE', 452, 725, '成交与未成交怎么收费', '用状态和两方角色代替重复标题。',
    {asset_id: 'remotion.director.fees', status: 'prototype', srt_ids: [13, 14, 15, 17, 19, 20],
      params: {scene: 'fees', earned_frame: 515, sides_frame: 588, no_sale_frame: 668}});
  add('remotion', 'RM-PROMO', 1687, 1814, '推广投入为什么可能落空', '用两个角色、同一房子和结果解释积极性。',
    {asset_id: 'remotion.director.promo', status: 'prototype', srt_ids: [44, 45, 46, 47, 48],
      params: {scene: 'promotion', promotion_frame: 1687, sale_frame: 1745, outcome_frame: 1770}});
  add('sfx', 'SFX-PROMO', 1776, 1783, '结果落位 · 轻点击候选', '待核对实际动作落位帧；为回报状态提供一次轻反馈。',
    {asset_id: 'sfx.click', status: 'pending', params: {peak_dbfs: -32, phase: 'post_visual', related_event_id: 'RM-PROMO'}});
  const cues = [
    {id: 'CUE-FEE-EARNED', frame: 515, event_id: 'RM-FEE', kind: 'motion', precision: 'srt_segment', description: '口播「才给我两个点」，显示成交后付费状态。'},
    {id: 'CUE-FEE-SIDES', frame: 588, event_id: 'RM-FEE', kind: 'motion', precision: 'srt_segment', description: '买卖双方各两个点。'},
    {id: 'CUE-FEE-NOSALE', frame: 668, event_id: 'RM-FEE', kind: 'motion', precision: 'srt_segment', description: '出现「没卖掉」的分支。'},
    {id: 'CUE-CHAPTER', frame: 1213, event_id: 'HF-CHAPTER', kind: 'music', precision: 'measured_audio', description: '已测音乐起音与章节标题入场。'},
    {id: 'CUE-PROMO-SALE', frame: 1745, event_id: 'RM-PROMO', kind: 'motion', precision: 'srt_segment', description: '「别人卖掉了」，成交落在 B。'},
    {id: 'CUE-PROMO-OUTCOME', frame: 1770, event_id: 'RM-PROMO', kind: 'motion', precision: 'srt_segment', description: '「我没有好处」，显示 A 无回报。'},
    {id: 'CUE-SFX-RESULT', frame: 1778, event_id: 'SFX-PROMO', kind: 'sfx', precision: 'planned_frame', description: '结果卡片稳定时考虑轻音效，成片前核对。'},
  ];
  const specSource = new URL('./agency/design-spec.md', import.meta.url);
  const selectedAssets = [...assets, chapterAsset];
  const plan = {schema_version: '2.0', revision: 1,
    project: {id: 'maige-agency-director', title: '独家代理与推广动力', brand: '麦哥 · 蓝郡房产',
      theme: '知识口播 / 房产交易', audience: '正在比较中介服务的业主', statement: '看懂成功费条件与独家代理如何影响推广动力。', brand_asset_id: 'jy.brand'},
    timeline, creative_direction: {selected_id: 'guided', recommendation: '口播承担人物判断，让条件和回报两处交给图解。沿用已确认音乐，不增加政策资料或广告空镜。', options: creative},
    design_spec: {path: 'design-spec.md', sha256: sha256(fs.readFileSync(specSource))}, chapters,
    emotion_curve: [...rhythm.segments.map((segment) => ({frame: frame(segment.start_ms), intensity: segment.intensity, label: segment.emotion})),
      {frame: timeline.duration_frames, intensity: 1, label: '收束'}], shots,
    tracks: Object.entries(events).map(([id, entries]) => ({id, events: entries})), cues,
    assets: selectedAssets.map(({id, revision}) => ({id, revision})), time_mapping: map,
    reviews: {planning: Object.keys(PLANNING_AXES).map((id) => ({id, score: null, evidence: '', fix: ''}))},
    approval: {status: 'draft'}, revision_history: [{revision: 1, action: 'create', by: 'Video Director', at: new Date().toISOString(), note: '依据现有粗剪、锁轴结果和动效复盘建立。'}],
  };
  assertPlan(plan, {registry});
  fs.mkdirSync(path.dirname(directory), {recursive: true});
  fs.mkdirSync(directory);
  fs.copyFileSync(specSource, path.join(directory, 'design-spec.md'));
  writeRegistry(directory, registry);
  writeJson(path.join(directory, PLAN_FILE), plan, true);
  exportDerived({directory, plan, registry});
  return {directory, plan, registry};
}
