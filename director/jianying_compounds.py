"""Assemble the native branding and emphasis compound clips."""

import json
import os
import shutil
import time
from copy import deepcopy
from pathlib import Path

import jianying_materials as native


MICRO = 1_000_000
PRESET = native.PRESETS / '麦哥套装'
CACHE = Path(os.environ.get('LOCALAPPDATA', Path.home() / 'AppData/Local')) / 'JianyingPro/User Data/Cache'
LINKS = {
    'draft_config_path': 'sub_draft_config.json',
    'draft_cover_path': 'draft_cover.jpg',
    'draft_file_path': 'draft_content.json',
}


def micro(seconds):
    return round(seconds * MICRO)


def strip_unused_materials(document, inheritance):
    available = {m['id']: (kind, m) for kind, items in document['materials'].items()
                 for m in items if 'id' in m}
    used = {}
    for track in document['tracks']:
        for segment in track['segments']:
            references = [segment['material_id'], *segment.get('extra_material_refs', [])]
            for material_id in references:
                if material_id in used:
                    continue
                if material_id in available:
                    kind, material = available[material_id]
                elif material_id in inheritance:
                    kind, material = inheritance[material_id]
                else:
                    raise ValueError(f'Unresolved native material {material_id}')
                material = deepcopy(material)
                if kind == 'drafts':
                    strip_unused_materials(material['draft'], inheritance)
                used[material_id] = (kind, material)
    for kind in document['materials']:
        document['materials'][kind] = [m for matching_kind, m in used.values() if matching_kind == kind]


def get_native(preset):
    document = native.read_json(preset / 'preset_draft/draft_content.json')
    inheritance = {m['id']: (kind, m) for kind, items in document['materials'].items()
                   for m in items if 'id' in m}
    return document, inheritance


def reroll_ids(document):
    ids = {value.casefold(): native.new_id() for node in native.visit(document)
           for field in ('id', 'combination_id', 'local_material_id')
           if isinstance(value := node.get(field), str) and native.GUID.fullmatch(value)}
    return native.replace_ids(document, ids)


def stretch(segment, duration):
    timerange = segment['target_timerange']
    remaining = duration - timerange['start']
    if remaining <= 0:
        raise ValueError('Native start is after end')
    timerange['duration'] = remaining
    if source := segment.get('source_timerange'):
        source['duration'] = remaining


def set_text(document, segment, wording):
    material = next(m for m in document['materials']['texts'] if m['id'] == segment['material_id'])
    contents = json.loads(material['content'])
    original = contents['text']
    for style in contents.get('styles', []):
        if 'range' in style:
            style['range'] = [round(mark * len(wording) / len(original)) for mark in style['range']]
    contents['text'] = wording
    material['content'] = json.dumps(contents, ensure_ascii=False, separators=(',', ':'))


def make_packaging(duration, chapters, *, preset=PRESET, first_chapter_scale=.78, fps=30):
    document, index = get_native(preset)
    outer = document['tracks'][0]['segments'][0]
    compound = index[outer['extra_material_refs'][0]][1]['draft']
    compound['name'] = '麦哥套装'
    retained = []
    for track in compound['tracks']:
        segment, = track['segments']
        if segment['target_timerange']['start'] != 0 or track['type'] not in ('video', 'text'):
            continue
        stretch(segment, duration)
        missing_drafts = [index[ref][1]['draft'] for ref in segment['extra_material_refs']
                          if ref in index and index[ref][0] == 'drafts']
        for child in missing_drafts:
            child['duration'] = duration
            for layer in child['tracks']:
                for item in layer['segments']:
                    stretch(item, duration)
            if child['name'] != '复合片段8':
                continue
            title_tracks = []
            separators = []
            for layer in child['tracks']:
                for item in layer['segments']:
                    if layer['type'] == 'text':
                        title_tracks.append(layer)
                    if layer['type'] == 'sticker' and item['render_index'] == 14087:
                        separators.append(item)
                    if layer['type'] == 'video':
                        for keyframes in item['common_keyframes']:
                            keyframes['keyframe_list'][-1]['time_offset'] = duration - micro(1 / fps)
                        blue = next(index[ref][1]['draft'] for ref in item['extra_material_refs']
                                    if ref in index and index[ref][0] == 'drafts')
                        blue['duration'] = duration
                        for blue_track in blue['tracks']:
                            for blue_item in blue_track['segments']:
                                stretch(blue_item, duration)
                        for material in child['materials']['videos']:
                            if material['id'] == item['material_id']:
                                material['duration'] = duration
            # The last text track is the optional AI-avatar disclosure. This film is live action.
            child['tracks'].remove(title_tracks.pop())
            boundaries = [chapter['start'] * MICRO / duration for chapter in chapters] + [1]
            for separator, edge in zip(sorted(separators, key=lambda x: x['clip']['transform']['x']),
                                       boundaries[1:-1]):
                separator['clip']['transform']['x'] = edge * 2 - 1
            for i, (layer, chapter) in enumerate(zip(title_tracks, chapters)):
                item = layer['segments'][0]
                set_text(child, item, chapter['title'])
                item['clip']['transform']['x'] = boundaries[i] + boundaries[i + 1] - 1
                if i == 0:
                    for axis in ('x', 'y'):
                        item['clip']['scale'][axis] *= first_chapter_scale
        for material in compound['materials']['videos']:
            if material['id'] == segment['material_id']:
                material['duration'] = duration
        retained.append(track)
    compound['tracks'] = retained
    compound['duration'] = duration
    stretch(outer, duration)
    document['materials']['videos'][0].update(duration=duration, material_name='麦哥套装（库内原预设）')
    strip_unused_materials(document, index)
    return reroll_ids(document)


def native_layer(project, target, document, folder, render_index):
    cover = folder / f'{folder.name}.jpeg'

    def resolve_cache_paths(data):
        for node in native.visit(data):
            for key, value in node.items():
                if key in ('content', 'base_content') and isinstance(value, str) and value.startswith('{'):
                    payload = json.loads(value)
                    resolve_cache_paths(payload)
                    node[key] = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
                if not key.endswith('path') or not isinstance(value, str):
                    continue
                prefix = '/JianyingPro/User Data/Cache/'
                if prefix in value and not Path(value).exists():
                    relative = Path(value.split(prefix, 1)[1])
                    path = CACHE / relative
                    # The installed release may store the same native effect under a new cache hash.
                    if not path.exists() and len(relative.parts) == 3 and relative.parts[0] == 'effect':
                        resource = str(node.get('resource_id', ''))
                        if resource.isdigit() and resource == relative.parts[1]:
                            matches = [candidate for candidate in path.parent.glob('*')
                                       if (candidate / 'sticker.config').is_file()]
                            if len(matches) == 1:
                                path = matches[0]
                    if path.exists():
                        node[key] = path.as_posix()

    resolve_cache_paths(document)
    native.stage_media(document, project)
    native.stage_subdrafts(document, project, cover)
    for kind, items in document['materials'].items():
        if items:
            target['materials'].setdefault(kind, []).extend(items)
    segment = document['tracks'][0]['segments'][0]
    segment['render_index'] = render_index
    target['new_version'] = '193.0.0'
    return segment


def stage_native_resources(target, project):
    folder = project / 'assets' / 'native-effects'
    folder.mkdir(exist_ok=True)
    old_prefix = '/JianyingPro/User Data/Cache/'
    for node in native.visit(target):
        for key, value in node.items():
            if not key.endswith('path') or not isinstance(value, str) or old_prefix not in value:
                continue
            resource = CACHE / value.split(old_prefix, 1)[1]
            if not resource.is_dir():
                continue
            relative = resource.relative_to(CACHE)
            location = folder / relative
            if not location.exists():
                shutil.copytree(resource, location)
            node[key] = location.as_posix()
    # Resolve fonts from other prior user profiles to exact matching local cache entries.
    def refresh(value):
        for node in native.visit(value):
            for key, old in node.items():
                if key in ('content', 'base_content') and isinstance(old, str) and old.startswith('{'):
                    data = json.loads(old)
                    refresh(data)
                    node[key] = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
                elif key.endswith('path') and isinstance(old, str) and old_prefix in old:
                    replacement = CACHE / old.split(old_prefix, 1)[1]
                    if replacement.is_file():
                        node[key] = replacement.as_posix()
    refresh(target)
    imported = dict(target['materials'])
    for kind in ('videos', 'audios'):
        imported[kind] = [
            m for m in imported[kind]
            if '/assets/' not in m.get('path', '').replace('\\', '/')]
    native.stage_media({'materials': imported}, project)


def collect_drafts(document, references):
    """Native preset files keep the referenced drafts in one material table."""
    entries = document['materials']['drafts']
    document['materials']['drafts'] = []
    for entry in entries:
        references[entry['id']] = entry
        collect_drafts(entry['draft'], references)


def reachable_drafts(entry, references):
    found = {entry['id']: entry}

    def collect(body):
        for track in body['tracks']:
            for segment in track['segments']:
                for ref in segment.get('extra_material_refs', []):
                    if ref in references and ref not in found:
                        child = references[ref]
                        found[ref] = child
                        collect(child['draft'])

    collect(entry['draft'])
    return list(found.values())


def make_wrapper_template():
    wrapper = native.read_json(PRESET / 'preset_draft/draft_content.json')
    segment = wrapper['tracks'][0]['segments'][0]
    referenced = {segment['material_id'], *segment['extra_material_refs']}
    compound, = [m for m in wrapper['materials']['drafts'] if m['id'] in referenced]
    wrapper['materials'] = {
        key: [] if key == 'drafts' else [m for m in items if m.get('id') in referenced]
        for key, items in wrapper['materials'].items()
    }
    segment['extra_material_refs'].remove(compound['id'])
    return wrapper


def write_wrappers(references, destination, preset_by_name=None):
    if not references:
        return
    presets = preset_by_name or {}
    template = make_wrapper_template()
    stamp = time.time_ns() // 1_000_000
    covers = destination / 'subdraft'
    for entry in references.values():
        body = entry['draft']
        folder = covers / body['id']
        folder.mkdir(parents=True, exist_ok=True)
        for field, filename in LINKS.items():
            entry[field] = (folder / filename).as_posix()
    for entry in references.values():
        body = entry['draft']
        folder = covers / body['id']
        wrapper = reroll_ids(template)
        segment = wrapper['tracks'][0]['segments'][0]
        segment['extra_material_refs'].insert(0, entry['id'])
        for field in ('source_timerange', 'target_timerange'):
            segment[field] = {'start': 0, 'duration': body['duration']}
        name = body['name'] or entry['name']
        canvas = body['canvas_config']
        wrapper['materials']['videos'][0].update(
            duration=body['duration'], material_name=name,
            width=canvas['width'], height=canvas['height'],
        )
        wrapper['materials']['drafts'] = reachable_drafts(entry, references)
        native.write_json(folder / LINKS['draft_file_path'], wrapper)

        # The config and wrapper use the same component ID, as in saved Jianying drafts.
        is_emphasis = name in presets
        preset = presets.get(name, '麦哥套装')
        cover_folder = native.PRESETS / preset
        shutil.copy2(cover_folder / f'{preset}.jpeg', folder / LINKS['draft_cover_path'])
        native.write_json(folder / LINKS['draft_config_path'], {
            'audio_path': '', 'cover_height': 320, 'cover_width': 240,
            'cover_path': LINKS['draft_cover_path'], 'draft_json_file': LINKS['draft_file_path'],
            'create_time': stamp // 1000, 'import_time_ms': stamp, 'id': body['id'],
            'project_id': body['id'], 'name': name, 'is_from_multi_timeline': False,
            'is_from_sub_draft': True, 'material_color_tag': '', 'rough_cut_start': 0,
            'rough_cut_duration': body['duration'], 'source': 'timeline' if is_emphasis else 'preset',
            'type': 'video',
        })
