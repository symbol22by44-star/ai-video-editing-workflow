import React from "react";
import {AbsoluteFill, OffthreadVideo, Sequence, staticFile, useVideoConfig} from "remotion";

export type HyperFramesCue = {
  id: string;
  revision: string;
  src: string;
  durationSeconds: number;
  sourceWidth: number;
  sourceHeight: number;
  mediaSha256: string;
  approval: {
    status: "approved";
    reviewer: string;
    note: string;
    at: string;
  };
};

export type HyperFramesOverlayProps = {
  cue: HyperFramesCue;
  from: number;
  x?: number;
  y?: number;
  scale?: number;
  fit?: "contain" | "cover";
  muted?: boolean;
};

export const HyperFramesOverlay: React.FC<HyperFramesOverlayProps> = ({
  cue,
  from,
  x = 0,
  y = 0,
  scale = 1,
  fit = "contain",
  muted = true,
}) => {
  const {fps, width, height} = useVideoConfig();
  if (
    cue.approval?.status !== "approved" ||
    !cue.approval.reviewer?.trim() ||
    !cue.approval.note?.trim() ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cue.id) ||
    !/^[a-f0-9]{40}$/.test(cue.revision) ||
    !/^[a-f0-9]{64}$/.test(cue.mediaSha256) ||
    cue.src !== `hyperframes-library/${cue.id}/${cue.revision}/asset.mov`
  ) {
    throw new Error("HyperFramesOverlay 需要由动效资产库正式导出的已审核素材。");
  }
  if (
    !Number.isInteger(from) ||
    from < 0 ||
    ![x, y, scale, cue.durationSeconds].every(Number.isFinite) ||
    scale <= 0 ||
    cue.durationSeconds <= 0
  ) {
    throw new Error("HyperFramesOverlay 的时间或布局参数无效。");
  }

  return (
    <Sequence from={from} durationInFrames={Math.max(1, Math.round(cue.durationSeconds * fps))} name={cue.id}>
      <AbsoluteFill>
        <OffthreadVideo
          src={staticFile(cue.src)}
          transparent
          muted={muted}
          style={{width, height, objectFit: fit, translate: `${x}px ${y}px`, scale}}
        />
      </AbsoluteFill>
    </Sequence>
  );
};
