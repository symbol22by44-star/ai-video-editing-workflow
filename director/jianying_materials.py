"""Copy original Jianying preset materials into a portable draft."""

import hashlib
import json
import os
import re
import shutil
import time
import uuid
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PRESETS = ROOT / Path(
    os.environ.get('AUTO_EDITOR_JIANYING_PRESETS_ROOT')
    or 'D:/JianyingPro Presets/Combination/Presets'
).expanduser()
COMBINATION = PRESETS.parent
GUID = re.compile(r'[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}')
FILE_FIELDS = ('draft_config_path', 'draft_cover_path', 'draft_file_path')


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def new_id():
    return str(uuid.uuid4()).upper()


def visit(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from visit(child)
    elif isinstance(value, list):
        for child in value:
            yield from visit(child)


def replace_ids(value, mapping):
    if isinstance(value, dict):
        return {k: replace_ids(v, mapping) for k, v in value.items()}
    if isinstance(value, list):
        return [replace_ids(v, mapping) for v in value]
    if isinstance(value, str):
        return mapping.get(value.casefold(), value)
    return value


def replace_text(draft, placeholder, text):
    matches = []
    for document in visit(draft):
        for material in document.get('materials', {}).get('texts', []):
            payload = json.loads(material['content'])
            if payload.get('text') == placeholder:
                matches.append((material, payload))
    if len(matches) != 1:
        raise ValueError(f'{placeholder} 匹配到 {len(matches)} 个文字槽')
    material, payload = matches[0]
    for style in payload.get('styles', []):
        if 'range' not in style:
            continue
        start, end = style['range']
        style['range'] = [round(start / len(placeholder) * len(text)),
                          round(end / len(placeholder) * len(text))]
    payload['text'] = text
    material['content'] = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))


def stage_media(value, project):
    for node in visit(value):
        for key, raw in node.items():
            if not isinstance(raw, str):
                continue
            if key in ('content', 'base_content') and raw.startswith('{'):
                payload = json.loads(raw)
                stage_media(payload, project)
                node[key] = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
                continue
            if not key.endswith('path') or key in FILE_FIELDS or not raw:
                continue
            path = raw.replace('\\', '/')
            if path.startswith('##_presetpath_placeholder_') and '_##/' in path:
                source = COMBINATION / path.split('_##/', 1)[1]
            elif re.match(r'^[A-Za-z]:/', path):
                source = Path(path)
                _, marker, relative = path.partition('/JianyingPro Presets/Combination/')
                if marker:
                    migrated = COMBINATION / relative
                    if migrated.exists() or not source.exists():
                        source = migrated
            else:
                continue
            if source.is_dir():
                continue
            if not source.is_file() and source.name == 'Aa研宋.ttf' and source.parent.name == '06458c13377d445fe3368cd2c786c7a5':
                source = ROOT / 'presets/麦哥套装/Aa研宋.ttf'
            if not source.is_file() and source.parent.name == 'SystemFont' and source.parent.parent.name == 'Font':
                version_folder = source.parents[3]
                font_path = source.relative_to(version_folder)
                installed = sorted(version_folder.parent.glob(f'*/{font_path.as_posix()}'),
                                   key=lambda font: font.parents[3].stat().st_mtime, reverse=True)
                source = next((font for font in installed if font.is_file()), source)
            if not source.is_file():
                raise FileNotFoundError(f'预设资源不存在：{raw}')
            if source.suffix.lower() not in {'.ttf', '.otf', '.ttc', '.wav', '.aac', '.mp3', '.m4a', '.jpg', '.jpeg', '.png', '.mp4', '.mov'}:
                continue
            copy = project / 'assets' / f'native-{hashlib.sha256(source.read_bytes()).hexdigest()[:18]}{source.suffix}'
            if not copy.exists():
                shutil.copy2(source, copy)
            node[key] = copy.as_posix()


def stage_subdrafts(wrapper, project, cover):
    entries = wrapper['materials'].get('drafts', [])
    all_entries = [entry for node in visit(wrapper) for entry in node.get('materials', {}).get('drafts', [])]
    stamp = time.time_ns() // 1_000_000
    for entry in all_entries:
        child = entry['draft']
        folder = project / 'subdraft' / child['id']
        folder.mkdir(parents=True, exist_ok=True)
        entry['draft_config_path'] = (folder / 'sub_draft_config.json').as_posix()
        entry['draft_cover_path'] = (folder / 'draft_cover.jpg').as_posix()
        entry['draft_file_path'] = (folder / 'draft_content.json').as_posix()
        shutil.copy2(cover, folder / 'draft_cover.jpg')
        canvas = child['canvas_config']
        write_json(folder / 'sub_draft_config.json', {
            'audio_path': '', 'cover_height': canvas['height'], 'cover_width': canvas['width'],
            'cover_path': 'draft_cover.jpg', 'draft_json_file': 'draft_content.json',
            'create_time': stamp // 1000, 'import_time_ms': stamp,
            'id': child['id'], 'project_id': child['id'], 'name': child.get('name') or wrapper['name'],
            'is_from_multi_timeline': False, 'is_from_sub_draft': True, 'material_color_tag': '',
            'rough_cut_start': 0, 'rough_cut_duration': child['duration'], 'source': 'preset', 'type': 'video',
        })
    for entry in all_entries:
        write_json(Path(entry['draft_file_path']), entry['draft'])
    return entries
