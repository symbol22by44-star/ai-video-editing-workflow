import {roles,labels,steadyNames} from './keyframes.js';

const toneNames = {steady:'平稳',calm:'舒缓',urgent:'紧迫',reflective:'沉静'};
const colors = {background:'背景',surface:'表面',text:'正文',muted:'次要文字',accent:'强调色',onAccent:'强调色上的文字',line:'分隔线'};
const fontNames = {heading:'标题字体',body:'正文字体',mono:'数据字体'};
const titles = {styles:'自定义风格',clients:'客户品牌',projects:'视频项目'};

function override(lower,upper) {
  const result=structuredClone(lower);
  for(const [group,fields] of Object.entries(upper))result[group]={...result[group],...fields};
  return result;
}

export async function mountThemes({api,element,options,field,onChange}) {
  const panel=document.querySelector('#theme-controls');
  let catalog=await api('/api/themes');
  let edits={};
  let resolveCount=0;
  const choice=(list,text)=>options([['',text],...list.map(row=>[row.id,row.name])]);
  const client=choice(catalog.clients,'无客户');
  const style=choice(catalog.styles,'沿用默认风格');
  const project=choice(catalog.projects,'无项目');
  const tone=options([['','沿用项目基调'],...catalog.tones.map(key=>[key,toneNames[key]])]);
  const status=element('p','','theme-status');
  status.setAttribute('role','status');
  const strip=element('div','','theme-strip');
  const palette=element('div','','theme-palette');
  const context=()=>Object.fromEntries(Object.entries({client:client.value,style:style.value,project:project.value,tone:tone.value,
    edits:Object.keys(edits).length?edits:null}).filter(([,value])=>value));
  strip.append(field('客户',client),field('视觉风格',style),field('视频项目',project),field('当前基调',tone),palette);

  const edit=element('details','','theme-editor');
  edit.append(element('summary','主题编辑与保存'));
  const editRow=element('div','','theme-edit-row');
  const profiles=element('div','','theme-profile');
  const kind=options(Object.entries(titles));
  const existing=element('select');
  const json=element('textarea');
  const save=element('button','保存配置','primary');
  save.type='button';
  const reset=element('button','清除临时修改');
  reset.type='button';
  const formStatus=element('p','','theme-status');
  formStatus.setAttribute('role','status');
  profiles.append(field('保存类型',kind),field('配置记录',existing),field('配置 JSON',json),save,formStatus);
  edit.append(editRow,reset,profiles);
  panel.append(strip,status,edit);

  function draft(){
    const type=kind.value;
    const row=catalog[type].find(item=>item.id===existing.value);
    const suggested=type==='styles'?catalog.styles.find(row=>row.id===style.value)?.tokens:{};
    const fresh={id:`my-${type.slice(0,-1)}`,name:`新${titles[type]}`,tokens:suggested??{}};
    if(type==='clients')Object.assign(fresh,{style:style.value||'documentary',locks:[],projectPaths:['color','font','layout','shape','material','light','camera','motion','mood','frame']});
    if(type==='projects')Object.assign(fresh,{client:client.value||null,...(style.value&&{style:style.value})});
    json.value=JSON.stringify({...(row??fresh),tokens:override((row??fresh).tokens,edits)},null,2);
  }

  function records(selectId=''){
    existing.replaceChildren(...choice(catalog[kind.value],'新建配置').children);
    existing.value=selectId;
    draft();
  }

  function swap(select,rows,label) {
    const previous=select.value;
    select.replaceChildren(...choice(rows,label).children);
    select.value=rows.some(row=>row.id===previous)?previous:'';
  }

  async function update(notify=true) {
    const sequence=++resolveCount;
    try {
      const look=await api('/api/themes/resolve',context());
      if(sequence!==resolveCount)return;
      const canEdit=key=>!look.locks.some(scope=>key===scope||key.startsWith(scope+'.'))&&
        (!look.projectPaths||look.projectPaths.some(scope=>key===scope||key.startsWith(scope+'.')));
      const add=(group,key,name,input)=>{
        input.disabled=!canEdit(`${group}.${key}`);
        input.value=look.tokens[group][key];
        input.onchange=()=>{
          edits=override(edits,{[group]:{[key]:input.type==='number'?input.valueAsNumber:input.value}});
          void update();
        };
        editRow.append(field(name,input));
      };
      editRow.replaceChildren();
      palette.replaceChildren(...Object.entries(look.tokens.color).slice(0,6).map(([key,value])=>{
        const dot=element('span');dot.style.background=value;dot.title=`${colors[key]} ${value}`;return dot;
      }));
      for(const [key,name] of Object.entries(colors)){
        const input=element('input');input.type='color';add('color',key,name,input);
      }
      for(const [key,name] of Object.entries(fontNames)){
        const values=[...new Set([...catalog.fonts,look.tokens.font[key]])];
        add('font',key,name,options(values.map(value=>[value,value])));
      }
      const speed=element('input');speed.type='number';speed.min='.65';speed.max='1.6';speed.step='.01';
      add('motion','speed','动画速度（倍）',speed);
      const timing=look.tokens.motion.easing;
      const mode=options([['editorial','叙事'],['smooth','平滑'],['snappy','利落'],['directed','按动作分配']]);
      add('motion','easing','缓动',mode);
      mode.value=typeof timing==='string'?timing:timing.mode;
      if(mode.value==='directed'){
        for(const [role,standard] of Object.entries(roles)){
          const input=options(steadyNames.map(k=>[k,k+(k===standard?' · 推荐':'')]));
          input.value=timing[role]??standard;
          input.disabled=mode.disabled;
          input.onchange=()=>{
            const base=typeof timing==='string'?{mode:'directed'}:timing;
            edits=override(edits,{motion:{easing:{...base,[role]:input.value}}});
            void update();
          };
          editRow.append(field(labels[role]+'曲线',input));
        }
      }
      const intensity=element('input');intensity.type='number';intensity.min='0';intensity.max='1';intensity.step='.05';
      add('mood','intensity','视觉强度',intensity);
      status.textContent=look.locks.length?`品牌锁定 ${look.locks.join(' · ')}`:'';
      draft();
      if(notify)onChange();
    }catch(error){
      if(sequence===resolveCount)status.textContent=error.message;
    }
  }

  client.onchange=()=>{
    if(catalog.projects.find(item=>item.id===project.value)?.client!==client.value)project.value='';
    edits={}; void update();
  };
  project.onchange=()=>{
    const row=catalog.projects.find(item=>item.id===project.value);
    if(row?.client)client.value=row.client;
    style.value='';tone.value='';edits={};void update();
  };
  style.onchange=tone.onchange=()=>void update();
  reset.onclick=()=>{edits={};void update();};
  kind.onchange=()=>records();
  existing.onchange=draft;
  save.onclick=async()=>{
    save.disabled=true;
    try{
      const type=kind.value;
      const saved=await api(`/api/themes/${type}`,JSON.parse(json.value));
      catalog=await api('/api/themes');
      swap(client,catalog.clients,'无客户');swap(style,catalog.styles,'沿用默认风格');swap(project,catalog.projects,'无项目');
      kind.value=type;
      records(saved.id);
      formStatus.textContent=`已保存 ${saved.name}。`;
      await update();
    }catch(error){formStatus.textContent=error.message;}
    finally{save.disabled=false;}
  };
  records();
  await update(false);
  return {context,list:()=>catalog};
}
