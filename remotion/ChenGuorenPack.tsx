import {
  AbsoluteFill, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";

const BLUE = "#0060E8";
const INK = "#0D2A54";
const MUTE = "#7A8798";
const LINE = "#DDE6F1";
const WASH = "#F4F8FF";
const RED = "#C8342B";

const SANS = '"Microsoft YaHei", "Noto Sans SC", sans-serif';
const SONG = "MaigeSong, serif";
const NUM = 'InterDemo, "Microsoft YaHei", sans-serif';

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;
const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
const rise = (f: number, a: number, b: number) =>
  interpolate(f, [a, Math.max(a + 1, b)], [0, 1], {...clamp, easing: easeOut});

const Fonts = () => (
  <style>{`
@font-face{font-family:InterDemo;src:url("${staticFile("fonts/inter-400.woff2")}") format("woff2");font-weight:400;}
@font-face{font-family:InterDemo;src:url("${staticFile("fonts/inter-600.woff2")}") format("woff2");font-weight:600;}
@font-face{font-family:InterDemo;src:url("${staticFile("fonts/inter-800.woff2")}") format("woff2");font-weight:800;}
@font-face{font-family:MaigeSong;src:url("${staticFile("maige-motion-title.ttf")}") format("truetype");}
`}</style>
);

const Kicker = ({text, frame, at = 0}: {text: string; frame: number; at?: number}) => {
  const p = rise(frame, at, at + 18);
  return (
    <div style={{
      fontSize: 30, letterSpacing: 4, color: MUTE, fontFamily: SANS,
      opacity: p, transform: `translateY(${(1 - p) * 12}px)`,
    }}>{text}</div>
  );
};

/* ---------------- 01 立牌 ---------------- */
const ShotYear = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const grow = spring({frame, fps, config: {damping: 34, mass: 0.9, stiffness: 70}});
  const nameIn = rise(frame, 30, 60);
  const subIn = rise(frame, 48, 78);

  return (
    <AbsoluteFill style={{fontFamily: SANS}}>
      <div style={{
        position: "absolute", left: 56, top: 640, width: 5, height: 640,
        background: BLUE, transformOrigin: "top center", transform: `scaleY(${Math.min(1, grow * 1.5)})`,
      }} />
      <div style={{position: "absolute", left: 96, top: 636}}>
        <Kicker text="1982 · 底特律" frame={frame} />
      </div>

      <div style={{
        position: "absolute", left: 92, top: 700, fontFamily: NUM, fontWeight: 800,
        fontSize: 260, lineHeight: 0.95, color: INK, letterSpacing: -8,
        fontVariantNumeric: "tabular-nums",
        opacity: Math.min(1, grow * 2),
        transform: `translateY(${(1 - grow) * 30}px)`,
      }}>1982</div>

      <div style={{
        position: "absolute", left: 96, top: 1010, height: 3, width: 260, background: INK,
        transformOrigin: "left center", transform: `scaleX(${rise(frame, 26, 56)})`,
      }} />

      <div style={{
        position: "absolute", left: 92, top: 1058, fontFamily: SONG, fontSize: 76,
        color: INK, letterSpacing: 2, opacity: nameIn,
        transform: `translateY(${(1 - nameIn) * 22}px)`,
      }}>华裔青年 陈果仁</div>

      <div style={{
        position: "absolute", left: 96, top: 1174, fontSize: 34, color: MUTE,
        letterSpacing: 1, opacity: subIn,
      }}>被两个汽车厂工人用球棒打死</div>
    </AbsoluteFill>
  );
};

/* ---------------- 02 判决 ---------------- */
const VERDICT = [
  {k: "监禁", v: "0", unit: "天"},
  {k: "缓刑", v: "3", unit: "年"},
  {k: "罚款", v: "3,000", unit: "美元"},
];

const ShotVerdict = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const head = rise(frame, 0, 20);
  const punch = rise(frame, 120, 150);

  return (
    <AbsoluteFill style={{fontFamily: SANS}}>
      <div style={{
        position: "absolute", left: 56, top: 470, width: 5, height: 104, background: BLUE,
        transformOrigin: "top center", transform: `scaleY(${head})`,
      }} />
      <div style={{position: "absolute", left: 96, top: 456}}>
        <div style={{
          fontFamily: SONG, fontSize: 78, color: INK, letterSpacing: 2, opacity: head,
        }}>判决结果</div>
      </div>

      {VERDICT.map((row, i) => {
        const at = 24 + i * 26;
        const p = spring({frame: frame - at, fps, config: {damping: 30, mass: 0.7, stiffness: 95}});
        const y = 640 + i * 300;
        return (
          <div key={row.k} style={{
            position: "absolute", left: 96, right: 96, top: y, height: 250,
            borderTop: `1px solid ${LINE}`, opacity: p,
            transform: `translateY(${(1 - p) * 26}px)`,
          }}>
            <div style={{
              marginTop: 34, fontSize: 32, color: MUTE, letterSpacing: 3,
            }}>{row.k}</div>
            <div style={{
              display: "flex", alignItems: "baseline", gap: 16, marginTop: 4,
              fontFamily: NUM, fontWeight: 800, fontSize: i === 2 ? 150 : 176,
              lineHeight: 1, color: i === 0 ? BLUE : INK, fontVariantNumeric: "tabular-nums",
              letterSpacing: -4,
            }}>
              {row.v}
              <span style={{fontFamily: SONG, fontSize: 46, letterSpacing: 2, color: INK}}>{row.unit}</span>
            </div>
          </div>
        );
      })}

      <div style={{
        position: "absolute", left: 96, top: 1580, fontFamily: SONG, fontSize: 72,
        color: INK, letterSpacing: 2, opacity: punch,
        transform: `translateY(${(1 - punch) * 20}px)`,
      }}>打死人，<span style={{color: RED}}>罚三千</span></div>
    </AbsoluteFill>
  );
};

/* ---------------- 03 印度裔 ---------------- */
const ShotCompare = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const head = rise(frame, 0, 20);
  const left = spring({frame: frame - 20, fps, config: {damping: 30, mass: 0.7, stiffness: 90}});
  const dots = [0, 1, 2, 3, 4].map((i) =>
    spring({frame: frame - (86 + i * 9), fps, config: {damping: 22, mass: 0.6, stiffness: 120}}));
  const foot = rise(frame, 160, 190);

  return (
    <AbsoluteFill style={{fontFamily: SANS}}>
      <div style={{
        position: "absolute", left: 56, top: 520, width: 5, height: 104, background: BLUE,
        transformOrigin: "top center", transform: `scaleY(${head})`,
      }} />
      <div style={{position: "absolute", left: 96, top: 506}}>
        <div style={{fontFamily: SONG, fontSize: 78, color: INK, letterSpacing: 2, opacity: head}}>看印度裔</div>
      </div>

      <div style={{
        position: "absolute", left: 96, top: 700, opacity: left,
        transform: `translateY(${(1 - left) * 24}px)`,
      }}>
        <div style={{fontSize: 30, color: MUTE, letterSpacing: 3}}>在美国人口占比</div>
        <div style={{
          fontFamily: NUM, fontWeight: 800, fontSize: 190, lineHeight: 1.05,
          color: INK, letterSpacing: -6, fontVariantNumeric: "tabular-nums",
        }}>不到 2<span style={{fontSize: 90}}>%</span></div>
      </div>

      <div style={{position: "absolute", left: 96, right: 96, top: 1010, height: 1, background: LINE}} />

      <div style={{
        position: "absolute", left: 96, top: 1080,
        opacity: Math.min(1, dots[0] * 2),
      }}>
        <div style={{fontSize: 30, color: MUTE, letterSpacing: 3}}>国会里的印度裔议员</div>
        <div style={{display: "flex", alignItems: "center", gap: 22, marginTop: 18}}>
          <div style={{
            fontFamily: NUM, fontWeight: 800, fontSize: 190, lineHeight: 1.05, color: BLUE,
            letterSpacing: -6, fontVariantNumeric: "tabular-nums",
          }}>5</div>
          <div style={{display: "flex", gap: 16, marginLeft: 12}}>
            {dots.map((d, i) => (
              <div key={i} style={{
                width: 44, height: 44, borderRadius: 22, background: BLUE,
                opacity: d, transform: `scale(${0.4 + 0.6 * d})`,
              }} />
            ))}
          </div>
        </div>
      </div>

      <div style={{
        position: "absolute", left: 96, top: 1500, fontFamily: SONG, fontSize: 64,
        color: INK, letterSpacing: 2, opacity: foot, lineHeight: 1.35,
        transform: `translateY(${(1 - foot) * 18}px)`,
      }}>
        英语只是工具<br />
        <span style={{color: BLUE}}>真正厉害的是抱团</span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- 04 三步 ---------------- */
const STEPS = [
  {n: "01", title: "先保命", desc: "跑向有人的地方，大声喊，让路人录像"},
  {n: "02", title: "报警时点名", desc: "明确说你怀疑是仇恨犯罪，让警方记录在案"},
  {n: "03", title: "还手要收住", desc: "对方停手或逃跑，你必须停"},
];

const ShotSteps = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const head = rise(frame, 0, 20);

  return (
    <AbsoluteFill style={{fontFamily: SANS}}>
      <div style={{
        position: "absolute", left: 56, top: 420, width: 5, height: 104, background: BLUE,
        transformOrigin: "top center", transform: `scaleY(${head})`,
      }} />
      <div style={{position: "absolute", left: 96, top: 406}}>
        <div style={{fontFamily: SONG, fontSize: 78, color: INK, letterSpacing: 2, opacity: head}}>真出了事，三件事</div>
      </div>

      {STEPS.map((row, i) => {
        const at = 26 + i * 44;
        const p = spring({frame: frame - at, fps, config: {damping: 30, mass: 0.7, stiffness: 95}});
        const bar = spring({frame: frame - at - 6, fps, config: {damping: 100, mass: 0.8, stiffness: 60}});
        const y = 600 + i * 340;
        return (
          <div key={row.n} style={{
            position: "absolute", left: 96, right: 96, top: y, height: 290,
            background: WASH, borderRadius: 6, opacity: p,
            transform: `translateX(${(1 - p) * 50}px)`, overflow: "hidden",
          }}>
            <div style={{
              position: "absolute", left: 0, top: 0, bottom: 0, width: 6, background: BLUE,
              transformOrigin: "top center", transform: `scaleY(${bar})`,
            }} />
            <div style={{padding: "42px 40px 0 44px"}}>
              <div style={{
                fontFamily: NUM, fontWeight: 800, fontSize: 44, color: BLUE, opacity: 0.95,
              }}>{row.n}</div>
              <div style={{fontFamily: SONG, fontSize: 66, color: INK, marginTop: 6}}>{row.title}</div>
              <div style={{fontSize: 30, color: MUTE, marginTop: 14, lineHeight: 1.5}}>{row.desc}</div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------------- 05 收尾 ---------------- */
const ShotClose = () => {
  const frame = useCurrentFrame();
  const a = rise(frame, 2, 28);
  const strike = rise(frame, 40, 78);
  const b = rise(frame, 52, 88);
  const foot = rise(frame, 92, 120);

  return (
    <AbsoluteFill style={{fontFamily: SANS}}>
      <div style={{
        position: "absolute", left: 56, top: 620, width: 5, height: 520, background: BLUE,
        transformOrigin: "top center", transform: `scaleY(${rise(frame, 0, 26)})`,
      }} />

      <div style={{
        position: "absolute", left: 92, top: 640, fontFamily: SONG, fontSize: 88,
        color: MUTE, letterSpacing: 2, opacity: a,
        transform: `translateY(${(1 - a) * 20}px)`,
      }}>
        <span style={{position: "relative", display: "inline-block"}}>
          输掉一场官司
          <span style={{
            position: "absolute", left: -8, right: -8, top: 44, height: 7, background: BLUE,
            transformOrigin: "left center", transform: `scaleX(${strike})`,
          }} />
        </span>
      </div>

      <div style={{
        position: "absolute", left: 92, top: 790, fontFamily: SONG, fontSize: 88,
        color: INK, letterSpacing: 2, opacity: b,
        transform: `translateY(${(1 - b) * 24}px)`,
      }}>换来一张保护网</div>

      <div style={{
        position: "absolute", left: 96, top: 1010, fontSize: 32, color: MUTE,
        letterSpacing: 1.5, opacity: foot, lineHeight: 1.7,
      }}>从那以后，亚裔社团遍地开花<br />打亚裔的案子，再也不是没人管</div>
    </AbsoluteFill>
  );
};

/* ---------------- 总装 ---------------- */
export const ChenGuorenPack = () => {
  const frame = useCurrentFrame();
  const at = [150, 420, 660, 930];

  return (
    <AbsoluteFill style={{backgroundColor: "#FFFFFF", color: INK, overflow: "hidden"}}>
      <Fonts />
      <Sequence from={0} durationInFrames={150}><ShotYear /></Sequence>
      <Sequence from={150} durationInFrames={270}><ShotVerdict /></Sequence>
      <Sequence from={420} durationInFrames={240}><ShotCompare /></Sequence>
      <Sequence from={660} durationInFrames={270}><ShotSteps /></Sequence>
      <Sequence from={930} durationInFrames={180}><ShotClose /></Sequence>

      {at.map((t) => {
        const p = interpolate(frame, [t, t + 12], [0, 1], {...clamp, easing: easeOut});
        return frame >= t && frame <= t + 12 ? (
          <div key={t} style={{
            position: "absolute", left: 0, right: 0, top: 960, height: 4, background: BLUE,
            opacity: Math.sin(p * Math.PI), transform: `scaleX(${p})`, transformOrigin: "left center",
          }} />
        ) : null;
      })}

      <div style={{position: "absolute", left: 96, right: 96, bottom: 72, height: 2, background: LINE}}>
        <div style={{height: 2, background: BLUE, width: `${(frame / 1110) * 100}%`}} />
      </div>
    </AbsoluteFill>
  );
};
