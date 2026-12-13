import {
  AbsoluteFill, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";

const BLUE = "#0060E8";
const INK = "#0D2A54";
const MUTED = "#7A8798";
const RULE = "#CFDCEC";

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

const rise = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, Math.max(from + 1, to)], [0, 1],
    {...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1)});

// 承诺 3.5% / 实际 1%–1.8%，纵向高度按 150px 每百分点
const PX = 150;
const BASE = 1060;
const PROMISED = 3.5;
const ACTUAL_HIGH = 1.8;
const ACTUAL_LOW = 1.0;

export type YieldGapProps = {
  readonly kicker: string;
  readonly title: string;
  readonly promisedLabel: string;
  readonly actualLabel: string;
  readonly closing: string;
  readonly accent: string;
  readonly transparent: boolean;
};

export const MaigeYieldGap = ({
  kicker, title, promisedLabel, actualLabel, closing, accent, transparent,
}: YieldGapProps) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const springCfg = {damping: 30, mass: 0.7, stiffness: 90};
  const growPromised = spring({frame: frame - 14, fps, config: springCfg});
  const growActual = spring({frame: frame - 92, fps, config: springCfg});

  const kickerIn = rise(frame, 0, 16);
  const titleIn = rise(frame, 6, 26);
  const lineIn = rise(frame, 150, 176);
  const bracketIn = rise(frame, 158, 190);
  const closingIn = rise(frame, 186, 214);

  const hPromised = PROMISED * PX * growPromised;
  const hActual = ACTUAL_HIGH * PX * growActual;
  const hLow = ACTUAL_LOW * PX * growActual;

  const promisedValue = (PROMISED * growPromised).toFixed(1);
  const actualHighValue = (ACTUAL_HIGH * growActual).toFixed(1);
  const actualLowValue = (ACTUAL_LOW * growActual).toFixed(1);

  const promisedTop = BASE - hPromised;
  const actualTop = BASE - hActual;

  return (
    <AbsoluteFill style={{
      backgroundColor: transparent ? "rgba(0,0,0,0)" : "#FFFFFF",
      fontFamily: '"Microsoft YaHei", "Noto Sans SC", sans-serif',
      color: INK,
    }}>
      <style>{`@font-face{font-family:MaigeSong;src:url("${staticFile("maige-motion-title.ttf")}") format("truetype");}`}</style>

      {/* 品牌蓝竖条 */}
      <div style={{
        position: "absolute", left: 56, top: 150, width: 5, height: 640,
        background: accent, opacity: kickerIn, transformOrigin: "top center",
        transform: `scaleY(${kickerIn})`,
      }} />

      {/* 眉标 */}
      <div style={{
        position: "absolute", left: 96, top: 142, fontSize: 28, letterSpacing: 3,
        color: MUTED, opacity: kickerIn, transform: `translateY(${(1 - kickerIn) * 14}px)`,
      }}>{kicker}</div>

      {/* 标题 */}
      <div style={{
        position: "absolute", left: 92, top: 192, fontFamily: "MaigeSong, serif",
        fontSize: 74, lineHeight: 1.1, letterSpacing: 1,
        opacity: titleIn, transform: `translateY(${(1 - titleIn) * 20}px)`,
      }}>{title}</div>

      {/* 承诺高度虚线 */}
      <div style={{
        position: "absolute", left: 200, top: BASE - PROMISED * PX, width: 720,
        borderTop: `2px dashed ${RULE}`, opacity: lineIn,
        transform: `scaleX(${lineIn})`, transformOrigin: "left center",
      }} />

      {/* 承诺柱 */}
      <div style={{
        position: "absolute", left: 300, width: 190, top: promisedTop, height: Math.max(hPromised, 0.01),
        background: accent, borderRadius: "10px 10px 0 0",
      }} />

      {/* 实际柱：1.0 实心 + 1.0~1.8 斜纹区间 */}
      <div style={{
        position: "absolute", left: 620, width: 190, top: actualTop, height: Math.max(hActual, 0.01),
        borderRadius: "10px 10px 0 0", overflow: "hidden",
        background: `repeating-linear-gradient(45deg, ${INK} 0 8px, #3A5A85 8px 16px)`,
        opacity: 0.92,
      }}>
        <div style={{
          position: "absolute", left: 0, right: 0, bottom: 0, height: Math.max(hLow, 0.01),
          background: INK,
        }} />
      </div>

      {/* 基线与刻度 */}
      <div style={{position: "absolute", left: 200, top: BASE, width: 720, height: 2, background: INK, opacity: lineIn}} />

      {/* 数值 */}
      <div style={{
        position: "absolute", left: 300, width: 190, top: promisedTop - 92, textAlign: "center",
        fontVariantNumeric: "tabular-nums", fontSize: 86, fontWeight: 800, color: accent,
        opacity: Math.min(1, growPromised * 3),
      }}>{promisedValue}<span style={{fontSize: 42, fontWeight: 700}}>%</span></div>

      <div style={{
        position: "absolute", left: 565, width: 300, top: actualTop - 78, textAlign: "center",
        fontVariantNumeric: "tabular-nums", fontSize: 56, fontWeight: 800, color: INK,
        whiteSpace: "nowrap", opacity: Math.min(1, growActual * 3),
      }}>{actualLowValue}–{actualHighValue}<span style={{fontSize: 30, fontWeight: 700}}>%</span></div>

      {/* 轴标签 */}
      <div style={{
        position: "absolute", left: 300, width: 190, top: BASE + 22, textAlign: "center",
        fontSize: 34, letterSpacing: 2, color: MUTED, opacity: lineIn,
      }}>{promisedLabel}</div>
      <div style={{
        position: "absolute", left: 620, width: 190, top: BASE + 22, textAlign: "center",
        fontSize: 34, letterSpacing: 2, color: MUTED, opacity: lineIn,
      }}>{actualLabel}</div>

      {/* 差额标注 */}
      <div style={{
        position: "absolute", left: 543, top: BASE - PROMISED * PX, width: 2,
        height: (PROMISED - ACTUAL_HIGH) * PX * bracketIn, background: INK,
      }} />
      <div style={{
        position: "absolute", left: 533, top: BASE - PROMISED * PX, width: 22, height: 2,
        background: INK, opacity: bracketIn,
      }} />
      <div style={{
        position: "absolute", left: 533, top: BASE - ACTUAL_HIGH * PX, width: 22, height: 2,
        background: INK, opacity: bracketIn,
      }} />
      <div style={{
        position: "absolute", left: 566, top: BASE - (PROMISED + ACTUAL_HIGH) / 2 * PX - 42,
        opacity: bracketIn, transform: `translateX(${(1 - bracketIn) * -10}px)`,
      }}>
        <div style={{fontSize: 44, fontWeight: 800, fontVariantNumeric: "tabular-nums", lineHeight: 1}}>
          {(PROMISED - ACTUAL_HIGH).toFixed(1)}
        </div>
        <div style={{fontSize: 21, color: MUTED, marginTop: 4, letterSpacing: 1}}>个百分点</div>
      </div>

      {/* 落句 */}
      <div style={{
        position: "absolute", left: 96, right: 96, top: 1246,
        fontFamily: "MaigeSong, serif", fontSize: 58, lineHeight: 1.25, letterSpacing: 1,
        opacity: closingIn, transform: `translateY(${(1 - closingIn) * 18}px)`,
      }}>{closing}</div>
    </AbsoluteFill>
  );
};
