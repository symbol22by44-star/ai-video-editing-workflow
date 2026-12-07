"""Stage the approved source footage and unchanged mix for the Remotion pilot."""
import json
import re
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CASE = ROOT / 'output/08-希腊黄金居留与交易税'
RECENT = CASE / '剪映草稿_希腊黄金居留与交易税_四字强调试用版'
SOUND = CASE / '剪映草稿_希腊黄金居留与交易税_声音重设计版'
PUBLIC = ROOT / 'remotion/public/motion-pilot'
FFMPEG = ROOT / '.tools/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe'


def milliseconds(stamp):
    hours, minutes, seconds, fraction = map(int, re.split('[:,]', stamp))
    return ((hours * 60 + minutes) * 60 + seconds) * 1000 + fraction


def main():
    PUBLIC.mkdir(parents=True, exist_ok=True)
    shutil.copy2(RECENT / 'assets/口播底片.mp4', PUBLIC / 'speaker.mp4')
    shutil.copy2(RECENT / '混音试听.m4a', PUBLIC / 'approved-mix.m4a')
    shutil.copy2(SOUND / 'assets/政策卡与人物小窗.mp4', PUBLIC / 'tax-card.mp4')
    # Rebuild only the base plate used by the existing history card, omitting its baked focus outline.
    plate = CASE / 'work/素材强调执行/历史条文底板.png'
    filters = (
        "[1:v]crop=530:530:175:450,scale=232:232,setsar=1,format=rgba,"
        "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-115.5,Y-115.5),115.5),255,0)'[face];"
        '[0:v][face]overlay=x=776:y=65:format=auto,format=yuv420p[out]'
    )
    subprocess.run([str(FFMPEG), '-v', 'error', '-y', '-loop', '1', '-framerate', '30',
                    '-i', str(plate), '-ss', '40.166666667', '-i', str(PUBLIC / 'speaker.mp4'),
                    '-filter_complex_threads', '1', '-filter_complex', filters, '-map', '[out]',
                    '-frames:v', '169', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17',
                    str(PUBLIC / 'history-card.mp4')], check=True)
    raw = (RECENT / '希腊黄金居留与交易税.srt').read_text(encoding='utf-8-sig')
    captions = []
    for chunk in re.split(r'\n\s*\n', raw.strip()):
        index, timing, *words = chunk.splitlines()
        start, finish = timing.split(' --> ')
        captions.append({'id': int(index), 'startMs': milliseconds(start),
                         'endMs': milliseconds(finish), 'text': '\n'.join(words)})
    assert len(captions) == 30
    (PUBLIC / 'captions.json').write_text(json.dumps(captions, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
