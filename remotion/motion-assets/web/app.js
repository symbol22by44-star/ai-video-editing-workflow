import {mountThemes} from './themes.js';

const $ = selector => document.querySelector(selector);
const labels = {pending:'实验待审', approved:'正式', reference:'外部参考', rejected:'退回', invalid:'校验失效'};
const names = {title:'主标题', documentTitle:'资料标题', rows:'字段与内容', targetRow:'聚焦行',
  callout:'注释标题', detail:'注释内容', theme:'主题', ratio:'画幅', seconds:'时长（秒）',
  subtitle:'副标题',unit:'单位',source:'来源',document:'文件标题',lines:'条款原文',focus:'标注条款',note:'阅读提示',layers:'结构层',
  media:'素材路径',mediaSeconds:'素材时长（秒）',inputs:'输入项',result:'结论'};
let model, category = '', selected = null, detailRequest = 0;
let themes, activeRender, autoTimer;
let renderQueue=Promise.resolve();

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(url, title) {
  const a = element('a', title);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

async function api(path, input) {
  const response = await fetch(path, input === undefined ? undefined : {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(input),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '操作失败。');
  return data;
}

function navigation() {
  $('#categories').replaceChildren(...[['', '', '全部类别'], ...model.categories].map(([id,,name]) => {
    const button = element('button', '', id === category ? 'active' : '');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(id === category));
    if (id) button.append(element('code', id));
    button.append(element('span', name));
    button.onclick = () => { category = id; navigation(); tiles(); };
    return button;
  }));
}

function tiles() {
  const query = $('#query').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const state = $('#state').value;
  const list = model.entries.filter(entry => {
    const words = [entry.id, entry.name, entry.description, ...(entry.keywords || [])].join(' ').toLowerCase();
    return (!category || category === entry.category) && (!state || state === entry.status) &&
      query.every(term => words.includes(term));
  });
  $('#count').textContent = `${list.length} 项动效`;
  $('#grid').replaceChildren(...list.map(entry => {
    const tile = $('#tile').content.firstElementChild.cloneNode(true);
    tile.setAttribute('aria-current', String(entry.key === selected));
    tile.querySelector('.tile-id').textContent = entry.version ? `${entry.id} · v${entry.version}` : entry.id;
    tile.querySelector('strong').textContent = entry.name;
    tile.querySelector('.status').textContent = labels[entry.status];
    const poster = tile.querySelector('.poster');
    if (entry.thumbnail) {
      const img = element('img');
      img.src = entry.thumbnail;
      img.alt = '';
      img.loading = 'lazy';
      poster.append(img);
    } else poster.textContent = '查看原始案例';
    tile.onclick = () => open(entry.key);
    return tile;
  }));
  if (!list.length) $('#grid').append(element('p', '没有符合条件的动效。', 'empty'));
}

function viewer(container, video, thumbnail) {
  container.replaceChildren();
  if (video) {
    const player = element('video');
    player.src = video;
    player.controls = true;
    player.playsInline = true;
    player.preload = 'metadata';
    if (thumbnail) player.poster = thumbnail;
    else {
      player.addEventListener('loadedmetadata',()=>{
        if(player.paused&&Number.isFinite(player.duration))player.currentTime=Math.min(2.1,player.duration*.45);
      },{once:true});
      player.addEventListener('play',()=>{player.currentTime=0;},{once:true});
    }
    container.append(player);
  } else if (thumbnail) {
    const image = element('img');
    image.src = thumbnail;
    image.alt = '案例静帧预览';
    container.append(image);
  } else container.append(element('p', '请通过原始案例查看动效。'));
}

function field(title, input) {
  const label = element('label', title);
  input.setAttribute('aria-label', title);
  label.append(input);
  return label;
}

function options(values) {
  const select = element('select');
  for (const [value, name] of values) {
    const option = element('option', name);
    option.value = value;
    select.append(option);
  }
  return select;
}

function parameterInput(key, value, entry) {
  const ratios=entry.ratios.map(ratio => [ratio, ratio]);
  if(entry.themeContract)ratios.unshift(['','沿用项目画幅']);
  const choices = {theme:[['maige','麦哥黄白'], ['editorial','青灰纪实']], ratio:ratios};
  const multiline=Array.isArray(value)||(typeof value==='string'&&value.includes('\n'));
  const input = choices[key] ? options(choices[key]) : element(multiline?'textarea':'input');
  if (typeof value === 'number') { input.type = 'number'; input.step = 'any'; }
  input.value = Array.isArray(value) ? JSON.stringify(value,null,2) : value??'';
  return input;
}

function requestRender(entry,params,context,mode='preview'){
  const run=async()=>{
    const {job}=await api(`/api/assets/${encodeURIComponent(entry.key)}/render`,{params,mode,context});
    for(let attempt=0;attempt<400;attempt++){
      await new Promise(resolve=>setTimeout(resolve,600));
      const result=await api(`/api/jobs/${job}`);
      if(result.status==='error')throw new Error(result.error);
      if(result.status==='done')return result;
    }
    throw new Error('渲染等待超时。');
  };
  const pending=renderQueue.then(run);
  renderQueue=pending.catch(()=>{});
  return pending;
}

function compareForm(entry,params){
  const section=element('details','','theme-compare');
  section.append(element('summary','同一动效 · 风格对比'));
  const grid=element('div','','comparison-grid');
  const controls=element('div','','actions');
  const live=element('button','渲染当前对比');
  const sync=element('button','从头同时播放');
  live.type=sync.type='button';
  const notice=element('p','','notice');
  notice.setAttribute('role','status');
  const {clients,styles}=themes.list();
  const sides=['A','B'].map((side,index)=>{
    const variant=entry.variants[index];
    const area=element('div','','compare-side');
    const box=element('div','','viewer');
    const client=options([['','无客户'],...clients.map(row=>[row.id,row.name])]);
    const style=options([['','沿用默认风格'],...styles.map(row=>[row.id,row.name])]);
    const label=element('p',variant?.name??'', 'compare-label');
    client.value=variant?.client??'';
    style.value=variant?.style??'';
    viewer(box,variant?.video,entry.thumbnail);
    if(entry.variants.length){
      const saved=options([['','选择固定样片'],...entry.variants.map((item,i)=>[String(i),item.name])]);
      saved.value=variant?String(index):'';
      saved.onchange=()=>{
        if(saved.value==='')return;
        const row=entry.variants[Number(saved.value)];
        client.value=row.client;style.value=row.style;label.textContent=`固定样片 · ${row.name}`;
        viewer(box,row.video);
      };
      area.append(field(`${side} 固定样片`,saved));
    }
    area.append(field(`${side} 客户`,client),field(`${side} 风格`,style),box,label);
    grid.append(area);
    return {client,style,box,label};
  });
  sync.onclick=()=>{
    for(const video of grid.querySelectorAll('video')){video.currentTime=0;void video.play().catch(()=>{});}
  };
  live.onclick=async()=>{
    live.disabled=true;
    notice.textContent='正在渲染 A 和 B。';
    try{
      const content=params();
      const inputs=sides.map(({client,style})=>({context:{...(client.value&&{client:client.value}),...(style.value&&{style:style.value})},
        name:`${client.selectedOptions[0].text} · ${style.selectedOptions[0].text}`}));
      for(const [index,input] of inputs.entries()){
        const result=await requestRender(entry,content,input.context);
        viewer(sides[index].box,result.video);
        sides[index].label.textContent=input.name;
      }
      notice.textContent='对比预览已渲染。';
    }catch(error){notice.textContent=error.message;}
    finally{live.disabled=false;}
  };
  controls.append(live,sync);section.append(grid,controls,notice);
  return section;
}

function renderForm(entry, box) {
  const section = element('details');
  section.open = true;
  section.append(element('summary', '内容参数'));
  const form = element('form');
  const fields = element('div', '', 'fields');
  const inputs = entry.contentParameters.map(key => {
    const value = entry.defaults[key];
    const input = parameterInput(key, value, entry);
    fields.append(field(names[key] || key, input));
    return [key, input, value];
  });
  const actions = element('div', '', 'actions');
  const preview = element('button', '渲染预览', 'primary');
  preview.type = 'submit';
  actions.append(preview);
  const download = element('span');
  const status = element('p', '', 'notice');
  status.setAttribute('role', 'status');
  const params=()=>Object.fromEntries(inputs.filter(([key,input])=>!(key==='ratio'&&input.value===''))
    .map(([key,input,value])=>[key,Array.isArray(value)?JSON.parse(input.value):typeof value==='number'?input.valueAsNumber:input.value]));
  let rendering=false, queued=false;
  async function submit(mode) {
    if(rendering){queued=true;return;}
    rendering=true;
    for (const button of actions.querySelectorAll('button')) button.disabled = true;
    status.textContent = '正在渲染。';
    download.replaceChildren();
    try {
      const context=entry.themeContract?themes?.context():undefined;
      const result=await requestRender(entry,params(),context,mode);
      if(!queued){
        viewer(box, result.video);
        download.append(link(result.download,mode==='export'?'下载正式 MP4':'下载预览 MP4'));
        status.textContent = mode === 'export' ? '正式视频已渲染。' : '参数预览已渲染。';
      }
    } catch (error) { status.textContent = `渲染未完成。${error.message}`; }
    finally {
      rendering=false;
      for (const button of actions.querySelectorAll('button')) button.disabled = false;
      if(queued&&box.isConnected){queued=false;void submit('preview');}
    }
  }
  form.onsubmit = event => { event.preventDefault(); submit('preview'); };
  if (entry.status === 'approved') {
    const button = element('button', '导出正式 MP4');
    button.type = 'button';
    button.onclick = () => submit('export');
    actions.append(button);
  }
  actions.append(download);
  form.append(fields, actions, status);
  section.append(form);
  return {section,params,preview:()=>submit('preview')};
}

function reviewForm(entry, box) {
  const section = element('details');
  section.append(element('summary', '审美验收'));
  if (entry.review) section.append(element('p', `${entry.review.reviewer} · ${entry.review.note}`));
  if (!['pending', 'rejected'].includes(entry.status) || !entry.snapshot) return section;
  const fields = element('div', '', 'fields');
  fields.append(element('p', '审核上方的入库基准预览。改参预览仅用于检查适配。'));
  const restore = element('button', '查看入库基准预览');
  restore.type = 'button';
  restore.onclick = () => viewer(box, entry.preview, entry.thumbnail);
  const reviewer = element('input');
  reviewer.maxLength = 80;
  const note = element('textarea');
  note.maxLength = 1600;
  fields.append(restore, field('审核人', reviewer), field('审核意见', note));
  const actions = element('div', '', 'actions');
  const status = element('p', '', 'notice');
  status.setAttribute('role', 'status');
  for (const [decision, name] of [['approved', '通过并入库'], ['rejected', '退回实验库']]) {
    const button = element('button', name, decision === 'approved' ? 'primary' : '');
    button.type = 'button';
    button.onclick = async () => {
      if (!reviewer.value.trim() || !note.value.trim()) { status.textContent = '请填写审核人和审核意见。'; return; }
      if (decision === 'approved' && !window.confirm(`将 ${entry.id} v${entry.version} 的当前版本收入正式库？`)) return;
      for (const button of actions.querySelectorAll('button')) button.disabled = true;
      try {
        await api(`/api/assets/${encodeURIComponent(entry.key)}/review`, {decision, reviewer:reviewer.value, note:note.value, expected:entry.snapshot});
        await refresh();
        await open(entry.key);
      } catch (error) { status.textContent = error.message; }
      finally { for (const button of actions.querySelectorAll('button')) button.disabled = false; }
    };
    actions.append(button);
  }
  section.append(fields, actions, status);
  return section;
}

async function open(id) {
  const request = ++detailRequest;
  activeRender=undefined;
  clearTimeout(autoTimer);
  selected = id;
  tiles();
  const panel = $('#detail');
  panel.hidden = false;
  const close = element('button', '关闭', 'close');
  close.type = 'button';
  close.onclick = () => { ++detailRequest; activeRender=undefined; clearTimeout(autoTimer); selected = null; panel.hidden = true; tiles(); };
  const header = element('div', '', 'detail-head');
  const heading = element('div');
  header.append(heading, close);
  panel.replaceChildren(header, element('p', '读取动效…'));
  try {
    const entry = await api(`/api/assets/${encodeURIComponent(id)}`);
    if (request !== detailRequest) return;
    const group = model.categories.find(([id]) => id === entry.category)?.[2];
    heading.append(element('span', entry.id, 'tile-id'), element('h2', entry.name),
      element('span', [group, labels[entry.status], entry.version && `v${entry.version}`].filter(Boolean).join(' · '), 'status'));
    const box = element('div', '', 'viewer');
    viewer(box, entry.preview, entry.thumbnail);
    panel.replaceChildren(header, box, element('p', entry.description));
    if (entry.author) panel.append(element('p', `${entry.author} · ${entry.license}`));
    if (entry.status === 'reference' && !entry.preview && entry.thumbnail) panel.append(element('p', '本地预览为静帧。'));
    const links = element('div', '', 'links');
    for (const [url, text] of [[entry.url,'原始案例'], [entry.sourceFile,'源代码'], [entry.notes,'拆解记录']]) {
      if (url) links.append(link(url, text));
    }
    panel.append(links);
    if (entry.editable) {
      panel.append(element('p', `适用场景　${entry.suitable.join('、')}`));
      panel.append(element('p', `锁定设计　${entry.lockedParameters.join('、')}`));
      if (entry.status !== 'invalid') {
        const form=renderForm(entry,box);
        if(entry.themeContract&&themes){
          activeRender=form.preview;
          if(!entry.requiredClient||entry.variants.length)panel.append(compareForm(entry,form.params));
          if(Object.keys(themes.context()).length)void form.preview();
        }
        panel.append(form.section);
      }
      panel.append(reviewForm(entry, box));
    }
    if (entry.verification?.note) panel.append(element('p', entry.verification.note));
  } catch (error) {
    if (request === detailRequest) panel.append(element('p', error.message, 'notice'));
  }
}

async function refresh() {
  model = await api('/api/library');
  const counts = status => model.entries.filter(entry => entry.status === status).length;
  $('#batch').textContent = `${counts('reference')} 外部参考 · ${counts('pending')} 实验待审 · ${counts('approved')} 正式`;
  $('#sources').replaceChildren(...model.sources.map(source => {
    const p = element('p');
    p.append(link(source.url, source.name), document.createTextNode(` · ${source.license}`));
    return p;
  }));
  navigation();
  tiles();
}

try {
  await refresh();
  themes=await mountThemes({api,element,options,field,onChange:()=>{
    clearTimeout(autoTimer);
    autoTimer=setTimeout(()=>activeRender?.(),450);
  }});
  $('#query').oninput = tiles;
  $('#state').onchange = tiles;
  const query=new URLSearchParams(location.search);
  $('#query').value=query.get('q')??'';
  tiles();
  const requested=model.entries.find(entry=>entry.id===query.get('asset'));
  const sample = model.entries.find(entry => entry.themeContract&&entry.preview)??model.entries.find(entry => entry.id === 'MG-10-001');
  if(requested)void open(requested.key);
  else if(sample&&!$('#query').value&&!matchMedia('(max-width: 740px)').matches)void open(sample.key);
} catch (error) { $('#count').textContent = error.message; }
