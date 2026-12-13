import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {buildIndex,findEntry,initialize,library,render,review,snapshot} from './library.mjs';
import {fonts,resolveTheme,saveProfile,themeCatalog,tones} from './theme/resolver.mjs';

const host='127.0.0.1';
const port=Number(process.argv[2]||3042);
const origin=`http://${host}:${port}`;
const jobs=new Map();
const site=new Map([['/','index.html'],['/app.js','app.js'],['/themes.js','themes.js'],['/style.css','style.css']]);
site.set('/keyframes.js','keyframes.js');
site.set('/curves.html','curves.html');
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8',
  '.mp4':'video/mp4','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const mediaKeys={thumbnail:'thumbnail',preview:'preview',source:'sourceFile',notes:'notes'};
const workspace=fs.realpathSync(path.dirname(path.dirname(library)));
initialize();
const reply=(res,data,status=200)=>{
  res.writeHead(status,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
};

function file(res,req,name,download=null){
  if(!name||!fs.existsSync(name))return reply(res,{error:'本地没有该文件。'},404);
  const target=fs.realpathSync(name),relative=path.relative(workspace,target);
  if(relative.startsWith('..'+path.sep)||path.isAbsolute(relative))return reply(res,{error:'文件不在工作区。'},403);
  const {size}=fs.statSync(target);
  const headers={'Content-Type':types[path.extname(target)]||'text/plain;charset=utf-8','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
  if(download)headers['Content-Disposition']=`attachment; filename="${download}"`;
  let start=0,end=size-1,status=200;
  if(req.headers.range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if(!match||(!match[1]&&!match[2])){res.writeHead(416,{'Content-Range':`bytes */${size}`}).end();return;}
    start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
    if(match[1]&&match[2])end=Math.min(end,Number(match[2]));
    if(start>=size||end<start){res.writeHead(416,{'Content-Range':`bytes */${size}`}).end();return;}
    status=206;
    headers['Content-Range']=`bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length']=end-start+1;
  res.writeHead(status,headers);
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(target,{start,end}).on('error',()=>res.destroy()).pipe(res);
}

async function body(req){
  if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))
    throw new Error('写入仅允许由本地管理页发起。');
  let data='';
  for await(const part of req){
    data+=part;
    if(Buffer.byteLength(data)>32000)throw new Error('请求过大。');
  }
  return JSON.parse(data);
}

function variants(entry){
  if(!entry.themeContract)return [];
  const file=path.join(entry.folder,'reference','variants.json');
  return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[];
}

function serial(entry,detail=false){
  const {folder,thumbnail,preview,sourceFile,notes,...data}=entry;
  if(detail&&entry.editable){
    data.defaults=JSON.parse(fs.readFileSync(path.join(folder,'default-props.json'),'utf8'));
    data.snapshot=snapshot(entry);
  }
  const key=entry.version?`${entry.id}@${entry.version}`:entry.id;
  const url=(kind)=>`/media/${encodeURIComponent(key)}/${kind}`;
  if(detail)data.variants=variants(entry).map(({file,...row})=>({...row,video:`${url('variants')}/${path.basename(file)}`}));
  return {...data,key,thumbnail:thumbnail&&fs.existsSync(thumbnail)?url('thumbnail'):null,
    preview:preview&&fs.existsSync(preview)?url('preview'):null,
    sourceFile:sourceFile&&fs.existsSync(sourceFile)?url('source'):null,
    notes:notes&&fs.existsSync(notes)?url('notes'):null};
}

export const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,origin),pathname=url.pathname;
  try{
    if(['GET','HEAD'].includes(req.method)&&site.has(pathname))
      return file(res,req,path.join(library,'web',site.get(pathname)));
    if(req.method==='GET'&&pathname==='/api/library'){
      const {entries,...data}=buildIndex();
      return reply(res,{...data,entries:entries.map(entry=>serial(entry))});
    }
    if(req.method==='GET'&&pathname==='/api/themes')return reply(res,{...themeCatalog(),fonts,tones:Object.keys(tones)});
    if(req.method==='POST'&&pathname==='/api/themes/resolve'){
      const {logoData,...look}=resolveTheme(await body(req));
      return reply(res,look);
    }
    const profile=/^\/api\/themes\/(styles|clients|projects)$/.exec(pathname);
    if(req.method==='POST'&&profile)return reply(res,saveProfile(profile[1],await body(req)));
    const media=/^\/media\/([^/]+)\/(thumbnail|preview|source|notes)$/.exec(pathname);
    if(media&&['GET','HEAD'].includes(req.method))return file(res,req,findEntry(decodeURIComponent(media[1]))[mediaKeys[media[2]]]);
    const variant=/^\/media\/([^/]+)\/variants\/([a-z0-9-]+\.mp4)$/.exec(pathname);
    if(variant&&['GET','HEAD'].includes(req.method)){
      const entry=findEntry(decodeURIComponent(variant[1]));
      const row=variants(entry).find(a=>a.file===`variants/${variant[2]}`);
      return file(res,req,row&&path.join(entry.folder,'reference',row.file));
    }
    const entryPath=/^\/api\/assets\/([^/]+)(?:\/(render|review))?$/.exec(pathname);
    if(entryPath){
      const entry=findEntry(decodeURIComponent(entryPath[1]));
      if(req.method==='GET'&&!entryPath[2])return reply(res,serial(entry,true));
      if(req.method==='POST'&&entryPath[2]==='review')return reply(res,await review(entry,await body(req)));
      if(req.method==='POST'&&entryPath[2]==='render'){
        const input=await body(req);
        if(!['export','preview'].includes(input.mode))return reply(res,{error:'渲染模式无效。'},400);
        if(input.mode==='export'&&entry.status!=='approved')return reply(res,{error:'正式导出需要通过审美验收。'},403);
        if([...jobs.values()].some(job=>job.status==='running'))return reply(res,{error:'已有一个视频在渲染，请稍后重试。'},409);
        const id=randomUUID();
        jobs.set(id,{status:'running'});
        render(entry,input.params??{},{draft:input.mode==='preview',context:input.context}).then(
          filename=>jobs.set(id,{status:'done',filename}),
          err=>jobs.set(id,{status:'error',error:err.message}));
        return reply(res,{job:id},202);
      }
    }
    const jobPath=/^\/api\/jobs\/([0-9a-f-]+)(?:\/(video|download))?$/.exec(pathname);
    if(jobPath&&['GET','HEAD'].includes(req.method)){
      const job=jobs.get(jobPath[1]);
      if(!job)return reply(res,{error:'任务不存在。'},404);
      if(job.status==='done'&&jobPath[2])return file(res,req,job.filename,jobPath[2]==='download'?'motion-export.mp4':null);
      return reply(res,{status:job.status,error:job.error,video:job.status==='done'?pathname+'/video':null,
        download:job.status==='done'?pathname+'/download':null});
    }
    reply(res,{error:'未找到该页面。'},404);
  }catch(error){reply(res,{error:error.message},400);}
}).listen(port,host,()=>console.log(`个人动效库 ${origin}`));
