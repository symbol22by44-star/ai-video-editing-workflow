import type {ReactNode} from "react";
import {AbsoluteFill, Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig} from "remotion";

const blue = "#0060E8";
const ink = "#102443";
const move = Easing.bezier(.33, .04, .23, 1);
const slow = Easing.bezier(.42, 0, .32, 1);

const progress = (t: number, start: number, end: number, easing = move) =>
  interpolate(t, [start, end], [0, 1], {easing, extrapolateLeft: "clamp", extrapolateRight: "clamp"});

const Stage = ({title, children}: {title: string; children: ReactNode}) => (
  <AbsoluteFill style={{background: "linear-gradient(148deg, #FFFFFF 28%, #EDF5FF 100%)", overflow: "hidden",
    fontFamily: 'DengXian, "Microsoft YaHei", sans-serif', color: ink}}>
    <Interactive.Div name="章节标题" style={{position: "absolute", left: 93, top: 235, color: blue,
      fontSize: 64, fontWeight: 700, paddingBottom: 23, borderBottom: `4px solid ${blue}`}}>{title}</Interactive.Div>
    {children}
  </AbsoluteFill>
);

export const AgencyResponsibilityRefined = ({title, name, result}: {title: string; name: string; result: string}) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const page = progress(t, 0, .66);
  const selection = progress(t, .25, 1.00, slow);
  const push = progress(t, .58, 1.72, slow);
  const show = progress(t, 1.53, 2.10);
  return (
    <Stage title={title}>
      <Interactive.Div name="委托卡与镜头" style={{position: "absolute", left: 126, right: 126, top: 553,
        padding: "50px 49px 55px", background: "#FFFFFF", border: "2px solid #C7D9F2", borderRadius: 14,
        boxShadow: "0px 25px 55px -32px #17478850", opacity: page,
        translate: `0 ${55 * (1 - page) - 28 * push}px`, scale: .975 + .025 * page + .065 * push}}>
        <Interactive.Div name="选中独家代理" style={{position: "relative", height: 118, overflow: "hidden",
          display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 33px",
          boxSizing: "border-box", background: "#F1F6FF", fontSize: 61, color: blue, fontWeight: 700}}>
          <div style={{position: "absolute", left: 0, right: 0, bottom: 0, height: 6, background: blue,
            transformOrigin: "left", scale: `${selection} 1`}} />
          <span>{name}</span>
          <div style={{display: "grid", placeItems: "center", width: 49, height: 49, background: blue,
            borderRadius: 9, fontSize: 39, lineHeight: 1, color: "#FFFFFF", opacity: selection,
            scale: .87 + .13 * selection}}>✓</div>
        </Interactive.Div>
        <div style={{overflow: "hidden", height: 155, marginTop: 44}}>
          <Interactive.Div name="责任清晰" style={{fontSize: 96, fontWeight: 700, color: ink,
            letterSpacing: -2, opacity: show, translate: `0 ${82 * (1 - show)}px`}}>{result}</Interactive.Div>
        </div>
      </Interactive.Div>
    </Stage>
  );
};

const PromotionRow = ({name, t, at}: {name: string; t: number; at: number}) => {
  const show = progress(t, at, at + .44);
  return <Interactive.Div name={name} style={{height: 114, display: "flex", alignItems: "center", paddingLeft: 81,
    fontSize: 56, fontWeight: 700, borderBottom: "2px solid #BBD6FB",
    opacity: show, translate: `${34 * (1 - show)}px 0`}}>{name}</Interactive.Div>;
};

export const AgencyPromotionRefined = ({title, scenario, conclusion}: {title: string; scenario: string; conclusion: string}) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const first = progress(t, .19, .61);
  const second = progress(t, 1.13, 1.66, slow);
  const third = progress(t, 2.09, 2.62, slow);
  const reply = progress(t, 2.93, 3.48);
  const ending = progress(t, 4.92, 5.58, slow);
  return (
    <Stage title={title}>
      <Interactive.Div name="一般情形" style={{position: "absolute", left: 126, right: 126, top: 503,
        opacity: first * (1 - ending), translate: `0 ${-35 * ending}px`, scale: 1 - .022 * ending}}>
        <Interactive.Div name="情形小标题" style={{fontSize: 36, color: blue, fontWeight: 700,
          height: 72}}>{scenario}</Interactive.Div>
        <div style={{position: "absolute", left: 6, top: 72, width: 4, height: 343, background: "#D0E4FF"}} />
        <div style={{position: "absolute", left: 0, top: 109, width: 16, height: 40, borderRadius: 8, background: blue,
          translate: `0 ${(second + third) * 115}px`, opacity: first}} />
        <PromotionRow name="打广告" t={t} at={.17} />
        <PromotionRow name="推房子" t={t} at={1.10} />
        <PromotionRow name="别人卖掉了" t={t} at={2.07} />
        <Interactive.Div name="结果" style={{marginTop: 38, color: blue, fontSize: 51, fontWeight: 700,
          opacity: reply, translate: `0 ${29 * (1 - reply)}px`}}>推广方没有回报</Interactive.Div>
      </Interactive.Div>
      <Interactive.Div name="总结落版" style={{position: "absolute", left: 126, right: 126, top: 685,
        padding: "52px 20px", background: blue, color: "#FFFFFF", borderRadius: 13, textAlign: "center",
        fontSize: 95, fontWeight: 700, opacity: ending, translate: `0 ${59 * (1 - ending)}px`,
        scale: .97 + .03 * ending}}>{conclusion}</Interactive.Div>
    </Stage>
  );
};
