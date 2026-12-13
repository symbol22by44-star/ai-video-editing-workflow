"""Check the supplied links and archive exact source/preview matches from pinned repositories."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import shutil
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
EXTERNAL = ROOT / '01-external'
INDEX = EXTERNAL / 'index.json'
categories = json.loads((ROOT / 'categories.json').read_text(encoding='utf-8'))
catalog = json.loads(INDEX.read_text(encoding='utf-8'))
sources = {row['id']: row for row in catalog['sources']}
previous_cases = {row['url']: row for row in catalog['cases']}
links = [line.strip() for line in (EXTERNAL / '用户案例清单.txt').read_text(encoding='utf-8-sig').splitlines() if line.strip()]
if len(links) != 36 or len(set(links)) != 36:
    raise ValueError('本批预期 36 个唯一链接。')

rem = EXTERNAL / 'upstream/remotion-ui/apps/web'
opus = EXTERNAL / 'upstream/opus-motion-library'
rem_components = rem / 'registry/bases/default'
rem_registry = json.loads((rem / 'registry.json').read_text(encoding='utf-8'))
registry = {item['name']: item for item in rem_registry['items']}
opus_files = {file.stem: file for file in (opus / 'src/motions').rglob('*.tsx')}

def fetch_status(url):
    try:
        request = Request(url, headers={'User-Agent': 'Mozilla/5.0 MotionLibraryReference/1.0'})
        with urlopen(request, timeout=7) as response:
            page = response.read(180_000).decode('utf-8', errors='replace')
            title = re.search(r'<title[^>]*>(.*?)</title>', page, re.I | re.S)
            return {'http': response.status, 'resolved_url': response.geturl(),
                    'title': (title[1].strip() if title else ''), 'note': ''}
    except HTTPError as error:
        return {'http': error.code, 'note': str(error)}
    except (URLError, OSError) as error:
        return {'http': None, 'note': str(error)}

def relative(file):
    return file.relative_to(ROOT).as_posix()

def rem_source(slug):
    if slug in registry:
        entries = registry[slug]['files']
        sources = [rem / entry['path'] for entry in entries if entry['path'].endswith(('.ts','.tsx'))]
        if sources and all(x.is_file() for x in sources):
            return sources
    found = sorted(file for file in rem_components.rglob('*.tsx')
                   if file.stem == slug or file.name == 'index.tsx' and file.parent.name == slug)
    return found if len(found)==1 else []

def collect(entry):
    index, url = entry
    category, group, _ = categories[(index - 1)//3]
    slug = urlsplit(url).path.rstrip('/').split('/')[-1]
    is_remotion_ui = urlsplit(url).hostname == 'remotionui.com'
    folder = EXTERNAL / f'{category}-{group}' / f'{index:02d}-{slug}'
    folder.mkdir(parents=True, exist_ok=True)
    info = fetch_status(url)
    if is_remotion_ui:
        candidates = rem_source(slug)
        preview = rem / 'public/previews' / f'{slug}.webp'
        license_file = rem.parents[1] / 'LICENSE'
        docs = next((rem / 'content/docs/components').rglob(slug+'.mdx'), None)
    else:
        candidates = [opus_files[slug]] if slug in opus_files else []
        preview = opus / 'gallery' / f'{slug}.jpg'
        license_file = opus / 'LICENSE'
        docs = None
    archived = []
    if candidates:
        code = folder / 'source'
        code.mkdir(exist_ok=True)
        for i, file in enumerate(candidates):
            name = file.name if len(candidates)==1 else f'{i+1:02d}-{file.name}'
            shutil.copy2(file, code / name)
            archived.append(relative(code / name))
        shutil.copy2(license_file, folder / 'LICENSE')
    if docs:
        shutil.copy2(docs, folder/'upstream-notes.mdx')
    still = None
    previous = previous_cases.get(url, {})
    previous_video = previous.get('preview')
    preview_kind = previous['offlinePreview'] if previous_video and (ROOT / previous_video).is_file() else None
    if preview.is_file():
        target = folder / ('preview' + preview.suffix)
        shutil.copy2(preview,target)
        still = relative(target)
    elif previous.get('thumbnail') and (ROOT / previous['thumbnail']).is_file():
        still = previous['thumbnail']
    notes = []
    if not archived:
        notes.append('固定提交中未找到与链接同名的可核对源码。')
    if not still and not preview_kind:
        notes.append('固定提交中未找到同名离线预览。')
    if info.get('http') not in (200,):
        notes.append('网页访问未通过，按固定版本本地文件分别判断。')
    source = sources['remotion-ui' if is_remotion_ui else 'opus']
    record = {'id': f'REF-{category}-{(index-1)%3+1:03d}', 'name':slug.replace('-',' ').title(),
              'category':category,'sourceId':source['id'],'url':url,'author':source['author'],'license':source['license'],
              'file':archived[0] if archived else None,'thumbnail':still,'sourceFiles':archived,
              'description': ' '.join(notes) if notes else previous.get('description', '归档固定提交的公开参考，复用前核对其依赖与媒体授权。'),
              'verification':info,'offlinePreview':preview_kind or ('still' if still else 'unavailable')}
    if preview_kind:
        record['preview'] = previous_video
    (folder/'metadata.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n', encoding='utf-8')
    print(index,info.get('http'),'source',bool(archived),'still',bool(still),slug,flush=True)
    return record

with ThreadPoolExecutor(max_workers=8) as pool:
    cases = list(pool.map(collect,enumerate(links,1)))
catalog['cases'] = cases
catalog['pendingBatch'] = {'requested':36,'received':36, 'sourceArchived':sum(bool(c['file']) for c in cases),
                           'offlinePreview':sum(bool(c['thumbnail'] or c.get('preview')) for c in cases),
                           'onlineOk':sum(c['verification'].get('http')==200 for c in cases)}
INDEX.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(catalog['pendingBatch'],flush=True)
