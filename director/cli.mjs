import fs from 'node:fs';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {assertPlan, readJson, sha256, WORKSPACE, writeJson} from './contract.mjs';
import {AGENCY_DIRECTORY, createAgency} from './examples/agency.mjs';
import {exportDerived, loadProject, PLAN_FILE, releaseBlockers, reviewPlan, saveRevision} from './project.mjs';
import {buildPreviews} from './preview.mjs';
import {recordCritique, repairHeadroom, runQuality} from './qc.mjs';
import {nativePresets, writeRegistry} from './registry.mjs';
import {matchNativePresets} from './native-presets.mjs';
import {renderMaster} from './render.mjs';
import {exportBoard, makeDirectorServer} from './server.mjs';
import {approveVisuals} from './visual-approval.mjs';

const help = `视频导演台 V2.0
  node director/cli.mjs serve [--project 目录] [--open]
  node director/cli.mjs example --project 新目录
  node director/cli.mjs init --project 新目录 --input 计划 --assets 资产表 --spec 规格
  node director/cli.mjs validate [--production] [--public]
  node director/cli.mjs compile
  node director/cli.mjs presets [--input 选型请求.json] [--out 选型结果.json]
  node director/cli.mjs motion-plan --srt 字幕 --duration 秒数 --out 目录 [--emphasis 字效位点] [--brief 执行要求] [--render]
  node director/cli.mjs board
  node director/cli.mjs import --input 计划 --by 修改人 --note 修改理由
  node director/cli.mjs preview --ids RM-FEE,RM-PROMO
  node director/cli.mjs review --decision approve|return --by 审核人 --note 真实审核依据
  node director/cli.mjs approve-visuals --ids 事件ID --by 审核人 --note 真实审核依据
  node director/cli.mjs render --out 新目录
  node director/cli.mjs qc --film 成片路径 [--baseline] [--execution 执行记录]
  node director/cli.mjs critique --input 审片记录
  node director/cli.mjs repair-headroom --film 成片 --out 新MP4
`;
const motionArguments = ['srt', 'duration', 'fps', 'brief', 'emphasis'];
const argumentSpec = Object.fromEntries(['project', 'input', 'assets', 'spec', 'ids', 'decision', 'by', 'note', 'film', 'out', 'port', 'execution', ...motionArguments]
  .map((key) => [key, {type: 'string'}]));
for (const key of ['production', 'public', 'open', 'baseline', 'render', 'help']) argumentSpec[key] = {type: 'boolean'};

function outputJson(content) {process.stdout.write(JSON.stringify(content, null, 2) + '\n');}

function copyNewProject(directory, values) {
  if (fs.existsSync(directory)) throw new Error('项目目录已存在');
  const base = readJson(values.input);
  const registry = readJson(values.assets);
  const spec = fs.readFileSync(values.spec);
  const plan = {...base, revision: 1, design_spec: {path: 'design-spec.md', sha256: sha256(spec)}, approval: {status: 'draft'},
    revision_history: [{revision: 1, action: 'create', by: values.by ?? 'Video Director', at: new Date().toISOString(), note: '导入导演规划初稿'}]};
  assertPlan(plan, {registry});
  fs.mkdirSync(path.dirname(directory), {recursive: true});
  fs.mkdirSync(directory);
  fs.writeFileSync(path.join(directory, 'design-spec.md'), spec, {flag: 'wx'});
  writeRegistry(directory, registry);
  writeJson(path.join(directory, PLAN_FILE), plan, true);
  exportDerived({directory, plan, registry});
  return directory;
}

function openBrowser(url) {
  const choices = process.platform === 'win32' ? ['explorer.exe', [url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const browser = spawn(choices[0], choices[1], {stdio: 'ignore', detached: true, windowsHide: true});
  browser.on('error', () => process.stdout.write(`请在浏览器打开 ${url}\n`));
  browser.unref();
}

function serve(directory, options) {
  const port = Number(options.port ?? 48760);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口需是 0–65535 的整数');
  const server = makeDirectorServer(directory);
  server.on('error', (error) => {process.stderr.write(error.message + '\n'); process.exitCode = 1;});
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}/director-board.html`;
    process.stdout.write(`导演台 ${url}\n项目 ${directory}\n`);
    if (options.open) openBrowser(url);
  });
}

async function main() {
  const {values, positionals} = parseArgs({allowPositionals: true, options: argumentSpec});
  const [action] = positionals;
  const directory = path.resolve(values.project ?? AGENCY_DIRECTORY);
  if (!action || values.help) {process.stdout.write(help); return;}
  if (action === 'example') {process.stdout.write(createAgency(directory).directory + '\n'); return;}
  if (action === 'init') {process.stdout.write(copyNewProject(directory, values) + '\n'); return;}
  if (action === 'serve') {serve(directory, values); return;}
  if (action === 'presets') {
    const entries = nativePresets();
    const request = values.input ? readJson(values.input) : null;
    const output = request ? matchNativePresets(entries, request.requests, request) : entries;
    if (values.out) writeJson(path.resolve(values.out), output);
    else outputJson(output);
    return;
  }
  if (action === 'motion-plan') {
    const args = [...motionArguments, 'out'].filter((key) => values[key] !== undefined)
      .flatMap((key) => [`--${key}`, values[key]]);
    if (values.render) args.push('--render');
    const command = spawnSync(process.env.DIRECTOR_PYTHON ?? 'python',
      ['-B', '-X', 'utf8', path.join(WORKSPACE, 'director/motion_packaging.py'), ...args], {stdio: 'inherit', windowsHide: true});
    if (command.error) throw command.error;
    process.exitCode = command.status ?? 1;
    return;
  }
  const project = loadProject(directory);
  const {plan} = project;
  const resolveIn = (location) => path.resolve(directory, location);
  const reviewArgs = {revision: plan.revision, by: values.by, note: values.note};
  if (action === 'validate') {
    const blockers = releaseBlockers(project, {publicUse: values.public, forRender: values.production});
    outputJson({format: 'valid', revision: plan.revision, shots: plan.shots.length, output_frames: plan.timeline.duration_frames,
      tracks: plan.tracks.length, approval: plan.approval.status, blockers});
    if ((values.production || values.public) && blockers.length) process.exitCode = 1;
  } else if (action === 'compile') outputJson({execution: exportDerived(project).mode, directory});
  else if (action === 'board') process.stdout.write(exportBoard(directory) + '\n');
  else if (action === 'import') {
    const saved = saveRevision(directory, readJson(values.input), reviewArgs);
    exportDerived({...project, plan: saved});
    process.stdout.write(exportBoard(directory) + '\n');
  } else if (action === 'preview') {
    buildPreviews(project, (values.ids ?? '').split(',').filter(Boolean));
    process.stdout.write(exportBoard(directory) + '\n');
  } else if (action === 'review') {
    outputJson(reviewPlan(directory, {...reviewArgs, decision: values.decision}).approval);
    exportBoard(directory);
  } else if (action === 'approve-visuals') {
    outputJson(approveVisuals(project, {...reviewArgs, ids: (values.ids ?? '').split(',').filter(Boolean)}));
    exportBoard(directory);
  } else if (action === 'qc') {
    const execution = values.execution ? readJson(values.execution) : null;
    if (!values.film) throw new Error('请用 --film 指向实际导出文件');
    if (!values.baseline && plan.approval.status !== 'approved') throw new Error('对照旧版请选择 --baseline。正式质检使用已审批方案。');
    const inspected = runQuality(project, values.film, {scope: values.baseline ? 'baseline' : 'render', execution});
    outputJson({qc: inspected.output, status: inspected.conclusion.status});
    exportBoard(directory);
  } else if (action === 'critique') {
    outputJson(recordCritique(project, readJson(values.input)));
    exportBoard(directory);
  } else if (action === 'render') {
    const destination = resolveIn(values.out ?? `renders/V${plan.revision}`);
    const result = renderMaster(project, destination);
    const qc = runQuality(project, result.video, {execution: result});
    outputJson({...result, qc: qc.output});
    exportBoard(directory);
  } else if (action === 'repair-headroom') {
    if (plan.approval.status !== 'approved') throw new Error('自动返修仅作用于已审阅方案的渲染记录');
    if (!values.film || !values.out) throw new Error('请指定输入成片和新输出文件');
    outputJson(repairHeadroom(project, values.film, resolveIn(values.out)).conclusion);
    exportBoard(directory);
  } else throw new Error(`未知操作 ${action}\n${help}`);
}

main().catch((error) => {process.stderr.write(error.message + '\n'); process.exitCode = 1;});
