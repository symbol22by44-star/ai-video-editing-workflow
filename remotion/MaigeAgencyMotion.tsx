import type {CSSProperties, ReactNode} from "react";
import {AbsoluteFill, Easing, Interactive, interpolate, staticFile, useCurrentFrame, useVideoConfig} from "remotion";

type ResponsibilityProps = {readonly title: string; readonly selected: string; readonly result: string; readonly accent: string};
type PromotionProps = {readonly title: string; readonly scenario: string; readonly conclusion: string; readonly accent: string};

const limit = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;
const camera = Easing.bezier(.52, 0, .26, 1);
const settle = Easing.bezier(.22, .86, .27, 1);
const song = 'MaigeAgencySong, "Microsoft YaHei", serif';
const wash = "#F2F7FF";

const Board = ({accent, children}: {accent: string; children: ReactNode}) => (
  <AbsoluteFill style={{overflow: "hidden", backgroundColor: wash, color: accent, fontFamily: '"Microsoft YaHei", sans-serif'}}>
    <style>{`@font-face {font-family: MaigeAgencySong; src: url("${staticFile("maige-motion-title.ttf")}");}`}</style>
    <div style={{position: "absolute", top: 108, left: 88, width: 130, height: 8, backgroundColor: accent}} />
    <div style={{position: "absolute", top: 460, left: 88, right: 88, borderTop: `2px solid ${accent}27`}} />
    <div style={{position: "absolute", bottom: 277, left: 88, right: 88, borderTop: `2px solid ${accent}27`}} />
    {children}
  </AbsoluteFill>
);

export const MaigeAgencyResponsibility = ({title, selected, result, accent}: ResponsibilityProps) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const arrive = interpolate(t, [0, .56], [0, 1], {...limit, easing: settle});
  const choose = interpolate(t, [3.25, 3.73], [0, 1], {...limit, easing: settle});
  const push = interpolate(t, [3.44, 4.54], [0, 1], {...limit, easing: camera});
  const confirm = interpolate(t, [4.90, 5.27], [0, 1], {...limit, easing: settle});

  return (
    <Board accent={accent}>
      <Interactive.Div name="主题" style={{
        position: "absolute", left: 88, top: 207, fontFamily: song, fontSize: 103, lineHeight: 1.1,
        opacity: arrive, translate: `0px ${24 * (1 - arrive)}px`,
      }}>{title}</Interactive.Div>
      <Interactive.Div name="委托文件与镜头" style={{
        position: "absolute", left: 112, top: 535, width: 856, height: 531,
        background: "#FFFFFF", border: `2px solid ${accent}42`, boxSizing: "border-box", borderRadius: 17,
        boxShadow: `0 28px 46px -31px ${accent}73`,
        transformOrigin: "50% 47%", opacity: arrive,
        translate: `0px ${57 * (1 - arrive) - 9 * push}px`, scale: .975 + .025 * arrive + .064 * push,
      }}>
        <div style={{position: "absolute", top: 58, left: 58, fontSize: 41, fontWeight: 700}}>代理方式</div>
        <div style={{position: "absolute", top: 132, left: 58, right: 58, height: 2, backgroundColor: `${accent}24`}} />
        <Interactive.Div name="选中独家代理" style={{
          position: "absolute", top: 172, left: 58, right: 58, height: 132,
          display: "flex", alignItems: "center", justifyContent: "space-between", boxSizing: "border-box",
          padding: "0 32px", border: `3px solid ${accent}`, borderRadius: 13,
          overflow: "hidden", fontSize: 57, fontWeight: 700,
        }}>
          <div style={{position: "absolute", inset: 0, backgroundColor: accent,
            transformOrigin: "left center", scale: `${choose} 1`}} />
          <span style={{position: "relative", color: choose > .56 ? "#FFFFFF" : accent}}>{selected}</span>
          <span style={{position: "relative", color: "#FFFFFF", opacity: choose, fontSize: 60, lineHeight: 1}}>✓</span>
        </Interactive.Div>
        <Interactive.Div name="责任清晰" style={{
          position: "absolute", top: 357, left: 58, right: 58, borderLeft: `7px solid ${accent}`,
          paddingLeft: 25, fontFamily: song, fontSize: 87, lineHeight: 1.25,
          opacity: confirm, translate: `0px ${21 * (1 - confirm)}px`,
        }}>{result}</Interactive.Div>
      </Interactive.Div>
    </Board>
  );
};

const Step = ({name, at, top, text, accent, nextAt}: {
  name: string; at: number; top: number; text: string; accent: string; nextAt: number;
}) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const show = interpolate(t, [at, at + .26], [0, 1], {...limit, easing: settle});
  const next = interpolate(t, [nextAt, nextAt + .18], [0, 1], limit);
  return (
    <Interactive.Div name={name} style={{
      position: "absolute", top, left: 120, right: 120, height: 102, borderRadius: 12,
      display: "flex", alignItems: "center", paddingLeft: 32, gap: 24,
      boxSizing: "border-box", backgroundColor: show > .75 && next < .5 ? accent : "#FFFFFF",
      color: show > .75 && next < .5 ? "#FFFFFF" : accent, border: `2px solid ${accent}72`,
      fontSize: 54, fontWeight: 700, opacity: show, translate: `0px ${25 * (1 - show)}px`,
    }}>
      <span style={{width: 18, height: 18, border: "3px solid currentColor", borderRadius: "50%"}} />
      {text}
    </Interactive.Div>
  );
};

export const MaigeAgencyPromotion = ({title, scenario, conclusion, accent}: PromotionProps) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const intro = interpolate(t, [0, .48], [0, 1], {...limit, easing: settle});
  const reveal = interpolate(t, [3.92, 4.36], [0, 1], {...limit, easing: settle});
  const push = interpolate(t, [4.08, 5.00], [0, 1], {...limit, easing: camera});
  const outcome = interpolate(t, [5.92, 6.30], [0, 1], {...limit, easing: settle});
  const drawLine: CSSProperties = {position: "absolute", left: 165, top: 621, width: 3,
    height: interpolate(t, [1.2, 3.15], [0, 284], {...limit, easing: camera}), background: `${accent}85`};
  return (
    <Board accent={accent}>
      <Interactive.Div name="主题" style={{position: "absolute", left: 88, top: 207,
        fontFamily: song, fontSize: 103, lineHeight: 1.1, opacity: intro}}>{title}</Interactive.Div>
      <Interactive.Div name="推广顺序与镜头" style={{position: "absolute", inset: 0,
        transformOrigin: "47% 61%", scale: 1 + .058 * push, opacity: 1 - outcome,
        translate: `0px ${9 * push - 36 * outcome}px`}}>
        <Interactive.Div name="情形" style={{position: "absolute", left: 123, top: 514,
          fontSize: 40, fontWeight: 700, opacity: intro}}>{scenario}</Interactive.Div>
        <div style={drawLine} />
        <Step name="打广告" at={1.18} nextAt={2.14} top={595} text="打广告" accent={accent} />
        <Step name="推房子" at={2.14} nextAt={3.10} top={716} text="推房子" accent={accent} />
        <Step name="别人卖掉了" at={3.10} nextAt={3.92} top={837} text="别人卖掉了" accent={accent} />
        <Interactive.Div name="推广回报" style={{position: "absolute", left: 124, top: 974, right: 120,
          fontFamily: song, fontSize: 61, opacity: reveal,
          translate: `0px ${19 * (1 - reveal)}px`}}>推广方没有回报</Interactive.Div>
      </Interactive.Div>
      <Interactive.Div name="签独家约" style={{position: "absolute", left: 112, top: 686, right: 112,
        padding: "58px 0", background: accent, color: "#FFFFFF", textAlign: "center", fontFamily: song,
        fontSize: 104, lineHeight: 1.14, borderRadius: 14, opacity: outcome,
        translate: `0px ${34 * (1 - outcome)}px`}}>{conclusion}</Interactive.Div>
    </Board>
  );
};
