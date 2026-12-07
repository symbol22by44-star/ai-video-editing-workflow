import React, {type ReactNode} from 'react';
import {AbsoluteFill, Interactive, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {motion} from '../motion-library/motion/primitives';

const blue = '#0060E8';
const ink = '#102443';
const muted = '#536782';
const line = '#CCDDF4';
const ease = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: motion.reveal} as const;

export type SceneProps = {
  label: string;
  title: string;
  startFrame: number;
  phaseOne: number;
  phaseTwo: number;
  phaseThree: number;
};

function Canvas({title, label, children}: Pick<SceneProps, 'title' | 'label'> & {children: ReactNode}) {
  const {width, height} = useVideoConfig();
  const scale = Math.min(width / 1080, height / 1440);
  return <AbsoluteFill style={{background: '#F2F6FC', color: ink, fontFamily: 'Microsoft YaHei, DengXian, sans-serif', overflow: 'hidden'}}>
    <div style={{position: 'absolute', left: '50%', top: '50%', width: 1080, height: 1440, translate: '-50% -50%', scale}}>
      <div style={{position: 'absolute', top: 137, left: 88, right: 88}}>
        <Interactive.Div name="来源口径" style={{fontSize: 28, fontWeight: 700, color: blue, marginBottom: 18}}>{label}</Interactive.Div>
        <Interactive.Div name="主标题" style={{fontSize: 63, lineHeight: 1.26, fontWeight: 750, letterSpacing: '-.025em'}}>{title}</Interactive.Div>
        <div style={{height: 4, background: line, marginTop: 28, width: 174}}/>
      </div>
      {children}
    </div>
  </AbsoluteFill>;
}

function usePhase(startFrame: number) {
  const frame = useCurrentFrame() + startFrame;
  return (at: number, length = 9) => interpolate(frame, [at, at + length], [0, 1], ease);
}

function FlowLine({progress, quiet = false}: {progress: number; quiet?: boolean}) {
  return <div style={{height: 4, position: 'relative', background: line, margin: '0 14px'}}>
    <div style={{width: '100%', height: '100%', background: quiet ? '#6F89AA' : blue, scale: `${progress} 1`, transformOrigin: 'left'}}/>
    <div style={{position: 'absolute', right: 0, top: -5, width: 12, height: 12,
      borderTop: `4px solid ${quiet ? '#6F89AA' : blue}`, borderRight: `4px solid ${quiet ? '#6F89AA' : blue}`, rotate: '45deg', opacity: progress}}/>
  </div>;
}

function Stat({who, rise}: {who: string; rise: number}) {
  return <div style={{background: '#EDF4FF', color: ink, padding: '32px 28px', opacity: rise, translate: `0 ${18 * (1 - rise)}px`,
    borderRadius: 16, border: `1px solid ${line}`, fontSize: 32, lineHeight: 1.2, fontWeight: 640}}>
    <div style={{color: muted, marginBottom: 14}}>{who}</div>
    <div style={{fontSize: 52, fontWeight: 760, color: blue}}>2 个点</div>
  </div>;
}

export function FeeConditions(props: SceneProps) {
  const progress = usePhase(props.startFrame);
  const sold = progress(props.startFrame, 9);
  const earned = progress(props.phaseOne, 10);
  const noSale = progress(props.phaseThree, 9);
  return <Canvas title={props.title} label={props.label}>
    <Interactive.Div name="成交后的费用" style={{position: 'absolute', top: 380, left: 88, right: 88, padding: '36px 38px 38px',
      borderRadius: 23, border: `2px solid ${line}`, background: '#FFF', opacity: sold, translate: `0 ${20 * (1 - sold)}px`}}>
      <div style={{display: 'grid', gridTemplateColumns: '205px 1fr 370px', alignItems: 'center', marginBottom: 32}}>
        <div style={{color: blue, fontSize: 42, fontWeight: 780}}>已成交</div>
        <FlowLine progress={earned}/>
        <div style={{fontSize: 38, textAlign: 'right', fontWeight: 750, opacity: earned}}>产生成功费</div>
      </div>
      <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24}}>
        <Stat who="卖方" rise={progress(props.phaseOne + 3, 10)}/>
        <Stat who="买方" rise={progress(props.phaseTwo, 9)}/>
      </div>
    </Interactive.Div>
    <Interactive.Div name="未成交的分支" style={{position: 'absolute', top: 842, left: 88, right: 88, padding: '35px 38px',
      borderRadius: 18, border: `2px solid ${line}`, background: '#FFF', opacity: noSale, translate: `0 ${18 * (1 - noSale)}px`,
      display: 'grid', gridTemplateColumns: '205px 1fr 410px', alignItems: 'center'}}>
      <div style={{color: muted, fontSize: 40, fontWeight: 730}}>未成交</div>
      <FlowLine progress={noSale} quiet/>
      <div style={{fontSize: 36, fontWeight: 730, textAlign: 'right'}}>不收这笔成功费</div>
    </Interactive.Div>
  </Canvas>;
}

function Role({marker, caption, active, opacity = 1}: {marker: string; caption: string; active?: boolean; opacity?: number}) {
  return <div style={{border: `2px solid ${active ? blue : line}`, borderRadius: 20, padding: '20px 18px', opacity,
    translate: `0 ${18 * (1 - opacity)}px`, background: active ? '#EDF4FF' : '#FFF'}}>
    <div style={{fontSize: 48, fontWeight: 760, color: active ? blue : ink}}>{marker}</div>
    <div style={{fontSize: 26, fontWeight: 650, color: muted, marginTop: 4}}>{caption}</div>
  </div>;
}

export function PromotionPath(props: SceneProps) {
  const progress = usePhase(props.startFrame);
  const promo = progress(props.phaseOne, 10);
  const sale = progress(props.phaseTwo, 9);
  const result = progress(props.phaseThree, 8);
  return <Canvas title={props.title} label={props.label}>
    <Interactive.Div name="同一套房的推广与成交" style={{position: 'absolute', top: 416, left: 88, right: 88, padding: '30px 32px 37px',
      borderRadius: 24, border: `2px solid ${line}`, background: '#FFF', display: 'grid', gridTemplateColumns: '240px 1fr 285px',
      rowGap: 32, alignItems: 'center'}}>
      <Role marker="中介 A" caption="投入推广" active opacity={promo}/>
      <FlowLine progress={promo}/>
      <div style={{gridColumn: 3, gridRow: '1 / span 2'}}><Role marker="同一套房" caption="挂牌房产" opacity={promo}/></div>
      <Role marker="中介 B" caption="完成成交" active opacity={sale}/>
      <FlowLine progress={sale}/>
    </Interactive.Div>
    <Interactive.Div name="推广者没有拿到回报" style={{position: 'absolute', top: 927, left: 88, right: 88,
      background: blue, borderRadius: 18, padding: '27px 34px', color: '#FFF', opacity: result,
      translate: `0 ${24 * (1 - result)}px`, fontWeight: 750, fontSize: 45}}>
      A 投入推广，没拿到回报
    </Interactive.Div>
  </Canvas>;
}
