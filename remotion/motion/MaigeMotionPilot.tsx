import {Audio, Video} from "@remotion/media";
import type {ReactNode} from "react";
import {
  AbsoluteFill, cancelRender, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import {useEffect, useState} from "react";
import {DocumentPointer, handoff, ParallelFocus, progress} from "./MotionPrimitives";
import plan from "./motion_plan.json";

type Caption = {id: number; startMs: number; endMs: number; text: string};
type Scene = (typeof plan.scenes)[keyof typeof plan.scenes];
type EvidenceScene = typeof plan.scenes.tax | typeof plan.scenes.history;

export type PilotProps = {
  readonly accent: string;
  readonly first: string;
  readonly second: string;
  readonly staticLayout: boolean;
};

const asset = (file: string) => staticFile("motion-pilot/" + file);

const useCaptions = () => {
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [handle] = useState(() => delayRender("读取本片粗剪字幕"));
  useEffect(() => {
    fetch(asset(plan.inputs.captions)).then(response => {
      if (!response.ok) throw new Error("缺少本片粗剪字幕，请先运行 prepare_motion_pilot.py");
      return response.json() as Promise<Caption[]>;
    }).then(rows => {
      setCaptions(rows);
      continueRender(handle);
    }).catch(cancelRender);
  }, [handle]);
  return captions;
};

const CaptionLayer = ({sourceStart, captions}: {sourceStart: number; captions: Caption[]}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const time = (frame + sourceStart) / fps * 1000;
  const caption = captions.find(({startMs, endMs}) => time >= startMs && time < endMs);
  if (!caption) return null;
  return <div style={{
    position: "absolute", left: 70, right: 70, bottom: 87, textAlign: "center",
    fontSize: 42, fontWeight: 700, color: "#FFFFFF", lineHeight: 1.48,
  }}>
    {caption.text.split("\n").map((line, index) => <div key={index}>
      <span style={{background: "#00000099", borderRadius: 3, padding: "4px 11px"}}>{line}</span>
    </div>)}
  </div>;
};

const Excerpt = ({scene, captions, children}: {scene: Scene; captions: Caption[]; children: ReactNode}) => (
  <AbsoluteFill>
    <Video name="同一粗剪口播画面" src={asset(plan.inputs.speaker)} trimBefore={scene.source_start}
      muted objectFit="cover" style={{width: "100%", height: "100%"}} />
    <Audio name="原口播／配乐／音效混音" src={asset(plan.inputs.mix)} trimBefore={scene.source_start} />
    {children}
    <CaptionLayer sourceStart={scene.source_start} captions={captions} />
  </AbsoluteFill>
);

const EvidenceOverlay = ({scene, media, accent, staticLayout}: {
  scene: EvidenceScene; media: string; accent: string; staticLayout: boolean;
}) => {
  const frame = useCurrentFrame();
  const duration = scene.visual_end - scene.visual_start;
  return (
    <AbsoluteFill style={{
      opacity: staticLayout ? 1 : progress(frame, 0, scene.fade_in) *
        (1 - progress(frame, duration - scene.fade_out, duration - 1, handoff)),
    }}>
      <Video name="原资料卡与同步人物小窗" src={asset(media)} muted objectFit="cover"
        style={{width: "100%", height: "100%"}} />
      {[scene.pointer_1, scene.pointer_2].map(pointer => (
        <DocumentPointer key={pointer.from} path={pointer.path} at={pointer.from - scene.visual_start}
          revealFrames={pointer.reveal} holdUntil={pointer.holdUntil - scene.visual_start}
          end={pointer.end - scene.visual_start} accent={accent} staticLayout={staticLayout} />
      ))}
    </AbsoluteFill>
  );
};

export const MaigeMotionPilot = ({accent, first, second, staticLayout}: PilotProps) => {
  const captions = useCaptions();
  const {tax, pair, history} = plan.scenes;
  return (
    <AbsoluteFill style={{background: "#0D2A54", fontFamily: '"Microsoft YaHei", "Noto Sans SC", sans-serif'}}>
      <Sequence name="交易税／适用范围" from={tax.preview_start} durationInFrames={tax.duration}>
        <Excerpt scene={tax} captions={captions}>
          <Sequence name="资料卡／两处阅读焦点" from={tax.visual_start - tax.source_start}
            durationInFrames={tax.visual_end - tax.visual_start}>
            <EvidenceOverlay scene={tax} media={plan.inputs.tax_card} accent={accent} staticLayout={staticLayout} />
          </Sequence>
        </Excerpt>
      </Sequence>
      <Sequence name="讲者设想／并列关系" from={pair.preview_start} durationInFrames={pair.duration}>
        <Excerpt scene={pair} captions={captions}>
          <Sequence name="两项共用一个图层" from={pair.visual_start - pair.source_start}
            durationInFrames={pair.visual_end - pair.visual_start}>
            <ParallelFocus heading="讲者提出的两个方向" first={first} second={second}
              secondAt={pair.second_at - pair.visual_start} duration={pair.visual_end - pair.visual_start}
              entryFrames={pair.entry_frames} developFrames={pair.develop_frames} exitFrames={pair.fade_out}
              accent={accent} left={pair.layout.left} top={pair.layout.top}
              width={pair.layout.width} staticLayout={staticLayout} />
          </Sequence>
        </Excerpt>
      </Sequence>
      <Sequence name="2013 年／历史条文" from={history.preview_start} durationInFrames={history.duration}>
        <Excerpt scene={history} captions={captions}>
          <Sequence name="资料卡／从年份阅读至条文" from={history.visual_start - history.source_start}
            durationInFrames={history.visual_end - history.visual_start}>
            <EvidenceOverlay scene={history} media={plan.inputs.history_card} accent={accent} staticLayout={staticLayout} />
          </Sequence>
        </Excerpt>
      </Sequence>
    </AbsoluteFill>
  );
};
