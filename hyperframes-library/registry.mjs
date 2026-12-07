const repo = "heygen-com/hyperframes";
const raw = `https://raw.githubusercontent.com/${repo}`;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const catalogSections = new Set(["catalog", "blocks", "components", "component", "block"]);
const pageKinds = {blocks: "block", block: "block", components: "component", component: "component"};

export function requireSlug(value) {
  if (typeof value !== "string" || value.length > 120 || !slug.test(value)) {
    throw new Error("缺少有效的官方组件 ID。请提供组件详情链接或目录中显示的 ID。");
  }
  return value;
}

export function identify(input) {
  if (slug.test(input ?? "")) {
    return {id: requireSlug(input), ref: "main", url: `https://hyperframes.heygen.com/catalog?item=${input}`};
  }
  const url = new URL(input);
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("请提供 HTTPS 官方组件链接。");
  }
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const [owner, repository, mode] = parts;
  if (owner === "heygen-com" && repository === "hyperframes") {
    const github = url.hostname === "github.com" && ["blob", "tree"].includes(mode);
    const githubRaw = url.hostname === "raw.githubusercontent.com";
    const registryIndex = parts.indexOf("registry", github ? 3 : 2);
    if ((github || githubRaw) && registryIndex > (github ? 3 : 2)) {
      const kind = pageKinds[parts[registryIndex + 1]];
      if (!kind) throw new Error("V0.1 支持官方 blocks 和 components。");
      const ref = parts.slice(github ? 3 : 2, registryIndex).join("/");
      if (!/^[a-zA-Z0-9._/-]+$/.test(ref) || ref.split("/").some(part => [".", "..", ""].includes(part))) {
        throw new Error("无效的 GitHub 版本引用。");
      }
      return {id: requireSlug(parts[registryIndex + 2]), kind, ref, url: url.origin + url.pathname};
    }
  }
  if (url.hostname === "hyperframes.heygen.com" && catalogSections.has(parts[0])) {
    const sections = parts.filter(part => !catalogSections.has(part) && part !== "index");
    const id = url.searchParams.get("item") ?? url.searchParams.get("id") ??
      url.searchParams.get("component") ?? url.searchParams.get("block") ??
      (url.hash ? url.hash.slice(1).split("/").filter(Boolean).at(-1) : sections.at(-1));
    const kind = parts.map(part => pageKinds[part]).find(Boolean);
    const validId = requireSlug(id);
    const key = ["item", "id", "component", "block"].find(name => url.searchParams.get(name) === id);
    const suffix = key ? `?${key}=${validId}` : url.hash;
    return {id: validId, kind, ref: "main", url: url.origin + url.pathname + suffix};
  }
  throw new Error("链接不属于受支持的 HyperFrames 官方目录或官方 GitHub registry。");
}

export async function fetchOfficial(url, optional = false) {
  const response = await fetch(url, {
    redirect: "error",
    headers: {"User-Agent": "HyperFrames-Library/0.1"},
    signal: AbortSignal.timeout(25000),
  }).catch(error => {
    throw new Error(`${url} 请求失败。 ${error.message} ${error.cause?.message ?? ""}`.trim());
  });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} HTTP ${response.status} ${response.statusText}`);
  return Buffer.from(await response.arrayBuffer());
}

async function json(url) {
  return JSON.parse((await fetchOfficial(url)).toString("utf8"));
}

export async function resolveOfficial(request) {
  const commit = /^[a-f0-9]{40}$/.test(request.ref) ? request.ref :
    (await json(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(request.ref)}`)).sha;
  if (!/^[a-f0-9]{40}$/.test(commit ?? "")) throw new Error("无法锁定官方 registry 的 Git 提交。");
  const registryUrl = `${raw}/${commit}/registry`;
  const catalog = await json(`${registryUrl}/registry.json`);
  const item = catalog.items.find(entry => entry.name === request.id);
  const kind = item?.type === "hyperframes:block" ? "block" :
    item?.type === "hyperframes:component" ? "component" : null;
  if (!kind || (request.kind && request.kind !== kind)) {
    throw new Error(`官方目录在 ${commit} 未找到匹配的 block 或 component “${request.id}”。`);
  }
  const manifestUrl = `${registryUrl}/${kind}s/${request.id}/registry-item.json`;
  const [manifest, licenseText] = await Promise.all([
    json(manifestUrl),
    fetchOfficial(`${raw}/${commit}/LICENSE`, true),
  ]);
  if (manifest.name !== request.id || manifest.type !== item.type) {
    throw new Error(`官方目录与组件清单不一致。 ${manifestUrl}`);
  }
  return {commit, kind, registryUrl, manifestUrl, manifest, licenseText, items: catalog.items};
}

export async function dependencyManifests(official, installedNames) {
  return Promise.all(installedNames.filter(name => name !== official.manifest.name).map(async name => {
    requireSlug(name);
    const item = official.items.find(entry => entry.name === name);
    const kind = item?.type?.split(":")[1];
    if (!["block", "component", "example"].includes(kind)) {
      throw new Error(`无法核对 CLI 回执中的依赖 “${name}”。`);
    }
    const url = `${official.registryUrl}/${kind}s/${name}/registry-item.json`;
    return {url, manifest: await json(url)};
  }));
}

const categories = [
  ["地图与地理", /\b(map|geo|globe|world-map)\b/],
  ["图表与数据", /\b(chart|graph|data|counter|timeline|infographic|bar-chart)\b/],
  ["标题与文字", /\b(lower-third|text|caption|typography|title|letters)\b/],
  ["转场", /\b(transition|wipe|dissolve)\b/],
  ["媒体与版式", /\b(photo|media|video|layout|gallery|image)\b/],
  ["背景与叠层", /\b(background|overlay|texture|grain)\b/],
  ["三维与镜头", /\b(3d|camera|perspective|webgl|threejs)\b/],
];

export function classify(manifest) {
  const evidence = [manifest.name, ...(manifest.tags ?? [])].join(" ").toLowerCase();
  return categories.find(([, pattern]) => pattern.test(evidence))?.[0] ?? "通用动效";
}

export function analyze(manifest, files) {
  const html = files.filter(file => /\.(html|css|js|mjs)$/i.test(file.path));
  const combined = html.map(file => file.contents).join("\n");
  const unique = values => [...new Set(values)].sort();
  const matches = pattern => unique(Array.from(combined.matchAll(pattern), match => match[1]));
  const evidence = pattern => html.filter(file => pattern.test(file.contents)).map(file => file.path);
  const assets = pattern => files.filter(file => pattern.test(file.path)).map(file => file.path);
  const declared = new Map((manifest.variables ?? manifest.params ?? []).map(field => [field.id, field]));
  for (const [, quote, raw] of combined.matchAll(/data-composition-variables\s*=\s*(["'])([\s\S]*?)\1/g)) {
    try {
      const fields = JSON.parse(raw.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&"));
      if (Array.isArray(fields)) for (const field of fields) if (field.id && !declared.has(field.id)) declared.set(field.id, field);
    } catch {
      // Some script examples and interpolations are not static JSON attributes.
    }
  }
  return {
    official: [...declared.values()],
    sourceCandidates: {
      text: evidence(/data-var-text|<(h[1-6]|p|span|label)[\s>]/i),
      image: [...assets(/\.(png|jpe?g|webp|svg|avif|gif)$/i), ...evidence(/<img\b|background-image\s*:/i)],
      video: [...assets(/\.(mp4|webm|mov|m4v)$/i), ...evidence(/<video\b/i)],
      model3d: [...assets(/\.(gltf|glb|obj|fbx|usdz)$/i), ...evidence(/model-viewer|GLTFLoader|\.glb\b/i)],
      color: evidence(/(?:color|background|fill|stroke)\s*[:=]/i),
      font: evidence(/font-family|@font-face|fontFamily/i),
      position: evidence(/\b(?:left|top|inset)\s*:|translate(?:X|Y)?\(/i),
      size: evidence(/\b(?:width|height|font-size)\s*:|scale\(/i),
      duration: evidence(/data-duration|\bduration\s*:/i),
    },
    cssVariables: matches(/(--[a-zA-Z][\w-]*)\s*:/g),
    sourceBindings: matches(/data-var-(?:text|src|href)\s*=\s*["']([^"']+)["']/g),
    externalUrls: matches(/["'](https?:\/\/[^\s"'<>]+)["']/g),
    note: "official 为上游声明的参数。sourceCandidates 和 cssVariables 为源文件静态扫描线索，需逐项人工确认后再用于适配。",
  };
}
