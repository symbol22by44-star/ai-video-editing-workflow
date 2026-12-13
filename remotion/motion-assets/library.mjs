import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {ratios,resolveTheme,themeFolder} from './theme/resolver.mjs';

export const library=path.dirname(fileURLToPath(import.meta.url));
const engine=path.dirname(library);
const workspace=path.dirname(engine);
const groups=['01-external','02-experimental','03-production'];
const required=['Component.tsx','schema.ts','metadata.json','default-props.json','preview.mp4','thumbnail.png','README.md','reference'];
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const files=(folder)=>fs.existsSync(folder)?fs.readdirSync(folder,{withFileTypes:true}):[];
const exists=(file)=>file&&fs.existsSync(file);
const forward=(file)=>file.split(path.sep).join('/');
const folderName=([id,slug])=>id+'-'+slug;
export const categories=read(path.join(library,'categories.json'));

function write(file,value){
  const temp=file+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
  fs.renameSync(temp,file);
}

export function initialize(root=library){
  for (const group of groups) for (const category of categories)
    fs.mkdirSync(path.join(root,group,folderName(category)),{recursive:true});
  const registry=path.join(root,'registry.json');
  if(!exists(registry))write(registry,{version:1,assets:[]});
}

function assetsIn(folder){
  return files(folder).flatMap(dir=>{
    if(!dir.isDirectory())return [];
    const file=path.join(folder,dir.name,'metadata.json');
    return fs.existsSync(file)?[localAsset(path.dirname(file))]:[];
  });
}

function localAsset(folder){
  const metadata=read(path.join(folder,'metadata.json'));
  const statusFile=path.join(folder,'review.json');
  const result=exists(statusFile)?read(statusFile):null;
  return {...metadata,folder,editable:true,status:result?.decision==='rejected'?'rejected':'pending',
    sourceFile:path.join(folder,'Component.tsx'),thumbnail:path.join(folder,'thumbnail.png'),
    preview:path.join(folder,'preview.mp4'),notes:path.join(folder,'reference','分析.md'),review:result};
}

export function buildIndex(root=library){
  const registry=read(path.join(root,'registry.json'));
  const references=read(path.join(root,'01-external','index.json'));
  const sourceById=new Map(references.sources.map(a=>[a.id,a]));
  const ref=references.cases.map(row=>{
    const source=sourceById.get(row.sourceId);
    return {...row,status:'reference',author:source?.author,license:source?.license,engine:'外部参考',
      sourceFile:row.file&&path.resolve(root,row.file),thumbnail:row.thumbnail&&path.resolve(root,row.thumbnail),
      preview:row.preview&&path.resolve(root,row.preview)};
  });
  const experiment=categories.flatMap(group=>assetsIn(path.join(root,'02-experimental',folderName(group))));
  const formal=registry.assets.filter(item=>item.active).map(item=>{
    const record=localAsset(path.join(root,item.folder));
    return {...record,status:verifiedFormal(record.folder,item)?'approved':'invalid',
      review:item.review};
  });
  const archivedIds=new Set(registry.assets.map(item=>item.id+'@'+item.version));
  return {categories,sources:references.sources,batch:references.pendingBatch,
    entries:[...formal,...experiment.filter(a=>!archivedIds.has(a.id+'@'+a.version)),...ref]};
}

function digest(folder) {
  const hash=createHash('sha256');
  const visit=(relative,base=folder)=>{
    const file=path.join(base,relative);
    const stat=fs.lstatSync(file);
    if(stat.isSymbolicLink())throw new Error('资产包含符号链接：'+relative);
    if(stat.isDirectory()) {
      const children=fs.readdirSync(file).sort();
      if(!children.length)throw new Error('资产目录为空：'+relative);
      for(const name of children)visit(path.join(relative,name),base);
    } else if(stat.isFile()) {
      if(!stat.size)throw new Error('资产文件为空：'+relative);
      hash.update(forward(relative)+'\0');
      hash.update(createHash('sha256').update(fs.readFileSync(file)).digest());
    } else throw new Error('资产文件类型无效：'+relative);
  };
  for(const item of required)visit(item);
  const metadata=read(path.join(folder,'metadata.json'));
  if(metadata.themeContract===1)hash.update(fs.readFileSync(path.join(library,'web','keyframes.js')));
  if(metadata.themeContract===1&&metadata.stageMode!=='full-frame')hash.update(fs.readFileSync(path.join(themeFolder,'stage.tsx')));
  for(const relative of metadata.sharedInputs??[]){
    const file=fs.realpathSync(path.resolve(engine,relative));
    const key=path.relative(engine,file);
    if(!key||key.startsWith('..'+path.sep)||path.isAbsolute(key))throw new Error('共享文件不在 Remotion 工程中。');
    hash.update('shared\0');
    visit(key,engine);
  }
  return hash.digest('hex');
}

export function snapshot(entry){
  if(!entry.editable)return null;
  try{return digest(entry.folder);}catch{return null;}
}

function verifiedFormal(folder,item){
  try {
    const record=read(path.join(folder,'review.json'));
    return record.decision==='approved' && record.digest===item.review.digest && record.digest===digest(folder);
  } catch {return false;}
}

export async function review(entry,{decision,reviewer,note,expected},root=library){
  if(!['pending','rejected'].includes(entry.status))throw new Error('只接受实验库里的动效审核。');
  if(!['approved','rejected'].includes(decision))throw new Error('审核结论无效。');
  if(typeof reviewer!=='string'||!reviewer.trim()||reviewer.length>80||
     typeof note!=='string'||!note.trim()||note.length>1600)throw new Error('请填写审核人和结论说明。');
  const metadata=read(path.join(entry.folder,'metadata.json'));
  if(!/^MG-\d{2}-\d{3}$/.test(metadata.id)||!/^\d+\.\d+\.\d+$/.test(metadata.version))
    throw new Error('编号或版本不符合入库规范。');
  const group=categories.find(c=>c[0]===metadata.category);
  if(!group||metadata.id.slice(3,5)!==metadata.category)throw new Error('编号与分类不一致。');
  const schema=await import(pathToFileURL(path.join(entry.folder,'schema.ts')));
  schema.schema.parse(read(path.join(entry.folder,'default-props.json')));
  const current=digest(entry.folder);
  if(expected!==current)throw new Error('预览或源文件已变更，请重新打开并审核当前版本。');
  const record={decision,reviewer:reviewer.trim(),note:note.trim(),reviewedAt:new Date().toISOString(),digest:current};
  if(decision==='rejected'){
    write(path.join(entry.folder,'review.json'),record);
    return record;
  }
  const target=path.join(root,'03-production',folderName(group),metadata.id,metadata.version);
  const registryFile=path.join(root,'registry.json');
  const registry=read(registryFile);
  if(exists(target)||registry.assets.some(x=>x.id===metadata.id&&x.version===metadata.version))
    throw new Error('该版本已入库。变更后请提高版本号。');
  let created=false;
  try {
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.mkdirSync(target);
    created=true;
    for(const name of required)fs.cpSync(path.join(entry.folder,name),path.join(target,name),{recursive:true,errorOnExist:true});
    if(digest(target)!==current)throw new Error('入库副本与审核版本不一致。');
    write(path.join(target,'review.json'),record);
    for(const row of registry.assets)if(row.id===metadata.id)row.active=false;
    registry.assets.push({id:metadata.id,name:metadata.name,category:metadata.category,version:metadata.version,
      engine:metadata.engine,keywords:metadata.keywords,folder:forward(path.relative(root,target)),active:true,review:record});
    write(registryFile,registry);
  } catch (error) {
    if(created)fs.rmSync(target,{recursive:true,force:true});
    throw error;
  }
  return record;
}

export function findEntry(id,root=library){
  const entry=buildIndex(root).entries.find(item=>id.includes('@')?`${item.id}@${item.version}`===id:item.id===id);
  if(!entry)throw new Error('未找到该动效：'+id);
  return entry;
}

export async function render(entry,params,{draft=false,out=null,root=library,context}={}){
  if(!entry.editable||entry.status==='invalid'||(!draft&&entry.status!=='approved'))
    throw new Error('正式渲染需要通过审核且文件校验一致的资产。实验试渲染请明确使用预览。');
  if(entry.engine!=='remotion')throw new Error('此资产暂未配置参数化渲染入口。');
  const schemaFile=path.join(entry.folder,'schema.ts');
  const {schema,sizes}=await import(pathToFileURL(schemaFile));
  const defaults=read(path.join(entry.folder,'default-props.json'));
  if(!params||typeof params!=='object'||Array.isArray(params))throw new Error('内容参数必须为 JSON 对象。');
  if(Object.keys(params).some(key=>!entry.contentParameters.includes(key)))throw new Error('参数包含锁定设计字段。');
  const props=schema.parse({...defaults,...params});
  if(context!==undefined&&(!context||typeof context!=='object'||Array.isArray(context)))throw new Error('动效上下文必须为 JSON 对象。');
  if(context && !entry.themeContract)throw new Error('此组件沿用原版主题参数。');
  const selected=entry.requiredClient?{...entry.defaultContext,...context}:context??entry.defaultContext;
  const look=entry.themeContract===1?resolveTheme(selected,{ratio:props.ratio}):null;
  if(!draft&&look?.clientReview==='pending')throw new Error('当前品牌仍待审美验收，可先使用实验预览。');
  if(entry.requiredClient&&look?.client!==entry.requiredClient)throw new Error('此风格变体需要选择 '+entry.requiredClient+' 品牌。');
  if(look&&entry.ratios&&!entry.ratios.includes(look.tokens.frame.ratio))throw new Error('此动效暂不支持当前画幅。');
  if(look?.locks.some(key=>key==='motion'||['motion.speed','motion.enter','motion.hold','motion.exit'].includes(key))){
    const {enter,hold,exit,speed}=look.tokens.motion;
    if(Math.round(props.seconds*30)-1<30*((enter+exit)/speed+hold))
      throw new Error('动效时长过短，无法容纳品牌锁定的进场、停留和退场节奏。');
  }
  const [width,height]=look?ratios[look.tokens.frame.ratio]:sizes[props.ratio];
  const job=path.join(root,'.jobs',randomUUID());
  fs.mkdirSync(job,{recursive:true});
  const duration=Math.round(props.seconds*30);
  const source=forward(path.relative(job,entry.sourceFile));
  const entryFile=path.join(job,'entry.tsx');
  const output=out?path.resolve(out):path.join(job,'motion.mp4');
  if(exists(output)||path.extname(output).toLowerCase()!=='.mp4')throw new Error('请选择一个未使用过的 MP4 输出路径。');
  const staged=path.join(job,'rendered.mp4');
  const stage=JSON.stringify(forward(path.relative(job,path.join(themeFolder,'stage.tsx'))));
  const renderArgs=look?`component={Preview} defaultProps={{}}`:`component={Component} defaultProps={data}`;
  const themed=look&&entry.stageMode==='full-frame'?`import look from './theme.json';
const Preview=()=> <Component {...data} look={look}/>;`:look?`import {ThemeStage} from ${stage};
import look from './theme.json';
const Preview=()=> <ThemeStage Asset={Component} content={data} tokens={look.tokens} logoData={look.logoData}/>;`:'';
  fs.writeFileSync(entryFile,`import {registerRoot, Composition} from 'remotion';
import {Component} from ${JSON.stringify(source)};
import data from './props.json';
${themed}
registerRoot(()=> <Composition id="AssetRender" ${renderArgs} width={${width}} height={${height}} fps={30} durationInFrames={${duration}}/>);`);
  write(path.join(job,'props.json'),props);
  if(look)write(path.join(job,'theme.json'),look);
  const args=[path.join(engine,'node_modules/@remotion/cli/remotion-cli.js'),'render',entryFile,'AssetRender',staged,
    '--codec=h264','--concurrency=3','--log=error'];
  if(draft)args.push('--scale=0.5');
  await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,args,{cwd:engine,windowsHide:true,stdio:['ignore','ignore','pipe']});
    let error='';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data',text=>{error=(error+text).slice(-4500);});
    child.once('error',reject);
    child.once('close',code=>code===0?resolve():reject(new Error('Remotion 渲染失败：'+error)));
  });
  fs.copyFileSync(staged,output,fs.constants.COPYFILE_EXCL);
  fs.unlinkSync(staged);
  return output;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const [, , action, id, ...args]=process.argv;
    initialize();
    if(action==='list'){
      console.table(buildIndex().entries.filter(a=>id?a.status===id:a.status==='approved')
        .map(a=>({id:a.id,name:a.name,category:a.category,status:a.status})));
    }else if(action==='inspect'){
      const entry=findEntry(id);
      console.log(JSON.stringify(entry,null,2));
    }else if(action==='render'){
      const propsFile=args.find(v=>v.startsWith('--props='))?.slice(8);
      const out=args.find(v=>v.startsWith('--out='))?.slice(6);
      const contextFile=args.find(v=>v.startsWith('--context='))?.slice(10);
      console.log(await render(findEntry(id),propsFile?read(path.resolve(propsFile)):{},{draft:args.includes('--draft'),out,context:contextFile?read(path.resolve(contextFile)):undefined}));
    }else if(action==='theme'){
      console.log(JSON.stringify(resolveTheme(id?read(path.resolve(id)):{}),null,2));
    }else if(action!=='init')throw new Error('用法：library.mjs init | list [pending|reference|approved] | inspect ID | theme [FILE] | render ID --props=FILE --context=FILE --out=NEW.mp4 [--draft]');
  }catch(error){console.error(error.message);process.exitCode=1;}
}
