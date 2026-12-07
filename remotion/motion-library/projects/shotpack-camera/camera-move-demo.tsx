import React from 'react';
import {
  AbsoluteFill, Composition, Easing, Interactive, Sequence, Track, interpolate,
  registerRoot, useCurrentFrame, useVideoConfig,
} from 'remotion';
import {type} from '../../design/tokens';
import {E, lerp, seg} from '../../references/shotpack-camera/_fixtures/Motion';

const cardWidth = 552;
const cardHeight = 642;
const blue = '#145de3';
const ink = '#112643';
const rule = '#c7d8ec';
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

function DemoStage({children, title}: {children: React.ReactNode; title: string}) {
  const dot = 'radial-gradient(circle, #cedeed33 0 2.7px, transparent 3.5px)';
  return (
    <AbsoluteFill style={{
      background: 'radial-gradient(ellipse at 62% 48%, #516d88 0%, #334d66 52%, #24364b 100%)',
      overflow: 'hidden', fontFamily: type.family,
    }}>
      <AbsoluteFill style={{
        pointerEvents: 'none',
        backgroundImage: `${dot}, ${dot}`,
        backgroundSize: '54px 54px',
        backgroundPosition: '-13px -13px, 14px 14px',
        maskImage: 'radial-gradient(ellipse at 50% 55%, #0005 10%, #000a 44%, #000 90%)',
      }}/>
      {children}
      <Interactive.Div name="运镜名称" style={{
        position: 'absolute', top: 104, left: 88, right: 88,
        color: '#f7faff', fontSize: 72, fontWeight: 750, lineHeight: 1.12,
        letterSpacing: -2,
      }}>
        {title}
      </Interactive.Div>
    </AbsoluteFill>
  );
}

function DocumentCard({x, y, title, children}: {
  x: number;
  y: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article style={{
      position: 'absolute', left: x - cardWidth / 2, top: y - cardHeight / 2,
      width: cardWidth, height: cardHeight, boxSizing: 'border-box', padding: '40px 34px 34px',
      background: '#f8fbff', color: ink, borderRadius: 25, border: '2px solid #d6e4f4',
      boxShadow: '0 38px 66px #03153276, 0 8px 12px #0315322e',
      backfaceVisibility: 'hidden', overflow: 'hidden', transform: 'translateZ(5px)',
    }}>
      <Interactive.Div name="资料名称" style={{
        fontSize: 57, lineHeight: 1.1, fontWeight: 760, letterSpacing: -1,
        marginBottom: 32, paddingLeft: 18, borderLeft: '7px solid #145de3',
      }}>
        {title}
      </Interactive.Div>
      {children}
    </article>
  );
}

function RegistryCard({x, y}: {x: number; y: number}) {
  return (
    <DocumentCard x={x} y={y} title="登记摘要">
      {['房屋位置', '登记面积', '权利人'].map((label, index) => (
        <div key={label} style={{
          borderTop: `2px solid ${rule}`, padding: '25px 0', height: 116,
          boxSizing: 'border-box', fontSize: 30, fontWeight: 680,
        }}>
          {label}
          <div style={{marginTop: 17, width: [270, 208, 240][index], height: 9,
            borderRadius: 4, background: '#cedff2'}}/>
        </div>
      ))}
    </DocumentCard>
  );
}

function PlanCard({x, y}: {x: number; y: number}) {
  return (
    <DocumentCard x={x} y={y} title="房屋平面图">
      <div style={{
        position: 'relative', height: 374, backgroundColor: '#eaf2ff', borderRadius: 14,
        backgroundImage: 'radial-gradient(#9ab8e1 1.15px, transparent 1.15px)',
        backgroundSize: '19px 19px',
      }}>
        <div style={{
          position: 'absolute', left: 54, right: 54, top: 108, bottom: 39,
          display: 'grid', gridTemplateColumns: '1.15fr 1fr', border: '6px solid #24456c',
          background: '#f8fbff', color: '#31547e', fontSize: 25, fontWeight: 700,
        }}>
          <div style={{display: 'grid', placeItems: 'center'}}>客厅</div>
          <div style={{display: 'grid', gridTemplateRows: '1fr 0.68fr', borderLeft: '6px solid #24456c'}}>
            <div style={{display: 'grid', placeItems: 'center'}}>卧室</div>
            <div style={{display: 'grid', placeItems: 'center', borderTop: '6px solid #24456c'}}>入口</div>
          </div>
        </div>
        <div style={{
          position: 'absolute', top: 32, left: 54, width: 212, height: 76,
          display: 'grid', placeItems: 'center', background: '#d7e7ff',
          border: `4px dashed ${blue}`, boxSizing: 'border-box', color: '#1250be',
          fontSize: 29, fontWeight: 770,
        }}>阳台</div>
      </div>
      <Interactive.Div name="示意图标签" style={{
        fontSize: 29, fontWeight: 640, color: '#31547e', marginTop: 24,
      }}>户型示意 · 核对边界</Interactive.Div>
    </DocumentCard>
  );
}

function ContractCard({x, y}: {x: number; y: number}) {
  return (
    <DocumentCard x={x} y={y} title="合同附图">
      <div style={{
        position: 'relative', margin: '48px auto 0', width: 266, height: 340,
        border: `3px solid ${rule}`, borderRadius: 15, background: '#e8f1ff',
      }}>
        <div style={{position: 'absolute', top: 49, left: 26, right: 26, height: 96, background: '#c7ddff', borderRadius: 9}}/>
        <div style={{position: 'absolute', left: 28, top: 181, width: 174, height: 12, borderRadius: 6, background: '#a6bfe3'}}/>
        <div style={{position: 'absolute', left: 28, top: 215, width: 197, height: 12, borderRadius: 6, background: '#a6bfe3'}}/>
        <div style={{position: 'absolute', left: 28, top: 249, width: 116, height: 12, borderRadius: 6, background: '#a6bfe3'}}/>
        <div style={{position: 'absolute', right: 18, bottom: 21, width: 51, height: 51, borderRadius: 26,
          border: `5px solid ${blue}`, boxSizing: 'border-box'}}/>
      </div>
    </DocumentCard>
  );
}

function SlantedGlide() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  // SteepTiltGlide: fixed -60° view, with the documents sliding along their own plane.
  const slide = interpolate(frame, [0, 3.9 * fps], [485, -585], {
    ...clamp, easing: Easing.bezier(0.30, 0.12, 0.72, 1),
  });

  return (
    <DemoStage title="大角度斜面滑过">
      <AbsoluteFill style={{perspective: 1650, perspectiveOrigin: '30% 55%'}}>
        <div style={{
          position: 'absolute', left: '53%', top: '55%', width: 0, height: 0,
          transform: 'rotateY(-60deg) rotateZ(-2deg)', transformStyle: 'preserve-3d',
        }}>
          <div style={{transform: `translateX(${slide}px)`, transformStyle: 'preserve-3d'}}>
            <RegistryCard x={-596} y={0}/>
            <PlanCard x={0} y={0}/>
            <ContractCard x={596} y={0}/>
          </div>
        </div>
      </AbsoluteFill>
    </DemoStage>
  );
}

function OverheadLanding() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  // OverheadTabletopDrop: pan at a fixed pitch, then pitch, pan, and scale onto one card.
  const panEnd = 55 / 30 * fps;
  const dropEnd = 85 / 30 * fps;
  const landing = seg(frame, panEnd, dropEnd, E.outCubic);
  const pan = lerp(seg(frame, 0, panEnd, E.inOutCubic), 114, -126);
  const x = lerp(landing, pan, 0);
  const y = lerp(landing, 34, 0);
  const sideCardOpacity = 1 - seg(frame, panEnd, panEnd + 0.27 * fps, E.inOutCubic);
  const pitch = interpolate(frame, [panEnd, dropEnd, dropEnd + 4 / 30 * fps, dropEnd + 8 / 30 * fps],
    [62, -1.8, 0.6, 0], {...clamp, easing: E.outCubic});
  const zoom = interpolate(frame, [panEnd, dropEnd, dropEnd + 7 / 30 * fps],
    [0.59, 1.626, 1.6], {...clamp, easing: E.outCubic});

  return (
    <DemoStage title="桌面俯拍落位">
      <AbsoluteFill style={{perspective: 1700, perspectiveOrigin: '50% 46%'}}>
        <div style={{
          position: 'absolute', left: '50%', top: '55%', width: 0, height: 0,
          transform: `translate(${x}px, ${y}px) rotateX(${pitch}deg) scale(${zoom})`,
          transformStyle: 'preserve-3d',
        }}>
          <div style={{
            position: 'absolute', left: -1900, top: -1580, width: 3800, height: 3160,
            backgroundImage: 'linear-gradient(#c1d7ee12 2px, transparent 2px), linear-gradient(90deg, #c1d7ee12 2px, transparent 2px)',
            backgroundSize: '120px 120px',
          }}/>
          <div style={{opacity: sideCardOpacity}}>
            <RegistryCard x={-640} y={-412}/>
            <ContractCard x={640} y={-412}/>
          </div>
          <PlanCard x={0} y={0}/>
        </div>
      </AbsoluteFill>
    </DemoStage>
  );
}

function CameraMoveDemo() {
  const {fps} = useVideoConfig();
  return (
    <Track name="镜头演示">
      <Sequence name="斜面滑过" durationInFrames={4.5 * fps}>
        <SlantedGlide/>
      </Sequence>
      <Sequence name="俯拍落位" from={4.5 * fps} durationInFrames={4.7 * fps}>
        <OverheadLanding/>
      </Sequence>
    </Track>
  );
}

registerRoot(() => (
  <Composition id="ShotpackCameraMoveDemo" component={CameraMoveDemo}
    width={1080} height={1440} fps={30} durationInFrames={276}/>
));
