'use strict';

const $ = (selector) => document.querySelector(selector);
const state = {data: null, plan: null, frame: 0, shot: null, event: null, page: 'board', zoom: 1, assetPage: 0, mode: 'baseline', clipOffset: 0};
const colors = {aroll: '#71a3d7', subtitles: '#8ca9c5', bgm: '#63d3aa', music_ops: '#79bab6', broll: '#eba978',
  emphasis: '#a58bed', remotion: '#669aff', hyperframes: '#b08aff', documents_data: '#c5a276', map: '#64cbb4',
  sfx: '#f0bd69', ambience: '#75b8ad', transitions: '#b18cef', voice_gaps: '#6dc9e8'};
const decisionNames = {emphasis: '字体强调', motion: '动效设计', broll: '素材补充'};
const decisionStatus = {use: '采用', hold: '保留现有画面', pending: '待决定'};
const approvalStatus = {draft: '待审核', approved: '已审批', changes_requested: '退回修改'};
const assetStatuses = {approved: '已审核', internal: '本地审片使用', pending: '待审核', rejected: '已退回'};
const categoryNames = {aroll: '口播', voice: '人声', bgm: '音乐', broll: '实拍素材', sfx: '音效', preset: '剪映预设',
  brand: '品牌套装', motion: '动效', map: '地图', reference: '对照预览'};
const critiqueStates = {technical_blocked: '技术项需要返修', waiting_for_review: '待看听评分', passed: '已通过',
  repair_required: '有返修项', human_review_required: '转人工审核'};

function el(tag, {text, className, ...attributes} = {}, children = []) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  for (const [key, value] of Object.entries(attributes)) if (value != null) node.setAttribute(key, String(value));
  node.append(...children.filter(Boolean));
  return node;
}

const button = (text, action, className = 'button outline') => {
  const control = el('button', {type: 'button', text, className});
  control.addEventListener('click', action);
  return control;
};
const p = (text, className) => el('p', {text, className});
const badge = (text, kind = '') => el('span', {text, className: `badge ${kind}`});
const h = (text) => el('h3', {text});
const entryFor = (id) => state.data.registry.entries.find((entry) => entry.id === id);
const selectedShot = () => state.plan.shots.find((shot) => shot.id === state.shot);
const eventPairs = () => state.plan.tracks.flatMap((track) => track.events.map((event) => ({track: track.id, event})));
const eventsFor = (shot) => eventPairs().filter(({event}) => event.shot_ids.includes(shot.id));
const percent = (frame) => `${frame / state.plan.timeline.duration_frames * 100}%`;
const fps = () => state.plan.timeline.fps;

function time(frame, short = false) {
  const ms = Math.round(frame * 1000 / fps());
  const minute = `${Math.floor(ms / 60000)}`.padStart(2, '0');
  const seconds = `${Math.floor(ms / 1000) % 60}`.padStart(2, '0');
  return `${minute}:${seconds}${short ? '' : `.${`${ms % 1000}`.padStart(3, '0')}`}`;
}

function mediaUrl(asset, role = 'preview') {
  if (!asset) return null;
  const filename = role === 'thumbnail' ? asset.thumbnail : role === 'source' ? asset.path : asset.preview ?? asset.path;
  if (!filename || !/\.(mp4|webm|mov|m4a|wav|mp3|aac|ogg|flac|png|jpe?g|webp)$/i.test(filename)) return null;
  return state.data.offline ? encodeURI(`file:///${filename.replaceAll('\\', '/').replace(/^\//, '')}`).replaceAll('#', '%23') :
    `/media/${encodeURIComponent(asset.id)}/${role}`;
}

function notice(message, error = false) {
  const item = $('#notice');
  item.textContent = message;
  item.classList.toggle('error', error);
  item.hidden = !message;
}

function atFrame(frame) {
  return state.plan.shots.find((shot) => shot.start_frame <= frame && frame < shot.end_frame) ?? state.plan.shots.at(-1);
}

function seek(frame, {fromVideo = false, keepShot = false} = {}) {
  state.frame = Math.max(0, Math.min(state.plan.timeline.duration_frames - 1, Math.round(frame)));
  const active = atFrame(state.frame);
  if (!keepShot && state.shot !== active.id) {
    state.shot = active.id;
    state.event = null;
    paintShot();
  }
  const head = $('.playhead');
  if (head) head.style.left = `calc(var(--label) + (100% - var(--label)) * ${state.frame / state.plan.timeline.duration_frames})`;
  $('#current-frame').textContent = time(state.frame);
  $('#seek').value = String(state.frame);
  if (!fromVideo && state.mode === 'baseline') {
    const video = $('#preview-video');
    if (video.readyState) video.currentTime = state.frame / fps();
  }
}

function markSelection() {
  document.querySelectorAll('[data-shot]').forEach((node) => node.classList.toggle('active', node.dataset.shot === state.shot));
  document.querySelectorAll('[data-event]').forEach((node) => node.classList.toggle('active', node.dataset.event === state.event));
}

function chooseShot(shot, frame = shot.start_frame, event = null) {
  state.shot = shot.id;
  state.event = event;
  if (state.mode !== 'baseline') showBaseline();
  paintShot();
  seek(frame, {keepShot: true});
}

function showBaseline(assetId = 'media.baseline') {
  const asset = entryFor(assetId) ?? state.data.registry.entries.find((row) => row.category === 'aroll');
  const url = mediaUrl(asset);
  if (!url) return;
  const video = $('#preview-video');
  const prior = video.getAttribute('src');
  state.mode = 'baseline';
  state.clipOffset = 0;
  if (prior !== url) {
    video.src = url;
    video.poster = mediaUrl(asset, 'thumbnail') ?? '';
  }
  $('#preview-caption').textContent = asset.title;
}

function showClip(asset, event) {
  const url = mediaUrl(asset);
  if (!url) return;
  const video = $('#preview-video');
  state.mode = 'clip';
  state.clipOffset = event.start_frame;
  video.src = url;
  video.poster = mediaUrl(asset, 'thumbnail') ?? '';
  $('#preview-caption').textContent = `${event.title} · 局部预览`;
  video.play().catch(() => {});
}

function header() {
  const plan = state.plan;
  const chosen = plan.creative_direction.options.find((item) => item.id === plan.creative_direction.selected_id);
  $('#project-meta').textContent = `${plan.project.brand}  /  ${plan.project.theme}`;
  $('#project-title').textContent = plan.project.title;
  $('#project-goal').textContent = plan.project.statement;
  $('#project-state').replaceChildren(el('div', {className: 'badges'}, [
    badge(approvalStatus[plan.approval.status], plan.approval.status === 'approved' ? 'good' : 'warn'),
    badge(plan.time_mapping.music_gate.status === 'confirmed' ? '音乐骨架已确认' : '声音待锁轴', plan.time_mapping.music_gate.status === 'confirmed' ? 'good' : ''),
  ]), p(`版本 ${plan.revision} · ${chosen.name}${state.data.offline ? ' · 便携审阅' : ''}`, 'muted'));
  $('#timeline-summary').textContent = `${plan.timeline.width} × ${plan.timeline.height}　${fps()} fps　${(plan.timeline.duration_frames / fps()).toFixed(2)} 秒　${plan.shots.length} 个镜头`;
}

function lane(name, kind = '') {
  const content = el('div', {className: 'lane'});
  return [el('div', {className: `track-row ${kind}`}, [el('div', {className: 'track-name', text: name}), content]), content];
}

function drawTimeline() {
  const plan = state.plan;
  const grid = $('#timeline-grid');
  const left = $('#timeline-scroll').scrollLeft;
  grid.style.width = `${state.zoom * 100}%`;
  const tick = Math.max(1, Math.round(plan.timeline.duration_frames / fps() / 9 / state.zoom));
  grid.style.setProperty('--tick', percent(tick * fps()));
  const [rulerRow, ruler] = lane('时间码', 'ruler-row');
  const meter = button('', (event) => {
    const rect = meter.getBoundingClientRect();
    if (event.detail) seek((event.clientX - rect.left) / rect.width * plan.timeline.duration_frames);
  }, 'meter');
  meter.setAttribute('aria-label', '点击定位时间轴');
  for (let f = 0; f < plan.timeline.duration_frames; f += tick * fps()) {
    const label = el('span', {text: time(f, true)});
    label.style.left = percent(f);
    meter.append(label);
  }
  ruler.append(meter);
  const [chapterRow, chapterLane] = lane('章节');
  const chapters = el('div', {className: 'chapters'});
  for (const chapter of plan.chapters) chapters.append(positioned(button(chapter.title, () => chooseShot(atFrame(chapter.start_frame)), 'section-block'), chapter));
  chapterLane.append(chapters);
  const [emotionRow, emotionLane] = lane('情绪曲线', 'flow');
  const graph = el('div', {className: 'emotion-chart', 'aria-label': plan.emotion_curve.map((point) => `${time(point.frame, true)} ${point.label}`).join('；')});
  emotionLane.append(graph);
  const [shotRow, shotLane] = lane('导演镜头', 'shots');
  const shotBlocks = el('div', {className: 'shot-blocks'});
  for (const shot of plan.shots) {
    const control = positioned(button(`${shot.id} ${shot.function}`, () => chooseShot(shot), 'shot-block'), shot);
    control.dataset.shot = shot.id;
    shotBlocks.append(control);
  }
  shotLane.append(shotBlocks);
  const tracks = [];
  for (const track of plan.tracks) {
    if ($('#active-tracks').checked && !track.events.length) continue;
    const [row, blocks] = lane(state.data.tracks[track.id]);
    for (const event of track.events) {
      const node = positioned(button(event.title, () => chooseShot(atFrame(event.start_frame), event.start_frame, event.id),
        `event ${event.status === 'pending' || event.status === 'prototype' ? 'pend' : ''}`), event);
      node.dataset.event = event.id;
      node.style.setProperty('--event', colors[track.id]);
      node.title = `${event.title} · ${time(event.start_frame)}–${time(event.end_frame)}`;
      blocks.append(node);
    }
    if (!track.events.length) blocks.append(el('div', {className: 'empty-lane', text: '本片未安排'}));
    tracks.push(row);
  }
  grid.replaceChildren(rulerRow, chapterRow, emotionRow, shotRow, ...tracks, el('div', {className: 'playhead', 'aria-hidden': 'true'}));
  drawEmotion(graph);
  $('#seek').max = String(plan.timeline.duration_frames - 1);
  $('#end-frame').textContent = time(plan.timeline.duration_frames);
  $('#timeline-scroll').scrollLeft = left;
  markSelection();
  seek(state.frame, {fromVideo: true, keepShot: true});
}

function positioned(node, segment) {
  node.style.left = percent(segment.start_frame);
  node.style.width = percent(segment.end_frame - segment.start_frame);
  return node;
}

function drawEmotion(graph) {
  const width = graph.clientWidth;
  const points = state.plan.emotion_curve.map((point) => ({...point,
    x: Math.min(width - 5, width * point.frame / state.plan.timeline.duration_frames + 2), y: 33 - point.intensity * 5}));
  let labelAt = -60;
  for (const [i, point] of points.entries()) {
    const next = points[i + 1];
    if (next) {
      const line = el('i', {className: 'emotion-segment'});
      line.style.left = `${point.x}px`;
      line.style.top = `${point.y}px`;
      line.style.width = `${Math.hypot(next.x - point.x, next.y - point.y)}px`;
      line.style.transform = `rotate(${Math.atan2(next.y - point.y, next.x - point.x)}rad)`;
      graph.append(line);
    }
    const showLabel = point.x < width - 45 && point.x - labelAt >= 46;
    const dot = el('i', {className: 'emotion-dot'}, showLabel ? [el('span', {text: point.label})] : []);
    if (showLabel) labelAt = point.x;
    dot.style.left = `${point.x}px`;
    dot.style.top = `${point.y}px`;
    graph.append(dot);
  }
}

function paintShot() {
  const shot = selectedShot();
  if (!shot) return;
  markSelection();
  $('#selection-title').textContent = `${shot.id}　${shot.function}`;
  const links = eventsFor(shot);
  const event = links.find(({event: clip}) => clip.id === state.event);
  const cues = state.plan.cues.filter((cue) => links.some(({event: clip}) => clip.id === cue.event_id));
  const spoken = state.plan.time_mapping.subtitles.filter(({target_id}) => shot.srt_ids.includes(target_id)).map(({text}) => text).join(' / ');
  const description = el('article', {}, [el('label', {text: `${time(shot.start_frame)} — ${time(shot.end_frame)} · ${shot.emotion}`}),
    el('p', {}, [el('strong', {text: '画面　'}), document.createTextNode(shot.screen)]),
    el('p', {}, [el('strong', {text: '声音　'}), document.createTextNode(shot.sound)]),
    el('p', {}, [el('strong', {text: '台词　'}), document.createTextNode(spoken || '此处没有口播台词')])]);
  const decisions = el('article', {}, [el('label', {text: '导演取舍'}), el('ul', {className: 'decision-list'}, Object.entries(shot.decisions).map(([key, item]) =>
    el('li', {}, [el('strong', {className: item.status, text: decisionNames[key]}), document.createTextNode(`${decisionStatus[item.status]} · ${item.reason}`)])))]);
  const details = [el('div', {className: 'selection-text'}, [description, decisions])];
  if (event) details.push(el('div', {className: 'detail-line'}, [badge(event.event.title), el('span', {className: 'muted',
    text: `${event.event.id} · ${state.data.tracks[event.track]} · ${event.event.reason}`} ), button('查看事件', () => editEvent(event))]));
  if (cues.length) details.push(el('div', {className: 'detail-line'}, cues.map((cue) => badge(`${time(cue.frame)} ${cue.description}`))));
  if (shot.review.comment) details.push(p(`审核意见　${shot.review.comment}`, 'muted'));
  $('#shot-detail').replaceChildren(...details);
  $('#shot-rail').replaceChildren(...state.plan.shots.map((item) => {
    const link = button(`${time(item.start_frame, true)}  ${item.function}`, () => chooseShot(item), `rail-button ${item.id === shot.id ? 'active' : ''}`);
    link.dataset.shot = item.id;
    return link;
  }));
  const baseline = entryFor('media.baseline');
  const main = [button(baseline?.category === 'reference' ? '历史成片' : '粗剪画面', () => {showBaseline(); seek(state.frame, {keepShot: true});})];
  if (entryFor('media.audition')) main.push(button('音乐骨架', () => {showBaseline('media.audition'); seek(state.frame, {keepShot: true});}));
  for (const {track, event: clip} of links) {
    const asset = entryFor(clip.asset_id);
    if (['broll', 'remotion', 'hyperframes'].includes(track) && mediaUrl(asset)) main.push(button('播此片段', () => showClip(asset, clip), 'button primary'));
  }
  $('#preview-toolbar').replaceChildren(...main);
}

function setupAssets() {
  const chosen = $('#asset-type').value;
  const categories = [...new Set(state.data.registry.entries.map((entry) => entry.category))].sort();
  $('#asset-type').replaceChildren(el('option', {text: '所有分类', value: ''}), ...categories.map((item) => el('option', {value: item, text: categoryNames[item] ?? item})));
  $('#asset-type').value = chosen;
}

function renderAssets() {
  const index = new Set(state.plan.assets.map(({id}) => id));
  const search = $('#asset-search').value.toLowerCase().trim();
  const category = $('#asset-type').value;
  const matches = state.data.registry.entries.filter((item) => (!category || item.category === category) &&
    (!search || [item.title, item.id, item.category, item.engine, ...(item.tags ?? []), categoryNames[item.category]].some((word) => word?.toLowerCase().includes(search))));
  matches.sort((a, b) => Number(index.has(b.id)) - Number(index.has(a.id)));
  const pageSize = 18;
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  state.assetPage = Math.min(state.assetPage, pages - 1);
  $('#asset-count').textContent = `${matches.length} 项 · 本片引用资产优先展示`;
  const cards = matches.slice(state.assetPage * pageSize, (state.assetPage + 1) * pageSize).map((item) => {
    const preview = mediaUrl(item);
    const poster = mediaUrl(item, 'thumbnail');
    const type = (item.preview ?? item.path ?? '').split('.').at(-1).toLowerCase();
    let player = null;
    if (preview && ['mp4', 'webm', 'mov'].includes(type)) player = el('video', {src: preview, poster, controls: '', preload: 'none', 'aria-label': item.title});
    else if (preview && ['wav', 'mp3', 'm4a', 'aac', 'ogg', 'flac'].includes(type)) player = el('audio', {src: preview, controls: '', preload: 'none', 'aria-label': item.title});
    else if (poster || preview) player = el('img', {src: poster ?? preview, loading: 'lazy', alt: item.title});
    const detail = el('details', {}, [el('summary', {text: '来源与参数'}), el('dl', {}, [
      el('dt', {text: '来源'}), el('dd', {text: item.source ?? '待核验'}), el('dt', {text: '版本'}), el('dd', {text: item.revision}),
      el('dt', {text: '授权'}), el('dd', {text: item.license.detail}), el('dt', {text: '适用场景'}), el('dd', {text: item.suitable_for?.join('、') || '随项目核对'}),
      el('dt', {text: '可调参数'}), el('dd', {text: item.parameters?.properties ? Object.keys(item.parameters.properties).join(' · ') : item.parameters ? Object.keys(item.parameters).join(' · ') : '由源素材决定'})])]);
    return el('article', {className: 'asset-card'}, [player, el('strong', {text: item.title}),
      badge(`${categoryNames[item.category] ?? item.category} · ${assetStatuses[item.review.status] ?? item.review.status}`, item.review.status === 'approved' ? 'good' : ''), detail]);
  });
  $('#assets-list').replaceChildren(...(cards.length ? cards : [p('没有符合条件的资产。')]));
  const previous = button('上一页', () => {state.assetPage--; renderAssets();});
  const next = button('下一页', () => {state.assetPage++; renderAssets();});
  previous.disabled = state.assetPage === 0;
  next.disabled = state.assetPage === pages - 1;
  $('#assets-pager').replaceChildren(previous, el('span', {className: 'muted', text: `${state.assetPage + 1} / ${pages}`}), next);
}

function renderReview() {
  const plan = state.plan;
  const choices = el('section', {}, [h('创意方向'), p(`受众 · ${plan.project.audience}`, 'muted'), p(plan.creative_direction.recommendation)]);
  for (const choice of plan.creative_direction.options) {
    const selected = choice.id === plan.creative_direction.selected_id;
    const terms = {narration: '叙事', visual: '画面', music: '音乐', emotion: '情绪', broll: '素材', motion: '动效', pacing: '节奏'};
    const list = Object.entries(terms).flatMap(([id, label]) => [el('dt', {text: label}), el('dd', {text: choice[id]})]);
    list.push(el('dt', {text: '记忆点'}), el('dd', {text: choice.memory_points.join('、')}));
    choices.append(el('details', {className: `choice ${selected ? 'selected' : ''}`, open: selected ? '' : null}, [
      el('summary', {text: `${choice.name}${selected ? ' · 当前方案' : ''}`}), el('dl', {}, list)]));
  }
  const rows = plan.reviews.planning.map((rate) => el('tr', {}, [el('td', {text: state.data.planningAxes[rate.id]}),
    el('td', {text: rate.score === null ? '待验证' : `${rate.score} / 10`}), el('td', {text: [rate.evidence, rate.fix].filter(Boolean).join(' · ') || '等待实际观察'})]));
  const table = el('table', {className: 'ratings'}, [el('thead', {}, [el('tr', {}, ['评分项', '分数', '依据与修改'].map((text) => el('th', {text, scope: 'col'})))]), el('tbody', {}, rows)]);
  $('#review-main').replaceChildren(el('div', {className: 'panel-heading'}, [el('h2', {text: '制作前审批'}), button('编辑十项评分', editRatings)]), choices, el('section', {}, [h('制作前评分'), table]));
  const status = el('section', {}, [h('审批记录'), p(`${approvalStatus[plan.approval.status]} · 版本 ${plan.revision}`),
    p(plan.time_mapping.music_gate.evidence ?? '声音骨架等待试听。'), plan.approval.note ? p(`${plan.approval.by} · ${plan.approval.note}`) : null]);
  const confirm = button('批准此版方案', () => reviewDialog('approve'), 'button primary');
  const back = button('退回修改', () => reviewDialog('return'), 'button outline');
  if (state.data.offline || plan.approval.status === 'approved') {confirm.disabled = true; back.disabled = true;}
  status.append(el('div', {className: 'form-actions'}, [confirm, back]));
  const visuals = state.data.visualCandidates ?? [];
  if (visuals.length) {
    const reviewed = visuals.filter((item) => item.approved).length;
    const action = button('登记已审看动效', reviewVisualsDialog);
    action.disabled = state.data.offline || plan.approval.status !== 'approved' || reviewed === visuals.length;
    status.append(el('div', {className: 'detail-line'}, [badge(`本片动效审核 ${reviewed} / ${visuals.length}`), action]));
  }
  if (state.data.offline) status.append(p('从本地服务打开可写入正式审批。', 'muted'));
  status.append(el('ul', {className: 'review-notes'}, state.data.blockers.map((reason) => el('li', {text: reason}))));
  const timeline = el('section', {}, [h('版本历史'), el('ul', {className: 'review-notes'}, plan.revision_history.slice().reverse().map((item) =>
    el('li', {text: `V${item.revision}  ${item.by}  ${item.note ?? item.action}`})))]);
  const latest = state.data.critique?.rounds.findLast((item) => item.plan_digest === state.data.plan_digest);
  const after = latest ? el('section', {}, [h('成片质检'), p(`${latest.scope === 'baseline' ? '旧版对照' : '实际新渲染'} · ${critiqueStates[latest.status] ?? '待验证'}`),
    p(`${state.data.critique.rounds.length} 轮记录 · 详细评分与返修记录见 critique.json`),
    !state.data.offline ? el('a', {href: '/download/critique.json', text: '下载成片评分记录'}) : null,
    !state.data.offline && latest.scope === 'render' ? el('div', {className: 'form-actions'}, [button('填写实片评分', () => editFinalRatings(latest))]) : null]) : null;
  const spec = state.data.offline ? null : el('a', {href: '/download/design-spec.md', text: '查看量化设计规范'});
  $('#review-side').replaceChildren(el('div', {className: 'panel-heading'}, [el('h2', {text: '审批和质检'}), spec]), status, timeline, ...(after ? [after] : []));
}

function field(label, name, value, opts = {}) {
  let input;
  if (opts.options) input = el('select', {name}, Object.entries(opts.options).map(([key, text]) => el('option', {value: key, text})));
  else if (opts.multiline) input = el('textarea', {name, rows: opts.rows ?? 2});
  else input = el('input', {name, type: opts.type ?? 'text', min: opts.min, max: opts.max, step: opts.step});
  input.value = value ?? '';
  input.required = Boolean(opts.required);
  return el('label', {className: 'field'}, [el('span', {text: label}), input]);
}

let submitDialog;
function dialog(title, submitLabel, contents, handle) {
  $('#dialog-title').textContent = title;
  $('#submit').textContent = submitLabel;
  $('#modal-body').replaceChildren(...contents);
  $('#modal-error').hidden = true;
  submitDialog = handle;
  $('#modal').showModal();
}

const revisionField = () => field('修改人', 'by', state.editor ?? '', {required: true});
const numeric = (entry) => entry === '' ? null : Number(entry);

function editShot() {
  const shot = selectedShot();
  const fields = [field('镜头意图', 'function', shot.function, {required: true}), field('预期情绪', 'emotion', shot.emotion, {required: true}),
    field('观众看到什么', 'screen', shot.screen, {multiline: true, required: true}),
    field('观众听到什么', 'sound', shot.sound, {multiline: true, required: true}),
    field('主视觉焦点', 'primary_visual', shot.primary_visual, {options: {...state.data.tracks, hold: '留白'}}),
    field('人物口播画面', 'aroll', shot.aroll, {options: {full: '保留全画面', picture_in_picture: '画中画', replace: '画面替换', hold: '留白'}})];
  const primaryField = fields[4].querySelector('select');
  for (const key of ['subtitles', 'bgm', 'music_ops', 'sfx', 'ambience', 'voice_gaps']) primaryField.querySelector(`[value=${key}]`)?.remove();
  for (const [id, value] of Object.entries(shot.decisions)) fields.push(field(`${decisionNames[id]}取舍`, `${id}_status`, value.status, {options: decisionStatus}),
    field(`${decisionNames[id]}理由`, `${id}_reason`, value.reason, {required: true, multiline: true}));
  fields.push(field('镜头审核', 'review-status', shot.review.status, {options: {pending: '待审', accepted: '接受', changes_requested: '需修改'}}),
    field('镜头评分，留空为待验证', 'score', shot.review.score, {type: 'number', min: 1, max: 10, step: 1}),
    field('评分依据或修改意见', 'comment', shot.review.comment, {multiline: true}), revisionField());
  dialog(`修改 ${shot.id}`, '保存镜头', [el('div', {className: 'form-columns'}, fields)], async (form) => {
    const modified = structuredClone(state.plan);
    const target = modified.shots.find(({id}) => id === shot.id);
    for (const key of ['function', 'emotion', 'screen', 'sound', 'primary_visual', 'aroll']) target[key] = form.get(key).trim();
    for (const id of Object.keys(target.decisions)) target.decisions[id] = {status: form.get(`${id}_status`), reason: form.get(`${id}_reason`).trim()};
    target.review = {status: form.get('review-status'), score: numeric(form.get('score')), comment: form.get('comment').trim()};
    await savePlan(modified, form.get('by'), `更新镜头 ${shot.id}`);
  });
}

function editEvent({track, event}) {
  const locked = ['aroll', 'subtitles', 'bgm', 'music_ops', 'voice_gaps'].includes(track);
  const columns = [field('开始帧', 'start', event.start_frame, {type: 'number', min: 0, max: state.plan.timeline.duration_frames - 1, required: true}),
    field('结束帧', 'end', event.end_frame, {type: 'number', min: 1, max: state.plan.timeline.duration_frames, required: true}),
    field('事件名称', 'title', event.title, {required: true}), field('用途', 'reason', event.reason, {multiline: true, required: true}),
    field('参数 JSON', 'params', JSON.stringify(event.params, null, 2), {multiline: true, rows: 5, required: true})];
  if (locked) {
    dialog(`${event.id} · 已锁轴`, '完成', [el('div', {className: 'form-columns'}, columns)], async () => {});
    $('#modal-body').querySelectorAll('input,textarea').forEach((input) => {input.readOnly = true;});
    return;
  }
  columns.push(revisionField());
  dialog(`修改事件 ${event.id}`, '保存事件', [el('div', {className: 'form-columns'}, columns)], async (form) => {
    const modified = structuredClone(state.plan);
    const target = modified.tracks.find((row) => row.id === track).events.find((clip) => clip.id === event.id);
    target.start_frame = Number(form.get('start'));
    target.end_frame = Number(form.get('end'));
    target.title = form.get('title').trim();
    target.reason = form.get('reason').trim();
    target.params = JSON.parse(form.get('params'));
    target.shot_ids = modified.shots.filter((shot) => shot.start_frame < target.end_frame && target.start_frame < shot.end_frame).map(({id}) => id);
    await savePlan(modified, form.get('by'), `更新事件 ${event.id}`);
  });
}

function ratingFields(items, axes) {
  return items.map((item) => el('details', {className: 'event-editor'}, [
    el('summary', {text: `${axes[item.id]} · ${item.score ?? '待验证'}`}),
    field('分数，留空为待验证', `score-${item.id}`, item.score, {type: 'number', min: 1, max: 10, step: 1}),
    field('观察或测试依据', `evidence-${item.id}`, item.evidence, {multiline: true}),
    field('具体修改，低于 8 分时填写', `fix-${item.id}`, item.fix, {multiline: true})]));
}

function postedRatings(items, form) {
  return items.map(({id}) => ({id, score: numeric(form.get(`score-${id}`)),
    evidence: form.get(`evidence-${id}`).trim(), fix: form.get(`fix-${id}`).trim()}));
}

function editRatings() {
  const group = ratingFields(state.plan.reviews.planning, state.data.planningAxes);
  dialog('编辑制作前评分', '保存评分', [...group, revisionField()], async (form) => {
    const modified = structuredClone(state.plan);
    modified.reviews.planning = postedRatings(modified.reviews.planning, form);
    await savePlan(modified, form.get('by'), '补充制作前评分及依据');
  });
}

function editFinalRatings(round) {
  const items = ratingFields(round.scores, state.data.finalAxes);
  dialog(`成片第 ${round.round} 轮评分`, '保存评分', [...items,
    field('带时间码和负责模块的返修记录 JSON', 'issues', JSON.stringify(round.manual_issues ?? [], null, 2), {multiline: true, rows: 7, required: true}),
    field('成片审核人', 'by', state.editor ?? '', {required: true})], async (form) => {
    await update('/api/critique', {scope: round.scope, round: round.round, revision: state.plan.revision,
      scores: postedRatings(round.scores, form), issues: JSON.parse(form.get('issues')), by: form.get('by')});
  });
}

function reviewVisualsDialog() {
  const candidates = state.data.visualCandidates.filter((item) => !item.approved);
  const choices = candidates.map((item) => el('div', {className: 'detail-line'}, [
    el('label', {className: 'toggle'}, [el('input', {type: 'checkbox', name: 'event', value: item.id}), document.createTextNode(item.title)]),
    el('a', {href: mediaUrl(entryFor(item.asset_id)), target: '_blank', rel: 'noopener', text: '打开预览'}),
  ]));
  dialog('确认已审看动效', '登记本片批准', [p('勾选你实际看过且同意用于本片的具体片段。'), ...choices,
    field('审核人', 'by', '', {required: true}), field('审核依据', 'note', '', {multiline: true, required: true})], async (form) => {
    await update('/api/visual-review', {revision: state.plan.revision, ids: form.getAll('event'), by: form.get('by'), note: form.get('note')});
  });
}

function reviewDialog(decision) {
  const approve = decision === 'approve';
  dialog(approve ? `批准 V${state.plan.revision}` : `退回 V${state.plan.revision}`, approve ? '确认批准' : '确认退回',
    [p(approve ? '会冻结这一版的时间轴和导演决策。动效组件的入库审核单独记录。' : '把待改的镜头和原因写入版本记录。'),
      field('审核人', 'by', '', {required: true}), field(approve ? '审核依据' : '修改意见', 'note', '', {multiline: true, required: true})],
    async (form) => {await update('/api/review', {revision: state.plan.revision, decision, by: form.get('by'), note: form.get('note')});});
}

async function savePlan(plan, by, note) {
  state.editor = by?.trim();
  if (state.data.offline) {
    plan.revision++;
    plan.approval = {status: 'draft'};
    plan.revision_history.push({revision: plan.revision, action: 'revise', by, at: new Date().toISOString(), note});
    state.plan = plan;
    notice('修改已保存在当前页面。用「导出方案」下载，再从本地导演台导入校验。');
    paint();
    return;
  }
  await update('/api/plan', {revision: state.plan.revision, plan, by, note});
}

async function update(url, changes) {
  const response = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Director-Session': state.data.token}, body: JSON.stringify(changes)});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? '写入失败');
  state.data = data;
  state.plan = data.plan;
  paint();
  notice('当前版本已保存。');
}

function changePage(page) {
  state.page = page;
  for (const button of document.querySelectorAll('[data-page]')) {
    button.classList.toggle('active', page === button.dataset.page);
    if (page === button.dataset.page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
    $(`#page-${button.dataset.page}`).hidden = page !== button.dataset.page;
  }
  if (page === 'board') {drawTimeline(); paintShot();}
  if (page === 'assets') renderAssets();
  if (page === 'review') renderReview();
}

function paint() {
  header();
  setupAssets();
  changePage(state.page);
}

function saveLocal(filename, value) {
  const href = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], {type: 'application/json'}));
  el('a', {href, download: filename}).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

async function init() {
  try {
    const embedded = $('#director-data');
    if (embedded) state.data = JSON.parse(embedded.textContent);
    else {
      const response = await fetch('/api/state');
      if (!response.ok) throw new Error((await response.json()).error || '读取失败');
      state.data = await response.json();
    }
    state.plan = state.data.plan;
    state.shot = state.plan.shots[0].id;
    paint();
    showBaseline();
    const video = $('#preview-video');
    video.addEventListener('loadedmetadata', () => {
      if (state.mode === 'baseline') video.currentTime = state.frame / fps();
    });
    video.addEventListener('timeupdate', () => {
      seek(state.clipOffset + video.currentTime * fps(), {fromVideo: true, keepShot: state.mode === 'clip'});
    });
  } catch (error) {
    notice(`导演台暂时无法读取方案。${error.message}`, true);
  }
}

for (const control of document.querySelectorAll('[data-page]')) control.addEventListener('click', () => state.plan && changePage(control.dataset.page));
$('#export').addEventListener('click', () => state.plan && saveLocal('director-plan.json', state.plan));
$('#edit-shot').addEventListener('click', editShot);
$('#seek').addEventListener('input', (event) => seek(Number(event.target.value)));
$('#zoom-in').addEventListener('click', () => {state.zoom = Math.min(4, state.zoom * 1.4); drawTimeline();});
$('#zoom-out').addEventListener('click', () => {state.zoom = Math.max(1, state.zoom / 1.4); drawTimeline();});
$('#active-tracks').addEventListener('change', drawTimeline);
for (const id of ['asset-type', 'asset-search']) $(`#${id}`).addEventListener('input', () => {state.assetPage = 0; renderAssets();});
for (const id of ['cancel', 'close-dialog']) $(`#${id}`).addEventListener('click', () => $('#modal').close());
$('#modal-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = $('#submit');
  submit.disabled = true;
  $('#modal-error').hidden = true;
  try {await submitDialog(new FormData(event.target)); $('#modal').close();}
  catch (error) {$('#modal-error').textContent = error.message; $('#modal-error').hidden = false;}
  finally {submit.disabled = false;}
});
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {if (state.plan && state.page === 'board') drawTimeline();}, 120);
});
init();
