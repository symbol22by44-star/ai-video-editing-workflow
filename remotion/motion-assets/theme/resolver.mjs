import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {roles, steadyNames} from '../web/keyframes.js';

export const themeFolder = path.dirname(fileURLToPath(import.meta.url));
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/);
const name = z.string().trim().min(1).max(60);
const hex = z.string().regex(/^#[\da-f]{6}$/i);
const font = z.string().trim().min(1).max(90).regex(/^[\p{L}\p{N} _,"'-]+$/u);
const range = (min, max) => z.number().min(min).max(max);
const easing = z.union([
  z.enum(['editorial','smooth','snappy','directed']),
  z.strictObject({mode:z.literal('directed'),
    ...Object.fromEntries(Object.keys(roles).map(key=>[key,z.enum(steadyNames).optional()]))}),
]);
export const ratios = {'3:4':[1080,1440], '9:16':[1080,1920], '16:9':[1920,1080]};
const ratio = z.enum(Object.keys(ratios));
const kinds = ['styles','clients','projects'];
const tokenGroups = {
  color:z.strictObject({background:hex, surface:hex, text:hex, muted:hex, accent:hex, onAccent:hex, line:hex}),
  font:z.strictObject({heading:font, body:font, mono:font}),
  layout:z.strictObject({titleScale:range(.8,1.2), density:range(.8,1.2), letterSpacing:range(-.08,.12)}),
  shape:z.strictObject({radius:range(0,40), border:range(0,4)}),
  material:z.strictObject({finish:z.enum(['matte','paper','glass','metal']), grain:range(0,.16)}),
  light:z.strictObject({glow:range(0,1), shadow:range(0,.8)}),
  camera:z.strictObject({perspective:range(650,2400), tilt:range(14,44), yaw:range(-26,12), depth:range(60,155)}),
  motion:z.strictObject({speed:range(.65,1.6), easing, enter:range(.35,1.9), hold:range(.7,6), exit:range(.2,1)}),
  mood:z.strictObject({tone:z.enum(['steady','calm','urgent','reflective']), intensity:range(0,1)}),
  brand:z.strictObject({mark:z.string().trim().max(18),logo:z.string().regex(/^(?:[a-zA-Z0-9_-]{1,60}\.(?:png|jpe?g|webp))?$/i)}),
  frame:z.strictObject({ratio, safeX:range(.04,.16), safeTop:range(.045,.14), safeBottom:range(.045,.2)}),
};
const fullTokens = z.strictObject(tokenGroups);
const partial = z.strictObject(Object.fromEntries(Object.entries(tokenGroups).map(([key, schema]) => [key,schema.partial()]))).partial();
const tokenPaths = Object.entries(tokenGroups).flatMap(([group,schema]) => Object.keys(schema.shape).map(key => `${group}.${key}`));
const scope = z.enum([...Object.keys(tokenGroups), ...tokenPaths]);
const base = {id,name,tokens:partial};
const schemas = {
  styles:z.strictObject(base),
  clients:z.strictObject({...base,style:id,locks:z.array(scope),projectPaths:z.array(scope)}),
  projects:z.strictObject({...base,client:id.nullable(),style:id.optional()}),
};
const selection = z.strictObject({client:id.optional(),style:id.optional(),project:id.optional(),tone:tokenGroups.mood.shape.tone.optional(),edits:partial.optional()});
export const fonts = ['Microsoft YaHei','Segoe UI','DengXian','SimSun','Georgia','Bahnschrift','Consolas','Arial'];
export const tones = {steady:{},calm:{motion:{speed:.82},mood:{intensity:.32}},
  urgent:{motion:{speed:1.28},mood:{intensity:.83}},reflective:{motion:{speed:.74},mood:{intensity:.25}}};

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function merge(lower, upper) {
  return Object.fromEntries([...new Set([...Object.keys(lower), ...Object.keys(upper)])].map(key => [key,
    Object.hasOwn(upper,key) ? object(lower[key]) && object(upper[key]) ? merge(lower[key],upper[key]) : upper[key] : lower[key],
  ]));
}

const matches = (scope, key) => scope === key || key.startsWith(`${scope}.`);
const leaves = tokens => Object.entries(tokens).flatMap(([group,fields]) => Object.keys(fields).map(key => `${group}.${key}`));
const read = filename => JSON.parse(fs.readFileSync(filename,'utf8').replace(/^\uFEFF/,''));
const dedicatedPath=(root,key)=>path.join(root,'brands',key,'brand.json');
function profilePath(root,kind,key) {
  const dedicated=dedicatedPath(root,key);
  if(kind==='clients'&&fs.existsSync(dedicated))return dedicated;
  return path.join(root,kind,`${key}.json`);
}
function profile(root, kind, key) {
  const file = profilePath(root,kind,id.parse(key));
  if (!fs.existsSync(file)) throw new Error(`找不到配置 ${kind}/${key}。`);
  const data=read(file);
  const row = schemas[kind].parse(file===dedicatedPath(root,key)?data.profile:data);
  if (row.id !== key) throw new Error(`配置编号与文件名不一致 ${kind}/${key}。`);
  if (kind==='clients')validateLocks(row);
  return row;
}

function validateLocks(client) {
  const explicit=leaves(client.tokens);
  for(const lock of client.locks){
    if(tokenPaths.some(key=>matches(lock,key)&&!explicit.includes(key)))
      throw new Error(`锁定项必须有明确的品牌值 ${lock}。`);
  }
}

function logoSource(root,logo) {
  if(!logo)return null;
  const rootDir=fs.realpathSync(root);
  const folder=path.join(rootDir,'logos');
  const candidate=path.join(folder,logo);
  if(!fs.existsSync(candidate))throw new Error(`在 theme/logos 找不到品牌图片 ${logo}。`);
  const file=fs.realpathSync(candidate);
  const stat=fs.statSync(file);
  if(path.dirname(file)!==folder||!stat.isFile()||stat.size>512000)throw new Error('品牌图片需要放在 theme/logos，且小于 500 KB。');
  const extension=path.extname(logo).slice(1).toLowerCase().replace(/^jpg$/,'jpeg');
  return `data:image/${extension};base64,${fs.readFileSync(file).toString('base64')}`;
}

function enforce(tokens, client, label) {
  if (!client) return tokens;
  for (const key of leaves(tokens)) {
    if (client.locks.some(lock => matches(lock,key))) throw new Error(`${label}试图覆盖品牌锁定项 ${key}。`);
    if (!client.projectPaths.some(allowed => matches(allowed,key))) throw new Error(`品牌未开放${label}调整 ${key}。`);
  }
  return tokens;
}

export function resolveTheme(input = {}, {root = themeFolder, ratio: contentRatio} = {}) {
  const context = selection.parse(input);
  const project = context.project && profile(root,'projects',context.project);
  const clientId = context.client ?? project?.client;
  if (project?.client && project.client !== clientId) throw new Error('视频项目属于另一个客户。');
  const client = clientId && profile(root,'clients',clientId);
  const clientFile=client&&profilePath(root,'clients',client.id);
  const clientReview=client&&clientFile===dedicatedPath(root,client.id)?read(clientFile).review:null;
  const style = profile(root,'styles',context.style ?? project?.style ?? client?.style ?? 'documentary');
  const defaults = fullTokens.parse(read(path.join(root,'system.json')));
  let tokens = merge(defaults,style.tokens);
  if (client) tokens = merge(tokens,client.tokens);
  if (project) tokens = merge(tokens,enforce(project.tokens,client,'项目'));
  if (context.tone) tokens = merge(tokens,enforce(merge(tones[context.tone],{mood:{tone:context.tone}}),client,'基调'));
  if (context.edits) tokens = merge(tokens,enforce(context.edits,client,'临时项目'));
  if (contentRatio !== undefined && contentRatio !== tokens.frame.ratio) {
    const frame = {frame:{ratio:ratio.parse(contentRatio)}};
    tokens = merge(tokens,enforce(frame,client,'单次动效'));
  }
  const logoData=logoSource(root,tokens.brand.logo);
  return {style:style.id,client:client?.id ?? null,project:project?.id ?? null,tokens:fullTokens.parse(tokens),logoData,locks:client?.locks ?? [],
    projectPaths:client?.projectPaths ?? null,...(clientReview&&{clientReview})};
}

export function themeCatalog(root = themeFolder) {
  const brands=path.join(root,'brands');
  const branded=fs.existsSync(brands)?fs.readdirSync(brands,{withFileTypes:true})
    .filter(item=>item.isDirectory()&&id.safeParse(item.name).success&&fs.existsSync(path.join(brands,item.name,'brand.json')))
    .map(item=>item.name):[];
  return Object.fromEntries(kinds.map(kind=>{
    const names=fs.readdirSync(path.join(root,kind)).filter(file=>file.endsWith('.json')).map(file=>file.slice(0,-5));
    if(kind==='clients')names.push(...branded);
    return [kind,[...new Set(names)].sort().map(name=>profile(root,kind,name))];
  }));
}

export function saveProfile(kind, input, root = themeFolder) {
  if (!kinds.includes(kind)) throw new Error('未知的配置类别。');
  const row = schemas[kind].parse(input);
  logoSource(root,row.tokens.brand?.logo);
  if (kind === 'clients') {
    profile(root,'styles',row.style);
    validateLocks(row);
    for (const project of themeCatalog(root).projects.filter(item => item.client === row.id))
      enforce(project.tokens,row,`已保存项目 ${project.id} 的`);
  }
  if (kind === 'projects') {
    if (row.style) profile(root,'styles',row.style);
    enforce(row.tokens,row.client && profile(root,'clients',row.client),'项目');
  }
  const file = profilePath(root,kind,row.id);
  const temp = `${file}.${randomUUID()}.tmp`;
  const data=file===dedicatedPath(root,row.id)?{...read(file),profile:row}:row;
  fs.writeFileSync(temp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  fs.renameSync(temp,file);
  return row;
}
