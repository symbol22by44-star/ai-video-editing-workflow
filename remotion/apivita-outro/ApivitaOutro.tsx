import {Audio} from '@remotion/media';
import type {CSSProperties} from 'react';
import {
  AbsoluteFill, Easing, Interactive, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig,
} from 'remotion';
import {z} from 'zod';

export const outroSchema = z.object({
  brand: z.string(),
  englishLine: z.string(),
  philosophy: z.string(),
  sourcing: z.string(),
  invitation: z.string(),
});
type OutroProps = z.infer<typeof outroSchema>;

// The palette, motif and copy come from the supplied 360×480 artwork.
const color = {cream: '#F6F2E8', ink: '#222220', honey: '#E9A523', olive: '#626D48', line: '#CDB28B'};
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const settle = Easing.bezier(.22, .67, .27, 1);
const font = '"Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const latin = '"Segoe UI", Arial, sans-serif';

const centered: CSSProperties = {position: 'absolute', left: 0, right: 0, textAlign: 'center'};
const svgFrame: CSSProperties = {display: 'block', position: 'absolute', width: '100%', height: '100%'};

const CreamWash = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: '#EADDC6'}}>
      <AbsoluteFill style={{backgroundColor: color.cream,
        opacity: interpolate(frame, [0, .56 * fps], [0, 1], {...clamp, easing: settle})}} />
    </AbsoluteFill>
  );
};

const honeycombPaths = [
  'M14 54 l14 -24 h28 l14 24 -14 24 h-28 Z',
  'M-28 30 l14 -24 h28 l14 24 -14 24 h-28 Z',
  'M14 6 l14 -24 h28 l14 24 -14 24 h-28 Z',
  'M-28 78 l14 -24 h28 l14 24 -14 24 h-28 Z',
  'M332 426 l14 -24 h28 l14 24 -14 24 h-28 Z',
  'M290 402 l14 -24 h28 l14 24 -14 24 h-28 Z',
  'M332 378 l14 -24 h28 l14 24 -14 24 h-28 Z',
  'M290 450 l14 -24 h28 l14 24 -14 24 h-28 Z',
];

const Honeycomb = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const halo = interpolate(frame, [0, .14 * fps, .57 * fps], [.78, 1.035, 1],
    {...clamp, easing: Easing.inOut(Easing.sin)});
  return (
    <svg aria-hidden viewBox="0 0 360 480" style={svgFrame}>
      <circle cx="180" cy="133" r={53 * halo} fill={color.honey}
        opacity={interpolate(frame, [0, .44 * fps], [0, .115], {...clamp, easing: settle})} />
      <g fill="none" stroke={color.line} strokeWidth="1.02" strokeLinejoin="round" strokeLinecap="round">
        {honeycombPaths.map((path, index) => {
          const delay = (index < 4 ? index * .043 : .105 + (index - 4) * .058) * fps;
          return (
            <path key={path} d={path} pathLength="1" strokeDasharray="1 1"
              opacity={interpolate(frame, [delay, delay + .09 * fps], [0, .74], clamp)}
              strokeDashoffset={interpolate(frame, [delay, delay + .39 * fps], [1, 0], {...clamp, easing: settle})} />
          );
        })}
      </g>
    </svg>
  );
};

type Point = {x: number; y: number};
const flight: readonly [Point, Point, Point, Point] = [
  {x: -36, y: 174}, {x: 37, y: 201}, {x: 108, y: 76}, {x: 180, y: 133},
];

const atCurve = (t: number): Point => {
  const u = 1 - t;
  const [p0, p1, p2, p3] = flight;
  return {
    x: u ** 3 * p0.x + 3 * u ** 2 * t * p1.x + 3 * u * t ** 2 * p2.x + t ** 3 * p3.x,
    y: u ** 3 * p0.y + 3 * u ** 2 * t * p1.y + 3 * u * t ** 2 * p2.y + t ** 3 * p3.y,
  };
};

const FlyingBee = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = interpolate(frame, [.035 * fps, .80 * fps], [0, 1],
    {...clamp, easing: Easing.bezier(.31, .07, .30, 1)});
  const position = atCurve(t);
  const bounce = interpolate(frame, [.8 * fps, .91 * fps, 1.14 * fps], [0, -3.4, 0],
    {...clamp, easing: Easing.inOut(Easing.sin)});
  const angle = interpolate(t, [0, .25, .58, .85, 1], [-32, -31, 13, 15, 0],
    {...clamp, easing: Easing.inOut(Easing.sin)});
  const wings = Math.sin(frame / fps * Math.PI * 2 * 12) * interpolate(frame,
    [.59 * fps, 1.08 * fps], [15, 0], {...clamp, easing: settle});
  const scale = interpolate(t, [0, .82, 1], [.66, 1.012, 1], {...clamp, easing: settle});
  const trailOpacity = interpolate(frame, [.45 * fps, .84 * fps], [.34, 0], clamp);

  return (
    <svg aria-hidden viewBox="0 0 360 480" style={svgFrame}>
      {[1, 2, 3, 4].map((index) => {
        const dot = atCurve(Math.max(0, t - index * .048));
        return <circle key={index} cx={dot.x} cy={dot.y} r={2 - .29 * index} fill={color.honey}
          opacity={trailOpacity * (1 - .19 * index)} />;
      })}
      <g transform={`translate(${position.x} ${position.y + bounce}) rotate(${angle}) scale(${scale})`}
        stroke={color.ink} strokeWidth="1.7" strokeLinejoin="round">
        <ellipse cx="-14" cy="-12" rx="16" ry="9" transform={`rotate(${28 + wings} -5 -8)`} fill={color.cream} />
        <ellipse cx="14" cy="-12" rx="16" ry="9" transform={`rotate(${-28 - wings} 5 -8)`} fill={color.cream} />
        <ellipse cx="0" cy="5" rx="11" ry="20" fill={color.honey} />
        <path d="M-10 1 H10 M-10 10 H10" strokeWidth="4" />
        <circle cx="0" cy="-15" r="7" fill={color.ink} />
        <path d="M-3 -20 Q-7 -29 -12 -27 M3 -20 Q7 -29 12 -27" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
};

const Wordmark = ({brand}: Pick<OutroProps, 'brand'>) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const letters = Array.from(brand);
  const stagger = .61 / Math.max(1, letters.length - 1);
  return (
    <Interactive.Div name="APIVITA 字标" aria-label={brand} style={{...centered, top: 532,
      display: 'flex', justifyContent: 'center', gap: 13, whiteSpace: 'pre',
      color: color.ink, fontFamily: latin, fontSize: 108, lineHeight: '124px', fontWeight: 500}}>
      {letters.map((letter, index) => {
        const from = index * stagger * fps;
        return (
          <span key={`${letter}-${index}`} aria-hidden style={{display: 'block',
            opacity: interpolate(frame, [from, from + .21 * fps], [0, 1], {...clamp, easing: settle}),
            translate: interpolate(frame, [from, from + .27 * fps], ['0px 18px', '0px 0px'], {...clamp, easing: settle}),
          }}>{letter}</span>
        );
      })}
    </Interactive.Div>
  );
};

const Philosophy = ({englishLine, philosophy}: Pick<OutroProps, 'englishLine' | 'philosophy'>) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <>
      <Interactive.Div name="英文品牌理念" style={{...centered, top: 694,
        color: color.olive, fontFamily: latin, fontSize: 30, fontWeight: 600, letterSpacing: 6,
        opacity: interpolate(frame, [0, .49 * fps], [0, 1], {...clamp, easing: settle}),
        translate: interpolate(frame, [0, .55 * fps], ['0px 12px', '0px 0px'], {...clamp, easing: settle}),
      }}>{englishLine}</Interactive.Div>
      <div aria-hidden style={{position: 'absolute', top: 796, left: '50%', width: 108, height: 5,
        translate: '-50% 0', borderRadius: 3, backgroundColor: color.honey,
        scale: interpolate(frame, [.12 * fps, .60 * fps], ['0 1', '1 1'], {...clamp, easing: settle}),
      }} />
      <Interactive.Div name="中文品牌理念" style={{...centered, top: 853, color: color.ink,
        fontFamily: font, fontSize: 56, fontWeight: 600, letterSpacing: 5, lineHeight: '1.3',
        opacity: interpolate(frame, [.12 * fps, .83 * fps], [0, 1], {...clamp, easing: settle}),
        translate: interpolate(frame, [.12 * fps, .83 * fps], ['0px 17px', '0px 0px'], {...clamp, easing: settle}),
      }}>{philosophy}</Interactive.Div>
    </>
  );
};

const ClosingMessage = ({sourcing, invitation}: Pick<OutroProps, 'sourcing' | 'invitation'>) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <>
      <Interactive.Div name="当地采购" style={{...centered, top: 945, color: color.olive,
        fontFamily: font, fontSize: 35, fontWeight: 500, letterSpacing: 7,
        opacity: interpolate(frame, [0, .34 * fps], [0, 1], {...clamp, easing: settle}),
        translate: interpolate(frame, [0, .34 * fps], ['0px 10px', '0px 0px'], {...clamp, easing: settle}),
      }}>{sourcing}</Interactive.Div>
      <Interactive.Div name="直播间引导" style={{position: 'absolute', top: 1092, left: '50%',
        translate: interpolate(frame, [.13 * fps, .52 * fps], ['-50% 17px', '-50% 0px'], {...clamp, easing: settle}),
        opacity: interpolate(frame, [.13 * fps, .42 * fps], [0, 1], {...clamp, easing: settle}),
        display: 'grid', placeItems: 'center', minWidth: 462, padding: '0 32px', boxSizing: 'border-box',
        height: 96, borderRadius: 48, color: color.cream, backgroundColor: color.ink, whiteSpace: 'nowrap',
        fontFamily: font, fontSize: 36, fontWeight: 500, letterSpacing: 3, lineHeight: 1,
      }}>{invitation}</Interactive.Div>
    </>
  );
};

export const ApivitaOutro = ({brand, englishLine, philosophy, sourcing, invitation}: OutroProps) => {
  const {fps, durationInFrames} = useVideoConfig();
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: color.cream}}>
      <Sequence name="奶油白背景" durationInFrames={durationInFrames}><CreamWash /></Sequence>
      <Sequence name="蜂巢与落位光晕" from={Math.round(.8 * fps)}><Honeycomb /></Sequence>
      <Sequence name="蜜蜂飞入和停留" durationInFrames={durationInFrames}><FlyingBee /></Sequence>
      <Sequence name="字母依次显现" from={Math.round(1.5 * fps)}><Wordmark brand={brand} /></Sequence>
      <Sequence name="品牌理念" from={Math.round(2.5 * fps)}><Philosophy englishLine={englishLine} philosophy={philosophy} /></Sequence>
      <Sequence name="收尾文案" from={Math.round(3.5 * fps)}><ClosingMessage sourcing={sourcing} invitation={invitation} /></Sequence>
      <Audio name="轻柔飞行声" src={staticFile('flight.wav')} durationInFrames={Math.round(.8 * fps)} />
      <Audio name="蜂巢展开弹出音" src={staticFile('pop.wav')} from={Math.round(.86 * fps)} durationInFrames={Math.round(.36 * fps)} />
      <Audio name="字标轻柔拨弦" src={staticFile('pluck.wav')} from={Math.round(1.5 * fps)} durationInFrames={Math.round(1 * fps)} />
      <Audio name="理念暖钢琴" src={staticFile('piano.wav')} from={Math.round(2.5 * fps)} durationInFrames={Math.round(1 * fps)} />
      <Audio name="直播引导品牌尾音" src={staticFile('signature.wav')} from={Math.round(3.64 * fps)} durationInFrames={Math.round(1.3 * fps)} />
    </AbsoluteFill>
  );
};
