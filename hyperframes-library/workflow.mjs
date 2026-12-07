import {spawnSync} from "node:child_process";
import {createHash, randomUUID} from "node:crypto";
import {
  closeSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {delimiter, dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";
import {analyze, classify, dependencyManifests, fetchOfficial, identify, requireSlug, resolveOfficial} from "./registry.mjs";

const library = dirname(fileURLToPath(import.meta.url));
const workspace = dirname(library);
const root = resolve(process.env.HF_LIBRARY_ROOT ?? library);
const catalogFile = join(root, "catalog.json");
const editorialFile = join(library, "editorial-notes.json");
const launcher = resolve(library, "hyperframes-skill/scripts/plugin-cli.mjs");
const cliVersion = "0.10.0";
const editor = workspace;
const ffmpegBin = resolve(editor, ".tools/ffmpeg-9.1-essentials_build/bin");
const browser = resolve(editor, "remotion/node_modules/.remotion/chrome-headless-shell/win64/chrome-headless-shell-win64/chrome-headless-shell.exe");
const npm = resolve(editor, ".tools/package/bin/npm-cli.js");
const env = {
  ...process.env,
  PATH: existsSync(ffmpegBin) ? ffmpegBin + delimiter + process.env.PATH : process.env.PATH,
  ...(existsSync(npm) && !process.env.npm_execpath ? {npm_execpath: npm} : {}),
  ...(existsSync(browser) && !process.env.HYPERFRAMES_BROWSER_PATH ? {HYPERFRAMES_BROWSER_PATH: browser} : {}),
  npm_config_cache: process.env.npm_config_cache ?? join(tmpdir(), "hyperframes-npm-cache"),
  HYPERFRAMES_CACHE_DIR: process.env.HYPERFRAMES_CACHE_DIR ?? join(library, ".cache"),
  HYPERFRAMES_NO_TELEMETRY: "1",
  HYPERFRAMES_NO_UPDATE_CHECK: "1",
};

const readJson = file => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
const rel = path => relative(root, path).split(sep).join("/");
const sha = value => createHash("sha256").update(value).digest("hex");
const seenAt = () => new Date().toISOString();

function child(parent, path) {
  const target = resolve(parent, path);
  const relation = relative(parent, target);
  if (!relation || relation === ".." || relation.startsWith(".." + sep) || isAbsolute(relation)) {
    throw new Error(`目录外路径 ${path}`);
  }
  return target;
}

function tree(dir) {
  return readdirSync(dir, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tree(path);
    if (!entry.isFile()) throw new Error(`不支持的文件类型 ${path}`);
    return [path];
  });
}

function digest(dir) {
  const hashes = tree(dir).map(file => [relative(dir, file).split(sep).join("/"), sha(readFileSync(file))]);
  return sha(JSON.stringify(hashes));
}

function inspectSource(original, manifest) {
  return analyze(manifest, tree(original).map(file => ({
    path: relative(original, file).split(sep).join("/"),
    contents: /\.(html|css|js|mjs)$/i.test(file) ? readFileSync(file, "utf8") : "",
  })));
}

function editorial(id, revision) {
  const notes = readJson(editorialFile);
  return revision === notes.sourceCommit ? notes.components[id] : undefined;
}

function refreshMetadata(asset) {
  const original = child(root, asset.source.path);
  if (digest(original) !== asset.source.sha256) throw new Error("官方源码快照完整性校验失败。");
  const manifest = readJson(join(original, "registry-item.json"));
  const report = inspectSource(original, manifest);
  const notes = editorial(asset.id, asset.revision);
  const sourceFiles = tree(original);
  const fontLicenses = sourceFiles.filter(path => /[/\\][^/\\]*OFL[^/\\]*\.txt$/i.test(path)).map(rel);
  return updateCatalog(catalog => {
    const item = catalog.components.find(item => item.id === asset.id && item.revision === asset.revision);
    if (notes) {
      item.category = notes.category;
      item.suitableFor = notes.suitableFor;
    }
    item.parameters = {...report, editorialNotes: notes?.notes ?? []};
    item.dependencies.externalUrls = report.externalUrls;
    item.license.bundledFontLicenses = fontLicenses;
    if (item.preview.status === "ready") {
      const project = dirname(child(root, item.preview.composition));
      item.dependencies.previewRuntime = readJson(join(project, "preview-host.json")).runtime;
    }
    return {id: asset.id, category: item.category, parameterCount: report.official.length};
  });
}

function updateCatalog(edit) {
  const lock = join(root, ".catalog.lock");
  const wait = new Int32Array(new SharedArrayBuffer(4));
  let fd;
  for (let attempt = 0; ; attempt++) {
    try {
      fd = openSync(lock, "wx");
      break;
    } catch (error) {
      if (error.code !== "EEXIST" || attempt >= 40) throw error;
      Atomics.wait(wait, 0, 0, 50);
    }
  }
  const temp = join(root, `.catalog-${randomUUID()}.json`);
  try {
    const catalog = readJson(catalogFile);
    const result = edit(catalog);
    writeJson(temp, catalog);
    renameSync(temp, catalogFile);
    return result;
  } finally {
    closeSync(fd);
    unlinkSync(lock);
    if (existsSync(temp)) unlinkSync(temp);
  }
}

const list = () => readJson(catalogFile).components;
const get = (id, revision) => {
  const asset = list().find(item => item.id === id && (!revision || item.revision === revision));
  if (!asset) throw new Error(`找不到资产 ${id}${revision ? " " + revision : ""}。`);
  return asset;
};

function command(logDir, name, executable, args, cwd = root) {
  const result = spawnSync(executable, args, {cwd, env, encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024});
  const file = join(logDir, `${name}.log`);
  writeFileSync(file, [
    JSON.stringify({executable, args, cwd, exitCode: result.status, signal: result.signal, error: result.error?.message}),
    result.stdout,
    result.stderr,
  ].filter(Boolean).join("\n"));
  if (result.error || result.status !== 0) {
    const reason = (result.stderr || result.stdout || "").trim().replace(/\x1b\[[0-9;]*m/g, "").split(/\r?\n/).slice(-12).join("\n");
    throw new Error(`${name} 失败（${result.error?.message ?? result.signal ?? "exit " + result.status}）。 ${reason}\n${rel(file)}`);
  }
  return result.stdout;
}

function hyperframes(log, stage, args, cwd = root) {
  return command(log, stage, process.execPath, [launcher, "--cli-version", cliVersion, ...args], cwd);
}

function probe(log, name, file) {
  const result = JSON.parse(command(log, name, "ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries",
    "stream=codec_name,pix_fmt,width,height,nb_frames,avg_frame_rate:format=duration", "-of", "json", file,
  ]));
  const stream = result.streams[0];
  const durationSeconds = Number(result.format?.duration);
  if (!stream?.width || !stream.height || !(durationSeconds > 0)) {
    throw new Error(`视频无有效画面流或时长。 ${file}`);
  }
  return {...stream, durationSeconds};
}

function projectConfig(registryUrl) {
  return {
    $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
    registry: registryUrl,
    paths: {blocks: "compositions", components: "compositions/components", assets: "assets"},
  };
}

const runtimeUrl = /^https:\/\/(?:cdn\.jsdelivr\.net\/npm\/|unpkg\.com\/)((?:gsap|three|clipper-lib)@\d+\.\d+\.\d+)\/([a-zA-Z0-9_./-]+\.js)$/;
const threeAddons = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(three@\d+\.\d+\.\d+)\/examples\/jsm\/$/;

async function localizeRuntime(project) {
  const copies = new Map();
  const requests = new Map();
  function download(url) {
    if (requests.has(url)) return requests.get(url);
    const match = runtimeUrl.exec(url);
    if (!match) throw new Error(`依赖不符合固定运行时路径。 ${url}`);
    const path = `_runtime/${match[1]}/${match[2]}`;
    const target = child(project, path);
    const task = fetchOfficial(url).then(bytes => {
      mkdirSync(dirname(target), {recursive: true});
      writeFileSync(target, bytes);
      copies.set(url, {url, path, sha256: sha(bytes)});
      return bytes.toString("utf8");
    });
    requests.set(url, task);
    return task;
  }
  for (const file of tree(project).filter(path => path.endsWith(".html"))) {
    let html = readFileSync(file, "utf8");
    const initial = html;
    const scripts = [...html.matchAll(/(<script\b[^>]*?\ssrc\s*=\s*)(["'])(https:\/\/[^"'\s]+)\2/gi)];
    for (const [matched, prefix, quote, url] of scripts) {
      if (!runtimeUrl.test(url)) continue;
      await download(url);
      html = html.replace(matched, prefix + quote + "/" + copies.get(url).path + quote);
    }
    const importMap = /(<script\b[^>]*\btype=["']importmap["'][^>]*>)([\s\S]*?)(<\/script>)/i.exec(html);
    if (importMap) {
      const map = JSON.parse(importMap[2]);
      const pending = new Set();
      for (const [key, url] of Object.entries(map.imports ?? {})) {
        const rule = threeAddons.exec(url);
        if (rule) {
          for (const [, name] of html.matchAll(/\bfrom\s*["'](three\/addons\/[^"']+\.js)["']/g)) {
            pending.add(new URL(name.slice(key.length), url).href);
          }
          map.imports[key] = `/_runtime/${rule[1]}/examples/jsm/`;
        } else if (runtimeUrl.test(url)) {
          await download(url);
          pending.add(url);
          map.imports[key] = "/" + copies.get(url).path;
        }
      }
      for (const url of pending) {
        const source = await download(url);
        for (const [, specifier] of source.matchAll(/\b(?:from\s*|import\s+|import\s*\(\s*)["'](\.{1,2}\/[^"']+\.js)["']/g)) {
          pending.add(new URL(specifier, url).href);
        }
      }
      html = html.replace(importMap[0], importMap[1] + JSON.stringify(map) + importMap[3]);
    }
    if (html !== initial) writeFileSync(file, html);
  }
  return [...copies.values()];
}

async function buildProject(asset, project, host) {
  const original = child(root, asset.source.path);
  if (digest(original) !== asset.source.sha256) throw new Error("官方源码快照完整性校验失败。");
  cpSync(original, project, {recursive: true, force: false, errorOnExist: true});
  const index = join(project, "index.html");
  const adaptations = [];
  if (host) {
    copyFileSync(resolve(host), index);
  } else if (asset.kind === "component") {
    const demoUrl = `${asset.source.registryUrl}/components/${asset.id}/demo.html`;
    const demo = await fetchOfficial(demoUrl, true);
    if (!demo) throw new Error(`官方组件未提供 demo.html。请提供独立预览 HTML 后用 preview --preview-html 重试。 ${demoUrl}`);
    const manifest = readJson(join(original, "registry-item.json"));
    const entry = manifest.files.find(file => file.type === "hyperframes:snippet");
    let html = demo.toString("utf8");
    if (entry?.target) {
      html = html.replace(/(data-composition-src\s*=\s*)(["'])([^"']+)\2/g, (full, prefix, quote, path) =>
        path.replace(/^\.\//, "") === entry.path ? prefix + quote + entry.target + quote : full);
      adaptations.push("官方 Demo 指向 CLI 安装的子组件路径");
    }
    writeFileSync(index, html);
  } else if (!existsSync(index)) {
    const receipt = readJson(join(original, "install-receipt.json"));
    const manifest = readJson(join(original, "registry-item.json"));
    const entry = manifest.files.find(file => file.type === "hyperframes:composition");
    if (!entry) throw new Error("官方清单缺少 composition 入口。");
    const entryFile = child(project, entry.target ?? `compositions/${entry.path}`);
    const html = readFileSync(entryFile, "utf8");
    if (/<html[\s>]/i.test(html)) {
      const entryDir = dirname(entryFile);
      for (const file of manifest.files.filter(file => file.type === "hyperframes:asset" && file.target)) {
        const installed = child(project, file.target);
        if (!installed.startsWith(entryDir + sep)) continue;
        const runtimePath = child(project, relative(entryDir, installed));
        if (existsSync(runtimePath)) {
          if (!readFileSync(runtimePath).equals(readFileSync(installed))) throw new Error(`预览资源路径冲突 ${runtimePath}`);
          continue;
        }
        mkdirSync(dirname(runtimePath), {recursive: true});
        copyFileSync(installed, runtimePath);
        adaptations.push(relative(project, runtimePath).split(sep).join("/"));
      }
      // The CLI inserts a marker before the doctype, which its own linter misreads.
      const document = html.replace(/^\uFEFF?\s*<!-- hyperframes-registry-item:[^>]+-->\s*/i, "");
      if (document !== html) adaptations.push("移除独立预览入口的安装标记");
      writeFileSync(index, document);
    } else {
      const {width, height} = manifest.dimensions ?? {};
      if (!width || !height || !(manifest.duration > 0) || !receipt.snippet?.includes("data-composition-src")) {
        throw new Error("官方区块缺少可用的尺寸、时长或挂载片段。");
      }
      const snippet = receipt.snippet.replace(/<div\b([^>]*data-composition-src[^>]*)>/,
        (_, attrs) => `<div${attrs}${attrs.includes("data-start=") ? "" : ' data-start="0"'}${attrs.includes("data-track-index=") ? "" : ' data-track-index="0"'}>`);
      writeFileSync(index, `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body style="margin:0">
<div data-composition-id="preview-${asset.id}" data-width="${width}" data-height="${height}" data-start="0" data-duration="${manifest.duration}">${snippet}</div>
</body></html>\n`);
    }
  }
  const runtime = await localizeRuntime(project);
  writeJson(join(project, "preview-host.json"), {origin: host ? "local-host" : "official-default", adaptations, runtime});
}

async function preview(asset, args, log, setStage) {
  if (asset.review.status === "approved") throw new Error("该版本已审核。请另存新版本后再生成不同预览。");
  const versionDir = dirname(child(root, asset.source.path));
  const attempt = join(versionDir, "previews", randomUUID());
  const project = join(attempt, "composition");
  const video = join(attempt, "preview.mp4");
  const thumbnail = join(attempt, "thumbnail.png");
  const previousReview = JSON.stringify(asset.review);
  const previousPreview = JSON.stringify(asset.preview);
  let stage = "prepare-preview";
  try {
    setStage(stage);
    await buildProject(asset, project, args["preview-html"]);
    stage = "lint-preview";
    setStage(stage);
    const lintNotes = [];
    try {
      hyperframes(log, stage, ["lint", project, "--json"], project);
    } catch (error) {
      const report = readFileSync(join(log, "lint-preview.log"), "utf8");
      const output = report.slice(report.indexOf("\n") + 1);
      let problems;
      try {
        problems = JSON.parse(output).findings.filter(item => item.severity === "error");
      } catch {
        throw error;
      }
      // The pinned Clipper release has a general-purpose Miller–Rabin implementation.
      // Its random primality check is independent of portal geometry and animation.
      const vendorOnly = asset.id === "wireframe-portal-title" && problems.length === 1 &&
        problems[0].code === "non_deterministic_code" &&
        problems[0].file?.replaceAll("\\", "/").endsWith("/_runtime/clipper-lib@6.4.2/clipper.js") &&
        problems[0].line === 1687;
      if (!vendorOnly) throw new Error(problems.length
        ? `${problems.map(item => item.message).join(" ")}\n${rel(join(log, "lint-preview.log"))}`
        : error.message);
      lintNotes.push("CLI 扫描到原版 Clipper 的 Miller–Rabin 素性测试使用随机数，本动画使用的多边形几何和时间轴没有调用该测试。");
    }
    stage = "render-preview";
    setStage(stage);
    hyperframes(log, stage, ["render", project, "--workers=1", "--format=mp4", "--quality=draft", `--output=${video}`], project);
    stage = "verify-preview";
    setStage(stage);
    const media = probe(log, "probe-preview", video);
    command(log, "thumbnail", "ffmpeg", [
      "-nostdin", "-v", "error", "-ss", String(media.durationSeconds * 0.72), "-i", video,
      "-frames:v", "1", "-vf", "scale=640:-2:force_original_aspect_ratio=decrease", thumbnail,
    ]);
    if (!existsSync(thumbnail) || !readFileSync(thumbnail).subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) {
      throw new Error("缩略图生成失败或 PNG 无效。");
    }
    asset.preview = {
      status: "ready", composition: rel(join(project, "index.html")), video: rel(video), thumbnail: rel(thumbnail),
      projectSha256: digest(project), videoSha256: sha(readFileSync(video)), thumbnailSha256: sha(readFileSync(thumbnail)),
      media, lintNotes, logs: rel(log),
    };
    asset.dependencies.previewRuntime = readJson(join(project, "preview-host.json")).runtime;
  } catch (error) {
    asset.preview = {status: "failed", stage, reason: error.message, logs: rel(log)};
    throw error;
  } finally {
    asset.review = {status: "pending"};
    updateCatalog(catalog => {
      const index = catalog.components.findIndex(item => item.id === asset.id && item.revision === asset.revision);
      const current = catalog.components[index];
      if (JSON.stringify(current?.review) !== previousReview || JSON.stringify(current?.preview) !== previousPreview) {
        throw new Error("其他操作已经更新预览或审核状态，本次产物保留供排查。");
      }
      catalog.components[index] = {...current, preview: asset.preview, review: asset.review,
        dependencies: {...current.dependencies, previewRuntime: asset.dependencies.previewRuntime}};
    });
  }
  return asset;
}

async function install(input, args, log, setStage) {
  setStage("identify");
  const request = identify(input);
  const existing = list().find(item => item.id === request.id);
  if (!args["new-version"] && existing && (!request.kind || request.kind === existing.kind) &&
      (request.ref === "main" || request.ref === existing.source.commit)) {
    return {status: "already-present", id: request.id, revision: existing.revision, preview: existing.preview};
  }
  setStage("resolve-registry");
  const official = await resolveOfficial(request);
  const revision = official.commit;
  const duplicate = list().find(item => item.id === request.id && item.revision === revision);
  if (duplicate) return {status: "already-present", id: request.id, revision, preview: duplicate.preview};
  if (existing && !args["new-version"]) throw new Error("该 ID 已入库。确认要保留另一版本时请使用 --new-version。");
  const work = join(root, ".work");
  mkdirSync(work, {recursive: true});
  const snapshot = mkdtempSync(join(work, `${request.id}-`));
  writeJson(join(snapshot, "hyperframes.json"), projectConfig(official.registryUrl));
  setStage("download-official-cli");
  const receipt = JSON.parse(hyperframes(log, "add", ["add", request.id, `--dir=${snapshot}`, "--no-clipboard", "--json"], snapshot));
  if (!receipt.ok || receipt.name !== request.id || !Array.isArray(receipt.installed) || !receipt.installed.includes(request.id)) {
    throw new Error("官方 CLI 回执未确认单一组件安装完成。");
  }
  const expectedFile = file => child(snapshot, file.target ?? file.path);
  if (official.manifest.files.some(file => !existsSync(expectedFile(file)))) {
    throw new Error("官方 CLI 已返回，但组件清单所列的文件有缺失。");
  }
  setStage("record-source");
  const dependencies = await dependencyManifests(official, receipt.installed);
  const notes = editorial(request.id, revision);
  const parameters = {...inspectSource(snapshot, official.manifest), editorialNotes: notes?.notes ?? []};
  writeJson(join(snapshot, "registry-item.json"), official.manifest);
  writeJson(join(snapshot, "install-receipt.json"), receipt);
  writeJson(join(snapshot, "dependency-manifests.json"), dependencies);
  if (official.licenseText) writeFileSync(join(snapshot, "LICENSE-HyperFrames.txt"), official.licenseText);
  const versionDir = join(root, "components", request.id, revision);
  const original = join(versionDir, "original");
  mkdirSync(versionDir, {recursive: true});
  // rename refuses a populated destination. A failed registration leaves the snapshot intact to recover.
  if (existsSync(original)) throw new Error(`源码快照已存在但未登记。 ${rel(original)}`);
  renameSync(snapshot, original);
  const licenseId = official.licenseText?.toString("utf8").includes("Version 2.0, January 2004") ? "Apache-2.0" : null;
  const asset = {
    id: request.id, revision, name: official.manifest.title ?? request.id, kind: official.kind,
    category: args.category ?? notes?.category ?? classify(official.manifest), description: official.manifest.description ?? "",
    suitableFor: args["suitable-for"]?.length ? args["suitable-for"] : notes?.suitableFor ?? official.manifest.tags ?? [],
    source: {
      url: request.url, registryUrl: official.registryUrl, manifestUrl: official.manifestUrl,
      commit: revision, cliVersion, path: rel(original), sha256: digest(original), importedAt: seenAt(),
    },
    dependencies: {
      registry: dependencies.map(({manifest, url}) => ({id: manifest.name, url, type: manifest.type})),
      externalUrls: parameters.externalUrls, files: official.manifest.files,
    },
    license: {
      upstream: licenseId, declared: official.manifest.license ?? null,
      evidence: official.licenseText ? rel(join(original, "LICENSE-HyperFrames.txt")) : null,
      mediaAndExternal: "随附媒体、远程脚本、字体及模型按各自授权核对。",
      bundledFontLicenses: tree(original).filter(path => /[/\\][^/\\]*OFL[^/\\]*\.txt$/i.test(path)).map(rel),
    },
    parameters,
    preview: {status: "queued"},
    review: {status: "pending"},
  };
  updateCatalog(catalog => {
    if (catalog.components.some(item => item.id === asset.id && item.revision === revision)) {
      throw new Error("同一版本已经登记。");
    }
    catalog.components.unshift(asset);
  });
  return args["add-only"] ? asset : preview(asset, args, log, setStage);
}

function verifyReviewSnapshot(asset) {
  const {preview} = asset;
  if (preview.status !== "ready") throw new Error("需要先生成并核验预览 MP4 和缩略图。");
  const fingerprints = {
    sourceSha256: digest(child(root, asset.source.path)),
    projectSha256: digest(dirname(child(root, preview.composition))),
    videoSha256: sha(readFileSync(child(root, preview.video))),
    thumbnailSha256: sha(readFileSync(child(root, preview.thumbnail))),
  };
  if (fingerprints.sourceSha256 !== asset.source.sha256 ||
      fingerprints.projectSha256 !== preview.projectSha256 ||
      fingerprints.videoSha256 !== preview.videoSha256 ||
      fingerprints.thumbnailSha256 !== preview.thumbnailSha256) {
    throw new Error("源码、Composition 或预览已变化。请生成可重新审核的版本。");
  }
  return fingerprints;
}

function review(asset, options) {
  if (options.approve === options.reject || !options.reviewer?.trim() || !options.note?.trim()) {
    throw new Error("人工审核记录需要 --approve 或 --reject，并提供 --reviewer 和 --note。");
  }
  const fingerprints = options.approve ? verifyReviewSnapshot(asset) : undefined;
  return updateCatalog(catalog => {
    const item = catalog.components.find(item => item.id === asset.id && item.revision === asset.revision);
    if (JSON.stringify(item) !== JSON.stringify(asset)) throw new Error("记录已更新，请重新审核。");
    item.review = {
      status: options.approve ? "approved" : "rejected", reviewer: options.reviewer.trim(),
      note: options.note.trim(), at: seenAt(), fingerprints,
    };
    return {id: item.id, revision: item.revision, review: item.review};
  });
}

function exportApproved(asset, log, setStage) {
  setStage("approval-gate");
  const requireApproval = current => {
    if (current.review.status !== "approved" || !current.review.reviewer?.trim() || !current.review.note?.trim() ||
        JSON.stringify(verifyReviewSnapshot(current)) !== JSON.stringify(current.review.fingerprints)) {
      throw new Error(`${current.id} ${current.revision} 缺少与当前文件匹配的人工批准，禁止生产导出。`);
    }
  };
  requireApproval(asset);
  const project = dirname(child(root, asset.preview.composition));
  const src = `hyperframes-library/${asset.id}/${asset.revision}/asset.mov`;
  const outputDir = dirname(child(join(root, "remotion-public"), src));
  if (existsSync(outputDir)) throw new Error(`生产文件已存在。 ${rel(outputDir)}`);
  const staged = join(log, "export-stage");
  mkdirSync(staged);
  const temp = join(staged, "asset.mov");
  const renderProject = child(log, "render-project");
  cpSync(project, renderProject, {recursive: true, force: false, errorOnExist: true});
  setStage("render-prores");
  hyperframes(log, "render-prores", ["render", renderProject, "--workers=1", "--format=mov", "--prores-profile=4444", `--output=${temp}`], renderProject);
  setStage("verify-export");
  const media = probe(log, "probe-production", temp);
  if (media.codec_name !== "prores" || !media.pix_fmt?.startsWith("yuva")) {
    throw new Error(`未验证到 ProRes 4444 Alpha。 ${JSON.stringify(media)}`);
  }
  const cue = {
    sourceFps: media.avg_frame_rate, sourceWidth: media.width, sourceHeight: media.height,
    durationSeconds: media.durationSeconds, src, mediaSha256: sha(readFileSync(temp)),
    id: asset.id, revision: asset.revision, approval: asset.review, logs: rel(log),
  };
  writeJson(join(staged, "remotion-cue.json"), cue);
  setStage("publish-export");
  const current = get(asset.id, asset.revision);
  requireApproval(current);
  if (JSON.stringify(current.review) !== JSON.stringify(asset.review)) throw new Error("渲染期间审核记录已更新，请重试。");
  mkdirSync(dirname(outputDir), {recursive: true});
  renameSync(staged, outputDir);
  const realLog = realpathSync(log);
  if (realpathSync(renderProject) === child(realLog, "render-project")) {
    try {
      rmSync(renderProject, {recursive: true, force: true});
    } catch (error) {
      writeJson(join(log, "cleanup-warning.json"), {reason: error.message});
    }
  }
  return cue;
}

async function main() {
  const [action, ...args] = process.argv.slice(2);
  const {values, positionals} = parseArgs({args, allowPositionals: true, options: {
    "new-version": {type: "boolean", default: false},
    "add-only": {type: "boolean", default: false},
    "preview-html": {type: "string"},
    "suitable-for": {type: "string", multiple: true},
    category: {type: "string"},
    revision: {type: "string"},
    approve: {type: "boolean", default: false},
    reject: {type: "boolean", default: false},
    reviewer: {type: "string"},
    note: {type: "string"},
  }});
  if (!existsSync(catalogFile)) throw new Error(`找不到目录 ${catalogFile}`);
  if (action === "list") return list();
  if (!["add", "preview", "inspect", "review", "export"].includes(action) || positionals.length !== 1) {
    throw new Error("用法：node workflow.mjs list | add <官方链接> | preview <ID> | inspect <ID> | review <ID> | export <ID>");
  }
  const log = join(root, "logs", `${seenAt().replace(/[:.]/g, "-")}-${action}-${randomUUID().slice(0, 8)}`);
  mkdirSync(log, {recursive: true});
  let stage = "start";
  const setStage = next => { stage = next; };
  try {
    const [target] = positionals;
    if (action === "add") return await install(target, values, log, setStage);
    const asset = get(requireSlug(target), values.revision);
    if (action === "preview") return await preview(asset, values, log, setStage);
    if (action === "inspect") {
      setStage("inspect-source");
      return refreshMetadata(asset);
    }
    if (action === "review") {
      setStage("human-review");
      return review(asset, values);
    }
    return exportApproved(asset, log, setStage);
  } catch (error) {
    writeJson(join(log, "failure.json"), {action, stage, at: seenAt(), reason: error.message});
    throw new Error(`${error.message}\n失败记录 ${rel(join(log, "failure.json"))}`);
  }
}

main().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
