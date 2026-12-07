"""Select narration beats and instantiate installed motion templates."""

import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HYPERFRAMES = ROOT / Path(
    os.environ.get("AUTO_EDITOR_HYPERFRAMES_ROOT") or "hyperframes-library"
).expanduser()
REMOTION = ROOT / "remotion"
BIN = ROOT / ".tools/ffmpeg-9.1-essentials_build/bin"
FFMPEG = BIN / "ffmpeg.exe"
FFPROBE = BIN / "ffprobe.exe"
sys.path.insert(0, str(ROOT / "auto-video-editor"))
from pipeline.speech import read_captions

COMPONENTS = {
    "date_location": ("hyperframes", "lt-color-block"),
    "opening_title": ("hyperframes", "lt-color-block"),
    "time_label": ("hyperframes", "lt-color-block"),
    "grouping": ("remotion", "ListReveal"),
    "paired_schedule": ("remotion", "ContrastPair"),
    "support_details": ("remotion", "ListReveal"),
    "comment_prompt": ("hyperframes", "cursor-annotate"),
}


def read_json(path):
    return path and json.loads(Path(path).read_text(encoding="utf-8-sig"))


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


class Narration:
    def __init__(self, srt):
        self.cues = read_captions(Path(srt))
        self.text = ""
        self.cue_positions = []
        for number, cue in enumerate(self.cues, 1):
            fragment = self.normalize(cue["text"])
            self.text += fragment
            self.cue_positions.extend([number] * len(fragment))

    @staticmethod
    def normalize(text):
        return "".join(character for character in text if character.isalnum())

    def location(self, start, end):
        first = self.cue_positions[start]
        last = self.cue_positions[end - 1]
        return {"srt_ids": list(range(first, last + 1)), "start": self.cues[first - 1]["start"],
                "end": self.cues[last - 1]["end"],
                "original_text": " ".join(cue["text"] for cue in self.cues[first - 1:last])}

    def find(self, wording):
        target = self.normalize(wording)
        start = self.text.find(target)
        if not target or start < 0:
            raise ValueError(f"字幕里找不到包装锚点「{wording}」")
        return self.location(start, start + len(target))


def inferred_requests(narration):
    """Recognize relationships supplied by the spoken script, with no invented data."""
    script = narration.text
    requests = []
    date = re.search(r"\d{4}年\d{1,2}月\d{1,2}日(?:到|至)\d{1,2}日", script)
    if date and narration.location(*date.span())["start"] <= 16:
        place = re.match(r"(?:我们)?在(?P<name>[\u4e00-\u9fff]{2,8}?)(?:筹备|举办|组织|开展)",
                         script[date.end():])
        if place:
            requests.append({"kind":"date_location", "anchor":date[0]+place[0], "duration":4.10, "priority":"A",
                             "reason":"开场给出同一活动的日期和地点，集中显示便于记住。",
                             "params":{"title":date[0].replace("到", "–"), "detail":place["name"], "top":.59}})
    groups = re.search(r"按(?P<basis>[\u4e00-\u9fff]{3,24}?)划分为(?P<count>[一二三四五六七八九十\d]+)个小组", script)
    if groups:
        basis = groups["basis"].split("和", 1)
        if len(basis) == 2:
            requests.append({"kind":"grouping", "anchor":groups[0].split("划分为")[0], "duration":3.20,
                             "priority":"A", "reason":"同一个分组决定有两个条件，需要并列展示。",
                             "params":{"title":"分组依据", "items":[{"title":value} for value in basis],
                                       "maxWidth":.74, "y":.54, "anchor":"top"}})
    schedule = re.search(r"上午(?P<am1>\d{1,2})点到(?P<am2>\d{1,2})点(?P<am>.*?)"
                         r"下午(?P<pm1>\d{1,2})点到(?P<pm2>\d{1,2})点(?P<pm>.{0,45})", script)
    if schedule:
        am = schedule["am"].lstrip("是")
        am = am.split("通过", 1)[0].split("每天", 1)[0][:13]
        pm = schedule["pm"].removeprefix("直接")
        pm = pm.split("去", 1)[0][:13]
        match = schedule
        if am and pm:
            am_label = f"上午 {int(match['am1']):02d}:00–{int(match['am2']):02d}:00"
            pm_label = f"下午 {int(match['pm1']) % 12 + 12:02d}:00–{int(match['pm2']) % 12 + 12:02d}:00"
            requests.append({"kind":"paired_schedule",
                             "anchor":f"下午{match['pm1']}点到{match['pm2']}点", "duration":2.64, "priority":"S",
                             "reason":"两段时间对应不同学习方式，用同一张对照画面交代切换。",
                             "params":{"title":"同一天的两种学习方式", "first":{"label":am_label,"statement":am},
                                       "second":{"label":pm_label,"statement":pm}, "maxWidth":.81, "y":.57,
                                       "anchor":"top"}})
    comment = re.search(r"在评论区留言(?P<what>[\u4e00-\u9fff]{2,14}?)(?=我把|我会|即可|获取|$)", script)
    if comment:
        requests.append({"kind":"comment_prompt", "anchor":comment[0], "duration":4.05, "priority":"B",
                         "reason":"观众要填写具体信息，标记该项可降低阅读负担。",
                         "params":{"title":"评论区留言", "target":comment["what"], "detail":"查看详细安排"}})
    return requests


def motion_catalogs():
    decks = {"hyperframes": HYPERFRAMES / "catalog.json",
             "remotion": REMOTION / "motion-library/catalog.json"}
    return {engine: {entry["id"]: entry for entry in read_json(file)["components"]} if file.exists() else {}
            for engine, file in decks.items()}


def match_template(kind, catalogs):
    engine, component = COMPONENTS[kind]
    entry = catalogs[engine].get(component)
    if not entry:
        return None
    if engine == "hyperframes":
        source = HYPERFRAMES / entry["source"]["path"]
        revision = entry["source"]["commit"]
    else:
        source = REMOTION / "motion-library/registry.ts"
        revision = entry["revision"]
    if not source.exists():
        return None
    return {"engine":engine, "component_id":component, "component_name":entry.get("name", entry.get("title")),
            "revision":revision, "source":str(source), "review":entry.get("review", {}).get("status","pending")}


def free_interval(start, end, reserved):
    cursor = start
    available = []
    for left, right in sorted(reserved):
        if right <= cursor or left >= end:
            continue
        if left > cursor:
            available.append((cursor, left))
        cursor = max(cursor, right)
    if cursor < end:
        available.append((cursor, end))
    return max(available, key=lambda pair: pair[1] - pair[0], default=(start, start))


def compile_plan(srt, duration, fps=25, width=1080, height=1440, *, brief=None, emphasis=None):
    narration = Narration(srt)
    if duration < narration.cues[-1]["end"] or not 12 <= fps <= 120:
        raise ValueError("检查字幕终点、片长和帧率")
    catalogs = motion_catalogs()
    requests = brief["scenes"] if brief else inferred_requests(narration)
    brand_file = HYPERFRAMES / "brands/maige.json"
    theme = brief.get("palette", {}) if brief else read_json(brand_file)["tokens"] if brand_file.is_file() else {}
    emphasis = emphasis or []
    occupied = [(item["start"], item["end"]) for item in emphasis] if not brief else []
    decisions = []
    for order, request in enumerate(requests, 1):
        location = narration.find(request["anchor"])
        start = round(location["start"]*fps)
        cutoff = min(round(duration*fps), start + round(request["duration"]*fps))
        first, last = free_interval(start, cutoff, occupied)
        template = match_template(request["kind"], catalogs)
        decision = "USE_MOTION" if template and last-first >= round(1.65*fps) else "KEEP_AROLL"
        reason = request["reason"]
        if decision == "USE_MOTION":
            occupied.append((first,last))
        elif not template:
            reason += " 本地目录缺少对应的可调用组件。"
        else:
            reason += " 现有强调占据主要阅读窗口，保留口播和字效。"
        decisions.append({"id":request.get("id", f"motion-{order:02d}"), **location,
                          "start_frame":first if decision=="USE_MOTION" else start,
                          "end_frame":last if decision=="USE_MOTION" else cutoff,
                          "semantic_anchor":request["anchor"], "time_precision":"srt_segment",
                          "kind":request["kind"], "priority":request["priority"], "decision":decision,
                          "reason":reason, "template":template, "params":request["params"]})
    covered = {number for scene in decisions for number in scene["srt_ids"]}
    for number, cue in enumerate(narration.cues,1):
        if number not in covered:
            location = re.search(r"博物馆|老街|花园|地标",cue["text"])
            decisions.append({"id":f"speech-{number:02d}", "decision":"BROLL_CANDIDATE" if location else "KEEP_AROLL",
                              "start_frame":round(cue["start"]*fps),"end_frame":round(cue["end"]*fps),
                              "srt_ids":[number], "original_text":cue["text"],
                              "reason":"地标名称适合由对应实景说明，交给素材选点。" if location else "口播和现有字幕已能交代，保留真人表达。"})
    decisions.sort(key=lambda entry: entry["start_frame"])
    return {"timeline":{"fps":fps,"width":width,"height":height,"duration_frames":round(duration*fps)},
                                           "source":str(Path(srt).resolve()), "palette":theme, "toolbox":{name:len(deck) for name,deck in catalogs.items()},
            "scenes":decisions}


def hyperframes_cli():
    specified = os.environ.get("HYPERFRAMES_CLI_PATH")
    if specified and Path(specified).is_file():
        return Path(specified)
    cache = Path(os.environ.get("TEMP", ".")) / "hyperframes-npm-cache/_npx"
    for manifest in sorted(cache.glob("*/node_modules/hyperframes/package.json")):
        executable = manifest.parent / "dist/cli.js"
        if executable.is_file() and read_json(manifest)["version"] == "0.10.0":
            return executable
    raise FileNotFoundError("未找到本机已验证的 HyperFrames CLI 0.10.0")


def brand_colors(palette):
    return {"primary":palette.get("primary","#0129E1"), "accent":palette.get("accent",palette.get("primary","#0129E1")),
            "ink":palette.get("ink","#1B365D"), "surface":palette.get("surface","#FFFFFF")}


def lower_third(source, duration, width, height, params, colors):
    original = (source / "compositions/lt-color-block.html").read_text(encoding="utf-8-sig")
    title = html.escape(params["title"])
    detail = html.escape(params["detail"])
    styled = (original.replace("https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js","./gsap.min.js")
              .replace('width: 1920px',f'width: {width}px').replace('height: 1080px',f'height: {height}px')
              .replace('data-width="1920"',f'data-width="{width}"').replace('data-height="1080"',f'data-height="{height}"')
              .replace('data-duration="4.8"',f'data-duration="{duration:.4f}"')
              .replace("}, 4.3);",f"}}, {duration-.42:.4f});").replace("}, 4.75);",f"}}, {duration-.04:.4f});")
              .replace("Dr. Maya Chen",title).replace("Host · Neuroscientist",detail))
    left = round(width * params.get("left",.11))
    top = round(height * params.get("top",.56))
    light = params.get("light",False)
    background = colors["surface"] if light else colors["primary"]
    ink = colors["ink"] if light else "#FFFFFF"
    font_size = params.get("fontSize",59)
    frame_rule = f"""
<style>
#root .lt{{left:{left}px;top:{top}px;bottom:auto}}
#root .lt-block{{background:{background};border-left:8px solid {colors['accent']};
  border-radius:14px;max-width:{round(width*.80)}px;padding:20px 31px 23px;gap:9px;
  box-shadow:0 14px 36px #08142530}}
#root .lt-name,#root .lt-role{{font-family:"Microsoft YaHei",sans-serif;color:{ink};white-space:normal}}
#root .lt-name{{font-size:{font_size}px;font-weight:750;line-height:1.17;letter-spacing:0}}
#root .lt-role{{font-size:{round(font_size*.53)}px;font-weight:600;line-height:1.24;letter-spacing:0}}
</style>
"""
    return styled.replace("</head>", frame_rule + "</head>")


def cursor_card(duration, width, height, params, colors):
    tone = colors["accent"]
    x, y = round(width*.125), round(height*.602)
    box_width, box_height = round(width*.75), round(height*.105)
    target_left, target_top = round(box_width*.43), round(box_height*.09)
    target_width, target_height = round(box_width*.42), round(box_height*.43)
    mark = {"shape":"underline","color":tone,
            "target_x":round(100*(x+target_left)/width,2),"target_y":round(100*(y+target_top)/height,2),
            "target_w":round(100*target_width/width,2),"target_h":round(100*target_height/height,2)}
    values = html.escape(json.dumps(mark,separators=(",",":")),quote=True)
    safe = {key: html.escape(value) for key,value in params.items() if isinstance(value,str)}
    return f"""<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8">
<script src="./gsap.min.js"></script><style>
*{{box-sizing:border-box}} html,body{{margin:0;background:transparent;overflow:hidden}}
#message{{position:absolute;left:{x}px;top:{y}px;width:{box_width}px;height:{box_height}px;
background:{colors['surface']};border-radius:24px;padding:19px 30px;box-shadow:0 14px 32px #08142528;
font-family:"Microsoft YaHei",sans-serif;color:{colors['ink']};font-weight:750;font-size:50px}}
#target{{position:absolute;left:{target_left}px;top:{target_top}px;width:{target_width}px;
white-space:nowrap;font-size:46px;line-height:{target_height}px;color:{colors['ink']}}}
#detail{{position:absolute;left:33px;bottom:16px;font-size:29px;font-weight:550}}
</style></head><body>
<div id="root" data-composition-id="comment-card" data-width="{width}" data-height="{height}" data-start="0" data-duration="{duration:.4f}">
  <div id="message" class="clip" data-start="0" data-duration="{duration:.4f}" data-track-index="0">
    {safe['title']}<span id="target">{safe['target']}</span><span id="detail">{safe['detail']}</span>
  </div>
  <div class="clip" id="cursor" data-composition-id="cursor-annotate" data-composition-src="cursor-annotate.html"
       data-variable-values="{values}" data-start="0.25" data-duration="{duration-.45:.4f}" data-track-index="1"
       data-width="{width}" data-height="{height}" style="position:absolute;inset:0"></div>
</div>
<script>
window.__timelines=window.__timelines||{{}};
const tl=gsap.timeline({{paused:true}});
tl.fromTo("#message",{{opacity:0,y:26,scale:0.96}},{{opacity:1,y:0,scale:1,duration:.25,ease:"back.out(1.3)"}},0);
tl.to("#root",{{opacity:0,duration:.23,ease:"power2.in"}},{duration-.25:.4f});
window.__timelines["comment-card"]=tl;
</script></body></html>"""


def prepare_hyperframes(scene, plan, folder):
    source = Path(scene["template"]["source"])
    folder.mkdir(parents=True, exist_ok=True)
    runtime = next(source.parent.glob("previews/*/composition/_runtime/gsap@*/dist/gsap.min.js"), None)
    if runtime is None:
        raise FileNotFoundError(f"缺少 {scene['template']['component_id']} 的本地 GSAP 运行时")
    shutil.copy2(runtime, folder/"gsap.min.js")
    timeline = plan["timeline"]
    duration = (scene["end_frame"]-scene["start_frame"]) / timeline["fps"]
    width, height = timeline["width"], timeline["height"]
    colors = brand_colors(plan["palette"])
    if scene["template"]["component_id"] == "lt-color-block":
        page = lower_third(source, duration, width, height, scene["params"], colors)
    else:
        shutil.copy2(source/"compositions/components/cursor-annotate.html", folder/"cursor-annotate.html")
        page = cursor_card(duration, width, height, scene["params"], colors)
    (folder/"index.html").write_text(page, encoding="utf-8")
    write_json(folder/"component-source.json", {"template":scene["template"], "scene":scene["id"],
                                                "params":scene["params"], "palette":colors,
                                                "range_frames":[scene["start_frame"],scene["end_frame"]]})


def run(args, cwd, log=None, env=None):
    command = [str(argument) for argument in args]
    if log:
        with log.open("w", encoding="utf-8") as output:
            completed = subprocess.run(command,cwd=cwd,env=env,stdout=output,stderr=subprocess.STDOUT)
        if completed.returncode:
            tail = log.read_text(encoding="utf-8",errors="replace").splitlines()[-18:]
            raise RuntimeError(f"{log.name} 失败\n" + "\n".join(tail))
    else:
        subprocess.run(command,cwd=cwd,env=env,check=True)


def render_scene(scene, plan, folder):
    folder.mkdir(parents=True, exist_ok=True)
    timeline = plan["timeline"]
    frames = scene["end_frame"]-scene["start_frame"]
    fps = timeline["fps"]
    target = folder/"rendering.mov"
    target.unlink(missing_ok=True)
    if scene["template"]["engine"] == "hyperframes":
        prepare_hyperframes(scene, plan, folder)
        browser = REMOTION / "node_modules/.remotion/chrome-headless-shell/win64/chrome-headless-shell-win64/chrome-headless-shell.exe"
        env = os.environ.copy()
        env.update(HYPERFRAMES_BROWSER_PATH=str(browser), HYPERFRAMES_NO_TELEMETRY="1", HYPERFRAMES_NO_UPDATE_CHECK="1",
                   HYPERFRAMES_CACHE_DIR=str(folder/".cache"), PATH=str(BIN)+os.pathsep+env["PATH"])
        run(["node",hyperframes_cli(),"render",".","--format=mov","--prores-profile=4444",f"--fps={fps}",
             "--workers=1","--quality=looks","--output",target], folder, folder/"render.log", env)
    else:
        props = folder/"props.json"
        write_json(props, {"theme":"maige","accent":brand_colors(plan["palette"])["accent"],**scene["params"]})
        cli = REMOTION/"node_modules/@remotion/cli/remotion-cli.js"
        run(["node",cli,"render","motion-library/preview/index.tsx","ML-"+scene["template"]["component_id"],
             target,f"--props={props}",f"--fps={fps}",f"--width={timeline['width']}",f"--height={timeline['height']}",
             f"--frames=0-{frames-1}","--codec=prores","--prores-profile=4444","--pixel-format=yuva444p10le",
             "--image-format=png","--muted","--concurrency=2","--is-production=false","--log=warn"], REMOTION,
             folder/"render.log")
        # New work copies keep the library's entrance; a short transparent tail eases back to the speaker.
        softened = folder/"soft-exit.mov"
        run([FFMPEG,"-y","-v","error","-i",target,"-vf",
             f"format=yuva444p10le,fade=t=out:s={frames-7}:n=6:alpha=1","-c:v","prores_ks","-profile:v","4",
             "-pix_fmt","yuva444p10le","-an",softened], folder)
        softened.replace(target)
    finished = folder/"overlay.mov"
    target.replace(finished)
    return finished


def main():
    parser = argparse.ArgumentParser(description="从口播字幕定位动效，再调用本地已入库模板")
    parser.add_argument("--srt",required=True,type=Path)
    parser.add_argument("--duration",required=True,type=float)
    parser.add_argument("--fps",type=int,default=25)
    parser.add_argument("--out",required=True,type=Path)
    parser.add_argument("--brief",type=Path,help="执行表指定的镜头、锚点和可调参数")
    parser.add_argument("--emphasis",type=Path,help="上一步文字强调位点，用于避让")
    parser.add_argument("--render",action="store_true",help="在独立目录渲染入选模板")
    args=parser.parse_args()
    emphasis = (read_json(args.emphasis) or {}).get("events",[])
    plan=compile_plan(args.srt,args.duration,args.fps,brief=read_json(args.brief),emphasis=emphasis)
    output=args.out.resolve()
    output.mkdir(parents=True,exist_ok=True)
    write_json(output/"motion_plan.json",plan)
    for scene in plan["scenes"]:
        if scene["decision"]=="USE_MOTION":
            print(f"{scene['id']} {scene['start_frame']/args.fps:.2f}–{scene['end_frame']/args.fps:.2f} "
                  f"{scene['template']['component_id']} {scene['semantic_anchor']}",flush=True)
            if args.render:
                render_scene(scene,plan,output/scene["id"])


if __name__=="__main__":
    main()
