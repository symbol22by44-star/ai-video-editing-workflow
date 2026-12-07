import React from 'react';
import {AbsoluteFill, Composition, Img, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {CursorFlyoverContent} from '../../references/shotpack-camera/adapters/CursorFlyoverContent';
import {E, seg} from '../../references/shotpack-camera/_fixtures/Motion';
import {type} from '../../design/tokens';

const gradient = 'radial-gradient(ellipse at 18% 20%,#254c75 0%,#142d48 39%,#081425 89%)';
const secondStart = 138;
const moves = [
  {start: 13, land: 28, to: {tx: 50, ty: 48.9, s: 1.031, cx: 9.2, cy: 36.8}},
  {start: secondStart, land: 161, to: {tx: 50, ty: 50.8, s: 1.044, cx: 9.2, cy: 57.2}},
];

function Status({top, opacity, title, detail}: {
  top: number;
  opacity: number;
  title: string;
  detail: string;
}) {
  return <div style={{
    position: 'absolute', top, left: 47, right: 47, padding: '18px 29px 19px 49px',
    background: '#f4f7fd', color: '#182c48', borderRadius: 16, opacity,
  }}>
    <div style={{fontSize: 36, lineHeight: 1.24, fontWeight: 740}}>{title}</div>
    <div style={{fontSize: 24, marginTop: 7, fontWeight: 610, color: '#395a81'}}>{detail}</div>
  </div>;
}

function CommissionNotice() {
  const frame = useCurrentFrame();
  const entry = seg(frame, 0, 8, E.outCubic);
  const next = seg(frame, secondStart, secondStart + 9, E.outCubic);
  const activeDoc = seg(frame, secondStart + 6, secondStart + 14, E.inOutCubic);
  return <AbsoluteFill style={{background: gradient, color: '#f3f7ff', fontFamily: type.family}}>
    <div style={{position: 'absolute', left: 48, right: 48, top: 407, height: 780, opacity: entry}}>
      <CursorFlyoverContent initialPose={{tx: 50, ty: 50, s: 1, cx: 8, cy: 20}} moves={moves}>
        <section style={{
          position: 'absolute', left: 28, top: 28, right: 28, bottom: 28, boxSizing: 'border-box',
          background: '#101f33', border: '1px solid #426184', borderRadius: 28,
          padding: '37px 48px',
        }}>
          <div style={{fontSize: 27, color: '#b9cadf', letterSpacing: 1}}>2026 年 12 月 1 日 · 欧委会公告</div>
          <h1 style={{fontSize: 53, lineHeight: 1.13, fontWeight: 760, margin: '12px 0 0'}}>塞浦路斯申根进展</h1>
          <Status top={201} opacity={1 - .32 * next}
            title="欧委会认定条件已满足" detail="技术准备达到要求"/>
          <Status top={360} opacity={next}
            title="仍待欧盟理事会决定" detail="最终加入时间待定"/>
          <div style={{position: 'absolute', left: 47, right: 47, top: 519}}>
            <div style={{color: '#b9cadf', fontSize: 23, marginBottom: 12}}>欧盟正式通信 · COM(2026) 682 final 节选</div>
            <div style={{position: 'relative', height: 111, overflow: 'hidden', borderRadius: 9, background: '#fff'}}>
              <Img src={staticFile('eu-excerpt.png')}
                style={{width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'left top'}}/>
              <Img src={staticFile('eu-council.png')} style={{
                position: 'absolute', inset: 0, width: '100%', height: '100%', background: '#fff',
                objectFit: 'contain', objectPosition: 'left top', opacity: activeDoc,
              }}/>
            </div>
          </div>
        </section>
      </CursorFlyoverContent>
    </div>
  </AbsoluteFill>;
}

registerRoot(() => (
  <Composition id="CyprusNoticeFlyover" component={CommissionNotice} width={1080} height={1440}
    fps={25} durationInFrames={230}/>
));
