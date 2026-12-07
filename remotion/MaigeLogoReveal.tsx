import {AbsoluteFill, Easing, Img, Interactive, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import motion from "./maige-logo-motion.json";

type RevealProps = {
  readonly name: string;
  readonly serviceLine: string;
  readonly accent: string;
  readonly avatar: string;
};

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

const smoothSample = (samples: readonly number[], frame: number) => {
  const t = Math.max(0, Math.min(frame, samples.length - 1));
  const i = Math.min(Math.floor(t), samples.length - 2);
  const a = samples[i];
  const b = samples[i + 1];
  const delta = b - a;
  const tangent = (left: number, right: number) =>
    left * right > 0 ? (2 * left * right) / (left + right) : 0;
  const m0 = tangent(i > 0 ? a - samples[i - 1] : delta, delta);
  const m1 = tangent(delta, i + 2 < samples.length ? samples[i + 2] - b : delta);
  const u = t - i;

  // Keep the slope continuous between samples without overshooting at the bounce.
  return a + u * (m0 + u * (3 * delta - 2 * m0 - m1 + u * (m0 + m1 - 2 * delta)));
};

const Trail = ({y, length, opacity, accent, unit}: {
  y: number;
  length: number;
  opacity: number;
  accent: string;
  unit: number;
}) => (
  <div aria-hidden style={{
    position: "absolute",
    width: 1.8 * unit,
    height: length * unit,
    left: "50%",
    top: y * unit,
    translate: "-50% 0",
    borderRadius: 999,
    background: `linear-gradient(transparent, ${accent} 24%, ${accent} 76%, transparent)`,
    opacity,
  }} />
);

export const MaigeLogoReveal = ({name, serviceLine, accent, avatar}: RevealProps) => {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  const tick = frame * motion.referenceFps / fps;
  const unit = height / motion.referenceHeight;
  const dotWidth = interpolate(tick, motion.dotSizeFrames, motion.dotWidth, clamp);
  const dotHeight = interpolate(tick, motion.dotSizeFrames, motion.dotHeight, clamp);

  return (
    <AbsoluteFill style={{overflow: "hidden", background: "#FAFAFA", color: "#141414", fontFamily: '"Microsoft YaHei", sans-serif'}}>
      <Trail unit={unit} accent={accent}
        y={interpolate(tick, [9, 12, 14, 16], [24, 36, 108, 179], clamp)}
        length={interpolate(tick, [9, 12, 14, 16, 17], [11, 111, 83, 12, 0], clamp)}
        opacity={interpolate(tick, [8, 10, 13, 16, 17], [0, .25, .35, .15, 0], clamp)}
      />
      <Trail unit={unit} accent={accent}
        y={interpolate(tick, [19, 24, 28, 30], [477, 410, 372, 366], clamp)}
        length={interpolate(tick, [19, 23, 28, 30], [3, 29, 10, 0], clamp)}
        opacity={interpolate(tick, [18, 22, 25, 30], [0, .27, .32, 0], clamp)}
      />
      <Trail unit={unit} accent={accent}
        y={interpolate(tick, [39, 42, 46, 50], [115, 118, 176, 234], clamp)}
        length={interpolate(tick, [39, 44, 47, 50, 51], [3, 52, 39, 3, 0], clamp)}
        opacity={interpolate(tick, [38, 42, 47, 51], [0, .28, .30, 0], clamp)}
      />

      <Interactive.Div name="圆点下坠与回弹" style={{
        position: "absolute",
        width: dotWidth * unit,
        height: dotHeight * unit,
        left: "50%",
        top: smoothSample(motion.dotY, tick) * unit,
        translate: "-50% -50%",
        borderRadius: "50%",
        backgroundColor: accent,
        opacity: interpolate(tick, [47.2, 48.7], [1, 0], clamp),
      }} />

      <Interactive.Div name="头像圆形展开" style={{
        position: "absolute",
        left: "50%",
        top: 300 * unit,
        translate: "-50% -50%",
        width: 100 * unit,
        height: 100 * unit,
        borderRadius: "50%",
        overflow: "hidden",
        backgroundColor: accent,
        boxShadow: `inset 0 0 0 ${1.3 * unit}px ${accent}`,
        scale: interpolate(tick, [47, 48, 51, 55.5, 59], [.20, .43, .68, 1.015, 1], {
          ...clamp, easing: Easing.bezier(.28, .08, .36, .96),
        }),
        opacity: interpolate(tick, [47, 48], [0, 1], clamp),
      }}>
        <Img
          src={staticFile(avatar)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: "grayscale(.38) contrast(1.06)",
            opacity: interpolate(tick, [47.3, 49.3], [0, 1], clamp),
          }}
        />
      </Interactive.Div>

      <Interactive.Div name="头像外侧弧线" style={{
        position: "absolute", left: "50%", top: 300 * unit, translate: "-50% -50%",
        width: 109 * unit, height: 109 * unit, boxSizing: "border-box", borderRadius: "50%",
        border: `${.8 * unit}px solid transparent`, borderTopColor: accent, borderRightColor: accent,
        opacity: interpolate(tick, [53, 57, 66], [0, .40, 0], clamp),
        rotate: `${interpolate(tick, [53, 66], [-87, 46], clamp)}deg`,
      }} />

      <Interactive.Div name="品牌字样跟随回弹" style={{
        position: "absolute",
        top: smoothSample(motion.titleY, tick - 17) * unit,
        left: 0,
        right: 0,
        translate: "0 -50%",
        fontSize: 22 * unit,
        letterSpacing: -.65 * unit,
        textAlign: "center",
        fontWeight: 800,
        opacity: interpolate(tick, [16.4, 17.3], [0, 1], clamp),
      }}>
        {name}
      </Interactive.Div>

      <Interactive.Div name="底部品牌短句" style={{
        position: "absolute", left: 0, right: 0, bottom: 23 * unit, textAlign: "center",
        fontSize: 9 * unit, fontWeight: 700,
      }}>
        {serviceLine}
      </Interactive.Div>
    </AbsoluteFill>
  );
};

export const MaigeLogoRevealDemo = () => {
  const {fps} = useVideoConfig();
  return (
    <>
      <Sequence name="麦哥蓝" from={0} durationInFrames={4 * fps}>
        <MaigeLogoReveal name="希腊麦哥" serviceLine="专业看希腊" accent="#0066DF" avatar="maige-reveal-portrait-1.jpg" />
      </Sequence>
      <Sequence name="暖金" from={4 * fps} durationInFrames={4 * fps}>
        <MaigeLogoReveal name="希腊麦哥" serviceLine="专业看希腊" accent="#C39153" avatar="maige-reveal-portrait-2.jpg" />
      </Sequence>
      <Sequence name="暖棕" from={8 * fps} durationInFrames={4 * fps}>
        <MaigeLogoReveal name="希腊麦哥" serviceLine="专业看希腊" accent="#78533F" avatar="maige-reveal-portrait-3.jpg" />
      </Sequence>
      <Sequence name="玫粉" from={12 * fps} durationInFrames={4 * fps}>
        <MaigeLogoReveal name="希腊麦哥" serviceLine="专业看希腊" accent="#E95398" avatar="maige-reveal-portrait-4.jpg" />
      </Sequence>
    </>
  );
};
