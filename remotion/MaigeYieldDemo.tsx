import {
  AbsoluteFill, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import {MaigeYieldGap} from "./MaigeYieldGap";

const BLUE = "#0060E8";
const INK = "#0D2A54";
const MUTE = "#7A8798";
const LINE = "#DDE6F1";
const WASH = "#F4F8FF";

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;
const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
const rise = (f: number, a: number, b: number) =>
  interpolate(f, [a, Math.max(a + 1, b)], [0, 1], {...clamp, easing: easeOut});

const SANS = '"Microsoft YaHei", "Noto Sans SC", sans-serif';
const SONG = "MaigeSong, serif";
const NUM = 'InterDemo, "Microsoft YaHei", sans-serif';

const Fonts = () => (
  <style>{`
@font-face{font-family:InterDemo;src:url("${staticFile("fonts/inter-400.woff2")}") format("woff2");font-weight:400;}
@font-face{font-family:InterDemo;src:url("${staticFile("fonts/inter-600.woff2")}") format("woff2");font-weight:600;}
@font-face{font-family:InterDemo;src:url("${staticFile("fonts/inter-800.woff2")}") format("woff2");font-weight:800;}
@font-face{font-family:MaigeSong;src:url("${staticFile("maige-motion-title.ttf")}") format("truetype");}
`}</style>
);

const Shift = ({dy, children}: {dy: number; children: React.ReactNode}) => (
  <div style={{position: "absolute", inset: 0, transform: `translateY(${dy}px)`}}>{children}</div>
);

/* ---------- 镜头 1：份额立牌 ---------- */
const ShotShare = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const grow = spring({frame, fps, config: {damping: 34, mass: 0.9, stiffness: 70}});
  const value = (0.667 * grow).toFixed(3);
  const rule = rise(frame, 34, 62);
  const titleIn = rise(frame, 42, 74);
  const subIn = rise(frame, 62, 92);

  return (
    <AbsoluteFill style={{padding: "0 96px", boxSizing: "border-box"}}>
      <div style={{
        position: "absolute", left: 56, top: 300, width: 5, height: 560,
        background: BLUE, transformOrigin: "top center", transform: `scaleY(${Math.min(1, grow * 1.6)})`,
      }} />
      <div style={{
        position: "absolute", left: 96, top: 296, fontSize: 28, letterSpacing: 3,
        color: MUTE, fontFamily: SANS, opacity: rise(frame, 0, 18),
      }}>希腊 · 雅典 · 酒店份额</div>

      <div style={{
        position: "absolute", left: 92, top: 360, display: "flex", alignItems: "baseline",
        fontFamily: NUM, fontWeight: 800, fontSize: 208, lineHeight: 1, color: BLUE,
        fontVariantNumeric: "tabular-nums", letterSpacing: -6,
      }}>
        <span>{value}</span>
        <span style={{fontSize: 96, marginLeft: 8, letterSpacing: 0}}>%</span>
      </div>

      <div style={{
        position: "absolute", left: 96, top: 660, height: 3, width: 240,
        background: INK, transformOrigin: "left center", transform: `scaleX(${rule})`,
      }} />

      <div style={{
        position: "absolute", left: 92, top: 706, fontFamily: SONG, fontSize: 62,
        color: INK, letterSpacing: 1, opacity: titleIn,
        transform: `translateY(${(1 - titleIn) * 22}px)`,
      }}>你在整栋楼里的份额</div>

      <div style={{
        position: "absolute", left: 96, top: 812, fontSize: 32, color: MUTE,
        fontFamily: SANS, letterSpacing: 1, opacity: subIn,
        transform: `translateY(${(1 - subIn) * 16}px)`,
      }}>没有独立房号 · 没有独立房本 · 没有独立土地登记</div>
    </AbsoluteFill>
  );
};

/* ---------- 镜头 3：四层风险清单 ---------- */
const ROWS = [
  {n: "01", title: "可信度", desc: "数据是包装出来的"},
  {n: "02", title: "经营", desc: "分红靠卖方自己报"},
  {n: "03", title: "大修与税", desc: "条款没写谁出钱"},
  {n: "04", title: "产权与退出", desc: "0.667% 换不到一间房"},
];

const ShotRisks = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const head = rise(frame, 0, 22);

  return (
    <AbsoluteFill style={{fontFamily: SANS}}>
      <div style={{
        position: "absolute", left: 56, top: 188, width: 5, height: 84, background: BLUE,
        transformOrigin: "top center", transform: `scaleY(${head})`,
      }} />
      <div style={{
        position: "absolute", left: 96, top: 176, fontFamily: SONG, fontSize: 72,
        color: INK, letterSpacing: 2, opacity: head,
        transform: `translateY(${(1 - head) * 18}px)`,
      }}>四层风险</div>
      <div style={{
        position: "absolute", left: 96, top: 268, fontSize: 28, color: MUTE,
        letterSpacing: 2, opacity: head,
      }}>一层比一层往下</div>

      {ROWS.map((row, i) => {
        const at = 34 + i * 34;
        const p = spring({frame: frame - at, fps, config: {damping: 30, mass: 0.7, stiffness: 95}});
        const y = 400 + i * 196;
        const barP = spring({frame: frame - at - 8, fps, config: {damping: 100, mass: 0.8, stiffness: 60}});
        return (
          <div key={row.n} style={{
            position: "absolute", left: 96, right: 96, top: y, height: 150,
            display: "flex", alignItems: "center", gap: 34, boxSizing: "border-box",
            paddingLeft: 34, borderRadius: 4,
            background: WASH, opacity: p,
            transform: `translateX(${(1 - p) * 46}px)`,
          }}>
            <div style={{
              position: "absolute", left: 0, top: 0, bottom: 0, width: 5, background: BLUE,
              transformOrigin: "top center", transform: `scaleY(${barP})`,
            }} />
            <div style={{fontFamily: NUM, fontWeight: 800, fontSize: 40, color: BLUE, opacity: 0.95}}>{row.n}</div>
            <div style={{display: "flex", flexDirection: "column", gap: 8}}>
              <div style={{fontFamily: SONG, fontSize: 52, color: INK, lineHeight: 1}}>{row.title}</div>
              <div style={{fontSize: 27, color: MUTE, letterSpacing: 1}}>{row.desc}</div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------- 镜头 4：结论 ---------- */
const ShotVerdict = () => {
  const frame = useCurrentFrame();
  const line1 = rise(frame, 4, 30);
  const strike = rise(frame, 42, 78);
  const line2 = rise(frame, 54, 88);
  const foot = rise(frame, 92, 120);

  return (
    <AbsoluteFill style={{padding: "0 96px", boxSizing: "border-box", fontFamily: SANS}}>
      <div style={{
        position: "absolute", left: 56, top: 420, width: 5, height: 360, background: BLUE,
        transformOrigin: "top center", transform: `scaleY(${rise(frame, 0, 26)})`,
      }} />

      <div style={{
        position: "absolute", left: 92, top: 440, fontFamily: SONG, fontSize: 96,
        color: MUTE, letterSpacing: 2, opacity: line1,
        transform: `translateY(${(1 - line1) * 20}px)`,
      }}>
        <span style={{position: "relative", display: "inline-block"}}>
          所有保障
          <span style={{
            position: "absolute", left: -6, right: -6, top: 46, height: 6, background: BLUE,
            transformOrigin: "left center", transform: `scaleX(${strike})`,
          }} />
        </span>
      </div>

      <div style={{
        position: "absolute", left: 92, top: 570, fontFamily: SONG, fontSize: 96,
        color: INK, letterSpacing: 2, opacity: line2,
        transform: `translateY(${(1 - line2) * 24}px)`,
      }}>都只是卖方的一句话</div>

      <div style={{
        position: "absolute", left: 96, top: 742, fontSize: 31, color: MUTE,
        letterSpacing: 1.5, opacity: foot,
      }}>没有银行保函 · 没有托管账户 · 没有独立审计权</div>
    </AbsoluteFill>
  );
};

/* ---------- 总装 ---------- */
export const MaigeYieldDemo = () => {
  const frame = useCurrentFrame();
  const wipe = (a: number) =>
    interpolate(frame, [a, a + 12], [0, 1], {...clamp, easing: easeOut});

  return (
    <AbsoluteFill style={{backgroundColor: "#FFFFFF", color: INK, overflow: "hidden"}}>
      <Fonts />

      <Sequence from={0} durationInFrames={135}>
        <Shift dy={146}><ShotShare /></Shift>
      </Sequence>

      <Sequence from={135} durationInFrames={240}>
        <MaigeYieldGap
          kicker="希腊 · 酒店份额 · 年化收益"
          title="承诺与实际的差距"
          promisedLabel="卖方承诺"
          actualLabel="希腊实际"
          closing="3.5% 从哪来？"
          accent={BLUE}
          transparent={false}
        />
      </Sequence>

      <Sequence from={375} durationInFrames={240}>
        <Shift dy={62}><ShotRisks /></Shift>
      </Sequence>

      <Sequence from={615} durationInFrames={180}>
        <Shift dy={100}><ShotVerdict /></Shift>
      </Sequence>

      {/* 转场：蓝色横扫线 */}
      {[135, 375, 615].map((at) => {
        const p = wipe(at);
        const on = frame >= at && frame <= at + 12;
        return on ? (
          <div key={at} style={{
            position: "absolute", left: 0, right: 0, top: 720, height: 4,
            background: BLUE, opacity: Math.sin(p * Math.PI),
            transform: `scaleX(${p})`, transformOrigin: "left center",
          }} />
        ) : null;
      })}

      {/* 页脚进度 */}
      <div style={{
        position: "absolute", left: 96, right: 96, bottom: 64, height: 2, background: LINE,
      }}>
        <div style={{
          height: 2, background: BLUE, width: `${(frame / 795) * 100}%`,
        }} />
      </div>
    </AbsoluteFill>
  );
};
