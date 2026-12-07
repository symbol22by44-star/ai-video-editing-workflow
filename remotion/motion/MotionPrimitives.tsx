import {
  AbsoluteFill, Easing, Interactive, interpolate, useCurrentFrame,
} from "remotion";
import plan from "./motion_plan.json";

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;
export const reveal = Easing.bezier(
  plan.curves.reveal[0], plan.curves.reveal[1], plan.curves.reveal[2], plan.curves.reveal[3],
);
export const handoff = Easing.bezier(
  plan.curves.handoff[0], plan.curves.handoff[1], plan.curves.handoff[2], plan.curves.handoff[3],
);

export const progress = (frame: number, from: number, to: number, easing = reveal) =>
  interpolate(frame, [from, Math.max(from + 1, to)], [0, 1], {...clamp, easing});

type PointerProps = {
  readonly path: string;
  readonly at: number;
  readonly revealFrames: number;
  readonly holdUntil: number;
  readonly end: number;
  readonly accent: string;
  readonly staticLayout: boolean;
};

export const DocumentPointer = ({
  path, at, revealFrames, holdUntil, end, accent, staticLayout,
}: PointerProps) => {
  const frame = useCurrentFrame();
  const line = staticLayout ? 1 : progress(frame, at, at + revealFrames);
  const opacity = staticLayout ? 1 : Math.min(1, line * 4) * (1 - progress(frame, holdUntil, end, handoff));
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      <svg viewBox="0 0 1080 1440" width="100%" height="100%" aria-hidden>
        <path d={path} pathLength={1} opacity={opacity} fill="none" stroke={accent}
          strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1"
          strokeDashoffset={1 - line} />
      </svg>
    </AbsoluteFill>
  );
};

type PairProps = {
  readonly heading: string;
  readonly first: string;
  readonly second: string;
  readonly secondAt: number;
  readonly duration: number;
  readonly entryFrames: number;
  readonly developFrames: number;
  readonly exitFrames: number;
  readonly accent: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly staticLayout: boolean;
};

export const ParallelFocus = ({
  heading, first, second, secondAt, duration, entryFrames, developFrames, exitFrames, accent,
  left, top, width, staticLayout,
}: PairProps) => {
  const frame = useCurrentFrame();
  const entry = staticLayout ? 1 : progress(frame, 0, entryFrames);
  const step = staticLayout ? 1 : progress(frame, secondAt, secondAt + developFrames, handoff);
  const exit = staticLayout ? 0 : progress(frame, duration - exitFrames, duration - 1, handoff);
  return (
    <Interactive.Div name="并列选择／整体" style={{
      position: "absolute", left, top, width, boxSizing: "border-box", padding: "17px 23px 20px",
      background: "#0D2A54F5", border: "1px solid #4972A2", borderRadius: 17,
      opacity: Math.min(1, entry * 2.4) * (1 - exit), translate: "0 " + ((1 - entry) * 27) + "px",
      boxShadow: "0 13px 30px #12233842",
    }}>
      <div style={{fontSize: 29, fontWeight: 600, color: "#C4DBFF", lineHeight: 1.3}}>{heading}</div>
      <div style={{height: 10, position: "relative", margin: "5px 0 9px"}}>
        <div style={{position: "absolute", top: 5, left: 10, right: 10, height: 2, background: "#527DB0"}} />
        <div style={{
          position: "absolute", top: 5, left: 10, right: 10, height: 3, background: "#75B4FF",
          scale: String(.28 + .72 * step) + " 1", transformOrigin: "left center",
        }} />
      </div>
      <div style={{display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.73fr)", gap: 13}}>
        <div style={{
          display: "grid", placeItems: "center", borderRadius: 8, height: 66, boxSizing: "border-box",
          background: "#F1F7FF", borderLeft: "5px solid " + accent,
          color: "#102C54", fontSize: 43, fontWeight: 800, lineHeight: 1.15,
          clipPath: "inset(0 " + (100 * (1 - entry)) + "% 0 0 round 10px)",
        }}>{first}</div>
        <div style={{
          display: "grid", placeItems: "center", borderRadius: 8, height: 66, boxSizing: "border-box",
          background: "#F1F7FF", borderLeft: "5px solid " + accent,
          color: "#102C54", fontSize: 43, fontWeight: 800, lineHeight: 1.15,
          clipPath: "inset(0 " + (100 * (1 - step)) + "% 0 0 round 10px)",
        }}>{second}</div>
      </div>
    </Interactive.Div>
  );
};
