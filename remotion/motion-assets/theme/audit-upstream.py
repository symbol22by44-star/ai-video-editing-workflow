"""Index candidate design settings in archived reference and installed component sources."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = ROOT / '01-external/upstream'
PATTERNS = {
    'palette': re.compile(r'#[\da-fA-F]{3,8}\b|rgba?\(|\b(?:fill|stroke|accent|color|background|roughness|metalness)\s*[:=]'),
    'type': re.compile(r'font(?:Size|Family|Weight)|letterSpacing|lineHeight|textAlign|\btypography\b'),
    'space': re.compile(r'\b(?:perspective|shadow|boxShadow|layout|transform|radius|width|height|tilt|camera|gap|depth)\s*[:=]'),
    'motion': re.compile(r'Easing|interpolate\(|spring\(|(?:duration|delay|stagger|easing|speed|damping)\w*\s*[:=]|\bseg\('),
}


def inspect(file, examples):
    lines = [(i, line.strip()) for i, line in enumerate(file.read_text(encoding='utf-8-sig').splitlines(), 1)
             if not line.lstrip().startswith(('//', '*'))]
    result = {}
    for category, pattern in PATTERNS.items():
        matched = [(i, line) for i, line in lines if pattern.search(line)]
        result[category] = {'count': len(matched), 'lines': [i for i, _ in matched[:5]]}
        if examples:
            result[category]['examples'] = [line[:155] for _, line in matched[:5]]
    return result


def scan(folder):
    paths = sorted(folder.rglob('*.tsx'))
    return [{'file': file.relative_to(folder).as_posix(), 'candidates': inspect(file, False)} for file in paths
            if 'node_modules' not in file.parts]


reference_index = json.loads((ROOT / '01-external/index.json').read_text(encoding='utf-8'))
references = [{'id': ref['id'], 'name': ref['name'], 'sources': [
    {'file': src, 'candidates': inspect(ROOT / src, True)} for src in ref['sourceFiles']]}
    for ref in reference_index['cases']]

folders = {
    'Opus Motion Library': UPSTREAM / 'opus-motion-library/src/motions',
    'RemotionUI': UPSTREAM / 'remotion-ui/apps/web/registry/bases/default',
    'Remotion Effects Library': UPSTREAM / 'remotion-effects-library/src/effects',
    'Video Shotcraft': UPSTREAM / 'video-shotcraft/demos',
    'Shotpack 本地归档': ROOT.parent / 'motion-library/references/shotpack-camera/upstream',
}
installed = [{'name': name, 'folder': path.as_posix().split('/remotion/', 1)[-1], 'files': scan(path)} for name, path in folders.items()]
report = {'method': 'TSX 静态扫描候选位置，包含可公开接口和硬编码值。实际适配时再校对依赖、缺省值和渲染是否一致。',
          'references': references, 'installed': installed}
Path(__file__).with_name('upstream-audit.json').write_text(json.dumps(report, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
print(f'{len(references)} references; ' + ', '.join(f"{row['name']} {len(row['files'])}" for row in installed))
