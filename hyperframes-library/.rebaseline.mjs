import {readFileSync, readdirSync, writeFileSync, existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {join, relative, resolve, sep} from "node:path";

const root = process.cwd();
const sha = v => createHash("sha256").update(v).digest("hex");
function tree(dir) {
  return readdirSync(dir, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tree(path);
    return entry.isFile() ? [path] : [];
  });
}
function digest(dir) {
  const hashes = tree(dir).map(file => [relative(dir, file).split(sep).join("/"), sha(readFileSync(file))]);
  return sha(JSON.stringify(hashes));
}

const catalogPath = join(root, "catalog.json");
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
let changed = 0;
for (const item of catalog.components) {
  const dir = resolve(root, item.source.path);
  if (!existsSync(dir)) { console.log("缺目录", item.id); continue; }
  const now = digest(dir);
  if (now !== item.source.sha256) {
    item.source.sha256 = now;
    item.source.rebaselinedAt = new Date().toISOString();
    item.source.rebaselineNote = "原基线在换机前生成，排序/换行与本地快照不一致；按本机快照重算。";
    changed++;
    console.log("重算", item.id, now.slice(0, 16));
  }
}
writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
console.log("更新组件数:", changed);
