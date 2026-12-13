"""Build the native project from a frozen director execution payload."""
import json
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / '.deps'), str(ROOT / 'auto-video-editor')]

import pyJianYingDraft as jy
from jianying_compounds import (
    collect_drafts, get_native, make_packaging, native, native_layer, reroll_ids,
    stage_native_resources, strip_unused_materials, write_wrappers,
)
from pipeline import draft_install
from pipeline.jianying import _finish_draft, export_composed_draft


VISUAL_TRACKS = {
    'brand': ('品牌视觉', 1), 'background': ('画面背景', 2), 'frame': ('画面边框', 3),
    'disclaimer': ('免责声明', 3), 'broll': ('B-roll 素材', 4),
    'remotion': ('Remotion 图解', 5), 'hyperframes': ('HyperFrames 动效', 5),
    'documents_data': ('文件与数据', 5), 'map': ('地图动效', 5),
    'portrait': ('同步人物圆窗', 7), 'transitions': ('画面转场', 7),
    'source_label': ('素材来源', 8), 'outro': ('视频片尾', 9),
}
AUDIO_TRACKS = {
    'voice': '口播｜锁轴', 'music': '音乐骨架｜独立 BGM', 'ambience': '环境音',
    'sfx': '动作音效', 'transition_sfx': '转场音效', 'outro_audio': '片尾音频',
}


def micro(frame, fps):
    return round(frame * 1_000_000 / fps)


def new_track(name):
    return {'id': native.new_id(), 'type': 'video', 'name': name, 'attribute': 0,
            'flag': 0, 'is_default_name': False, 'segments': []}


def visual_preset(preset):
    document, inheritance = get_native(preset.parent)

    def remove_audio(clip):
        clip['tracks'] = [track for track in clip.get('tracks', []) if track['type'] != 'audio']
        for item in clip.get('materials', {}).get('drafts', []):
            remove_audio(item['draft'])

    remove_audio(document)
    for kind, material in inheritance.values():
        if kind == 'drafts':
            remove_audio(material['draft'])
    strip_unused_materials(document, inheritance)
    return reroll_ids(document)


def native_emphasis(project, draft, events, fps):
    track = new_track('字体强调｜剪映原预设')
    covers = {}
    for event in events:
        preset = Path(event['preset'])
        document = visual_preset(preset)
        params = event['params']
        word = event['title']
        placeholder = params['placeholder']
        before = [item for item in native.visit(document) if isinstance(item.get('content'), str)
                  and item['content'].startswith('{') and json.loads(item['content']).get('text') == placeholder]
        if not before:
            raise ValueError(f'字体预设 {preset.stem} 缺少选型时的文字槽 {placeholder}')
        native.replace_text(document, placeholder, word)
        original, = document['tracks'][0]['segments']
        definition, = [item for item in document['materials']['drafts'] if item['id'] in original['extra_material_refs']]
        definition['draft']['name'] = word
        segment = native_layer(project, draft, document, preset.parent, 6)
        length = micro(event['end_frame'], fps) - micro(event['start_frame'], fps)
        segment['target_timerange'] = {'start': micro(event['start_frame'], fps), 'duration': length}
        segment['source_timerange']['duration'] = length
        segment['volume'] = 0
        for axis in ('x', 'y'):
            segment['clip']['scale'][axis] *= params.get('scale', 1)
        segment['clip']['transform']['y'] = params.get('transform_y', 0)
        fade_frames = min((event['end_frame'] - event['start_frame']) // 3, params.get('fade_out_frames', 0))
        if fade_frames > 1:
            fade = jy.keyframe.KeyframeList(jy.KeyframeProperty.alpha)
            fade.add_keyframe(length - micro(fade_frames, fps), 1)
            fade.add_keyframe(length - micro(1, fps), 0)
            segment['common_keyframes'].append(fade.export_json())
        track['segments'].append(segment)
        material = next(row for row in draft['materials']['videos'] if row['id'] == segment['material_id'])
        material['material_name'] = word
        covers[word] = preset.stem
    return track, covers


def native_visual_layers(project, draft, events, fps, total_frames):
    tracks, occupied = {}, {}
    for item in sorted(events, key=lambda row: row['start_frame']):
        role = item['track']
        if role not in ('background', 'outro', 'brand', 'disclaimer', 'frame', 'transitions', 'source_label'):
            raise ValueError(f'原生预设轨道不支持 {role}')
        start, end = item['start_frame'], item['end_frame']
        if not 0 <= start < end <= total_frames or start < occupied.get(role, 0):
            raise ValueError(f'原生预设 {item["id"]} 时间区间相交或超出锁轴')
        occupied[role] = end
        name, z = VISUAL_TRACKS[role]
        if role not in tracks:
            tracks[role] = new_track(f'{name}｜剪映原预设')
        preset = Path(item['preset'])
        document = visual_preset(preset)
        if role == 'source_label':
            placeholder = item['placeholder']
            if not any(isinstance(node.get('content'), str) and node['content'].startswith('{')
                       and json.loads(node['content']).get('text') == placeholder
                       for node in native.visit(document)):
                raise ValueError(f'素材来源预设 {preset.parent.parent.name} 缺少文字槽 {placeholder}')
            native.replace_text(document, placeholder, item['title'])
        length = micro(end, fps) - micro(start, fps)
        segment, = document['tracks'][0]['segments']
        if segment['source_timerange']['duration'] + micro(1, fps) < length:
            raise ValueError(f'原生预设 {preset.stem} 的原动画短于所选范围')
        segment = native_layer(project, draft, document, preset.parent, z)
        segment.update(target_timerange={'start': micro(start, fps), 'duration': length}, volume=0)
        segment['source_timerange']['duration'] = length
        tracks[role]['segments'].append(segment)
    return list(tracks.values())


def visual_layers(project, draft, timeline, overlays):
    fps = timeline['fps']
    script = jy.ScriptFile(timeline['width'], timeline['height'], fps, True)
    for kind in dict.fromkeys(item['track'] for item in overlays):
        name, _ = VISUAL_TRACKS[kind]
        track = script.append_track(jy.TrackSpec(jy.TrackType.video, name))
        for item in sorted((item for item in overlays if item['track'] == kind), key=lambda row: row['start']):
            source = Path(item['file'])
            target = project / 'assets' / f"visual-{item['id']}{source.suffix}"
            shutil.copy2(source, target)
            material = jy.VideoMaterial(str(target))
            start = micro(item['start'], fps)
            length = micro(item['end'], fps) - start
            source_start = micro(item['inFrame'], fps)
            if not item.get('still') and material.duration - source_start < length:
                if length + source_start - material.duration > micro(1, fps):
                    raise ValueError(f"剪映读取的素材比计划短一个以上的帧 {item['id']}")
                length = material.duration - source_start
            segment = jy.VideoSegment(material, jy.Timerange(start, length), volume=0,
                                      source_timerange=jy.Timerange(source_start, length))
            if item['fadeIn']:
                segment.add_keyframe(jy.KeyframeProperty.alpha, 0, 0)
                segment.add_keyframe(jy.KeyframeProperty.alpha, micro(item['fadeIn'], fps), 1)
            if item['fadeOut']:
                segment.add_keyframe(jy.KeyframeProperty.alpha, length - micro(item['fadeOut'], fps), 1)
                segment.add_keyframe(jy.KeyframeProperty.alpha, length - micro(1, fps), 0)
            script.add_segment(segment, track)
    rendered = json.loads(script.dumps())
    for kind, items in rendered['materials'].items():
        if items:
            draft['materials'][kind].extend(items)
    return rendered['tracks']


def write_package(payload, folder):
    timeline = payload['timeline']
    fps = timeline['fps']
    project = folder / '剪映草稿_V2.0'
    total = timeline['duration_frames'] / fps
    stems = {label: Path(payload[key]) for key, label in AUDIO_TRACKS.items() if payload.get(key)}
    captions = [{'start': cue['target_start_ms'] / 1000, 'end': cue['target_end_ms'] / 1000, 'text': cue['text']}
                for cue in payload['subtitles']]
    export_composed_draft(Path(payload['picture']), stems, captions, project, width=timeline['width'], height=timeline['height'],
                          fps=fps, total=total, source_volume=0, finalize=False)
    draft = native.read_json(project / 'draft_content.json')
    duration = micro(timeline['duration_frames'], fps)
    if abs(draft['duration'] - duration) > 1000:
        raise ValueError('锁轴底片与剪映草稿时长不同')
    draft['tracks'][0]['name'] = '口播底片｜锁轴画面'
    insert = []
    if payload.get('brand'):
        preset = Path(payload['brand'])
        if preset.stem != '麦哥套装' or len(payload['chapters']) != 3:
            raise ValueError('此原生复合片段接入支持三章节的麦哥套装')
        chapters = [{'title': item['title'], 'start': item['start_frame'] / fps} for item in payload['chapters']]
        layer = new_track('品牌包装｜麦哥套装')
        compound = make_packaging(duration, chapters, preset=preset.parent, first_chapter_scale=1, fps=fps)
        layer['segments'].append(native_layer(project, draft, compound, preset.parent, 1))
        insert.append(layer)
    emphasis, covers = native_emphasis(project, draft, payload['emphasis'], fps)
    insert.extend(visual_layers(project, draft, timeline, payload['overlays']))
    insert.extend(native_visual_layers(project, draft, payload.get('native_packaging', []), fps, timeline['duration_frames']))
    if emphasis['segments']:
        insert.append(emphasis)
    draft['tracks'][1:1] = insert
    references = {}
    collect_drafts(draft, references)
    draft['materials']['drafts'] = list(references.values())
    stage_native_resources(draft, project)
    write_wrappers(references, project, covers)
    render_indices = {name: index for name, index in VISUAL_TRACKS.values()}
    for index, track in enumerate(draft['tracks']):
        for segment in track['segments']:
            segment['track_render_index'] = index
            if track['type'] == 'text':
                segment['render_index'] = 16001
                segment['extra_material_refs'] = []
            elif track['name'] in render_indices:
                segment['render_index'] = render_indices[track['name']]
    native.write_json(project / 'draft_content.json', draft)
    _finish_draft(project, duration, notes="先复核剪映打开后的本地资源和实际导出，再用于交付。")
    shutil.copy2(payload['plan'], project / 'director-plan.json')
    for name in ('time-mapping.json', 'retimed.srt', 'execution-plan.json', 'sfx_selection.json'):
        shutil.copy2(Path(payload['derived']) / name, project / name)
    archive = folder / 'V2.0_剪映工程.zip'
    with ZipFile(archive, 'x', ZIP_DEFLATED, compresslevel=3) as package:
        for file in sorted(project.rglob('*')):
            if file.is_file():
                if file.suffix.lower() in {'.mp4', '.mov', '.m4a', '.mp3', '.jpg', '.png', '.webp'}:
                    package.write(file, file.relative_to(folder), compress_type=ZIP_STORED)
                else:
                    package.write(file, file.relative_to(folder))
    # Check relocation against a separate local scratch index. The active Jianying project is untouched.
    with TemporaryDirectory(dir=folder.resolve(), prefix='relocation-check-') as check:
        scratch = Path(check).resolve()
        if scratch.parent != folder.resolve():
            raise ValueError('校验目录超出交付目录')
        with ZipFile(archive) as package:
            # extractall reads every member to EOF and validates its CRC in this same pass.
            package.extractall(scratch / 'unpacked')
        with patch.object(draft_install, 'ensure_editor_closed'):
            installed = draft_install.install(scratch / 'unpacked' / project.name, scratch / 'installed')
        relocated = native.read_json(installed / 'draft_content.json')
        if relocated['duration'] != duration or len(relocated['tracks']) != len(draft['tracks']):
            raise ValueError('草稿搬移验证未通过')
    native.write_json(folder / 'jianying-qc.json', {'draft': str(project), 'archive': str(archive),
                      'duration_us': duration, 'tracks': len(draft['tracks']), 'native_highlights': len(covers),
                      'track_names': [track['name'] for track in draft['tracks']],
                      'archive_crc': 'passed', 'relocation': 'passed', 'actual_editor_export': 'not_verified'})
    return archive


if __name__ == '__main__':
    source = Path(sys.argv[1]).resolve()
    print(write_package(native.read_json(source), source.parent))
