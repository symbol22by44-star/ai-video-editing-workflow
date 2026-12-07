import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {after, before, test} from 'node:test';
import {AGENCY_DIRECTORY, createAgency} from '../examples/agency.mjs';
import {FINAL_AXES, findTrack, planDigest, readJson, validatePlan, WORKSPACE, writeJson} from '../contract.mjs';
import {loadProject, releaseBlockers, reviewPlan, saveRevision} from '../project.mjs';
import {recordCritique} from '../qc.mjs';
import {makeDirectorServer} from '../server.mjs';
import {approveVisuals} from '../visual-approval.mjs';
import {renderMaster} from '../render.mjs';

let root;
let fixture;
let server;
let base;
let token;

before(async () => {
  root = fs.mkdtempSync(path.join(WORKSPACE, '.cache/director-tests-'));
  fixture = createAgency(path.join(root, 'project'));
  server = makeDirectorServer(fixture.directory);
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  token = (await (await fetch(`${base}/api/state`)).json()).token;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
});

const post = (route, data, auth = true) => fetch(`${base}${route}`, {method: 'POST', headers: {'Content-Type': 'application/json',
  ...(auth ? {Origin: base, 'X-Director-Session': token} : {})}, body: JSON.stringify(data)});

test('real project maps 49 captions and the independent 50-frame voice gap across a fourteen-track timeline', () => {
  const {directory, plan, registry} = fixture;
  assert.deepEqual(validatePlan(plan, {registry, directory}), []);
  assert.equal(plan.timeline.duration_frames, 1899);
  assert.equal(plan.shots.length, 12);
  assert.equal(plan.chapters.length, 3);
  assert.equal(plan.tracks.length, 14);
  assert.equal(plan.time_mapping.subtitles.length, 49);
  const gap = findTrack(plan, 'voice_gaps')[0];
  assert.deepEqual([gap.start_frame, gap.end_frame], [1213, 1263]);
  const derived = readJson(path.join(directory, 'execution-plan.json'));
  assert.deepEqual(derived.stages.map(({id}) => id), ['music_skeleton', 'text_emphasis', 'motion_design', 'broll_selection', 'fine_sound_mix']);
  assert.equal(readJson(path.join(directory, 'motion-decisions.json')).shots.length, 12);
  assert.equal(planDigest(plan), derived.plan_digest);
});

test('schema and referential checks catch skipped, displaced and stale packaging decisions', () => {
  const bad = structuredClone(fixture.plan);
  delete bad.shots[2].decisions.motion;
  assert.match(validatePlan(bad).join(' '), /motion/);
  const shifted = structuredClone(fixture.plan);
  findTrack(shifted, 'voice_gaps')[0].start_frame++;
  findTrack(shifted, 'remotion')[0].end_frame += 1900;
  assert.match(validatePlan(shifted).join(' '), /留白事件.+映射|帧区间错误/);
  const missing = structuredClone(fixture.plan);
  missing.assets[0].revision = 'older';
  assert.match(validatePlan(missing, {registry: fixture.registry}).join(' '), /版本发生变化/);
  const outdated = structuredClone(fixture.plan);
  outdated.time_mapping.subtitles[36].target_end_ms -= 300;
  assert.match(validatePlan(outdated).join(' '), /锁轴映射偏移不符/);
});

test('real assets can seek locally and non-session writes are rejected', async () => {
  const rootPage = await fetch(`${base}/director-board.html`);
  assert.equal(rootPage.status, 200);
  assert.match(await rootPage.text(), /导演时间轴/);
  const media = await fetch(`${base}/media/media.baseline/preview`, {headers: {Range: 'bytes=0-31'}});
  assert.equal(media.status, 206);
  assert.equal((await media.arrayBuffer()).byteLength, 32);
  assert.equal((await post('/api/review', {decision: 'approve'}, false)).status, 403);
});

test('live edit, review, frozen snapshot and approval invalidation behave consistently', async () => {
  const target = structuredClone(loadProject(fixture.directory).plan);
  const outdated = structuredClone(target);
  findTrack(outdated, 'bgm')[0].start_frame++;
  assert.throws(() => saveRevision(fixture.directory, outdated, {revision: target.revision, by: 'fixture'}), /已锁定时间轴/);
  target.shots[2].review = {status: 'accepted', score: 9, comment: '测试夹具的评分写入依据'};
  let response = await post('/api/plan', {revision: target.revision, plan: target, by: 'fixture'});
  assert.equal(response.status, 200);
  const revision = (await response.json()).plan.revision;
  response = await post('/api/plan', {revision: revision - 1, plan: target, by: 'fixture'});
  assert.equal(response.status, 409);
  response = await post('/api/review', {revision, decision: 'return', by: 'fixture', note: '隔离测试的退回'});
  assert.equal((await response.json()).plan.approval.status, 'changes_requested');
  response = await post('/api/review', {revision, decision: 'approve', by: 'fixture', note: '隔离测试专用，不代表用户审批'});
  assert.equal(response.status, 200);
  const submitted = (await response.json()).plan;
  assert.equal(submitted.approval.digest, planDigest(submitted));
  const frozen = fs.readdirSync(path.join(fixture.directory, 'revisions')).find((file) => file.startsWith('approved-'));
  assert.ok(frozen);
  submitted.shots[0].screen += '修改测试';
  assert.match(validatePlan(submitted).join(' '), /内容摘要/);
  const updated = saveRevision(fixture.directory, submitted, {revision, by: 'fixture'});
  assert.equal(updated.approval.status, 'draft');
  assert.equal(updated.revision, revision + 1);
});

test('project-specific proof can be approved in isolation without promoting catalog entries', () => {
  const project = loadProject(fixture.directory);
  assert.ok(releaseBlockers(project, {forRender: true}).some((error) => error.includes('等待人工审批')));
  const blocked = path.join(root, 'not-produced');
  assert.throws(() => renderMaster(project, blocked), /等待人工审批/);
  assert.equal(fs.existsSync(blocked), false);
  const proof = readJson(path.join(AGENCY_DIRECTORY, 'previews/manifest.json'));
  writeJson(path.join(fixture.directory, 'previews/manifest.json'), proof);
  const plan = reviewPlan(fixture.directory, {revision: project.plan.revision, decision: 'approve', by: 'fixture', note: '隔离测试专用，不代表用户审批'});
  const approved = {...project, plan};
  assert.ok(releaseBlockers(approved, {forRender: true}).some((error) => error.includes('动效组件审核')));
  approveVisuals(approved, {by: 'fixture', note: '仅测试签名和状态机', ids: ['RM-FEE', 'HF-CHAPTER', 'RM-PROMO']});
  assert.deepEqual(releaseBlockers(approved, {forRender: true}), []);
  assert.ok(releaseBlockers(approved, {publicUse: true}).some((error) => error.includes('公开使用授权')));
  assert.equal(approved.registry.entries.find(({id}) => id === 'remotion.director.fees').review.status, 'pending');
});

test('critique rejects unsupported ratings and preserves the three-round stop', () => {
  const project = loadProject(fixture.directory);
  const scores = Object.keys(FINAL_AXES).map((id) => ({id, score: null, evidence: '', fix: ''}));
  const round = {round: 3, scope: 'render', plan_digest: planDigest(project.plan), scores, issues: []};
  writeJson(path.join(project.directory, 'critique.json'), {rounds: [round]});
  scores[0] = {id: 'hook', score: 7, evidence: '仅测试输入', fix: '将角色动作提前'};
  assert.throws(() => recordCritique(project, {round: 3, scores, issues: [], by: 'fixture'}), /未解决问题/);
  const problem = {id: 'test-hook', axis: 'hook', category: '开头', severity: 'review', evidence: '仅测试输入',
    start_frame: 0, end_frame: 12, instruction: '将角色动作提前', responsible_skill: 'Motion Design', status: 'open'};
  assert.equal(recordCritique(project, {round: 3, scores, issues: [problem], by: 'fixture'}).status, 'human_review_required');
});
