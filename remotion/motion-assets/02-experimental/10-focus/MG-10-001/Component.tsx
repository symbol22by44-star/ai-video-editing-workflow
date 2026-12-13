import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {useId} from 'react';
import type {Props} from './schema';

const colors = {
  maige: {ground:'#222629',paper:'#fffdf6',soft:'#e4e1d7',ink:'#272620',sub:'#5d594e',accent:'#f2cf50'},
  editorial: {ground:'#152c34',paper:'#f4faf8',soft:'#dbe6e1',ink:'#162e39',sub:'#48616c',accent:'#83d1bc'},
};
const fonts='"Microsoft YaHei", "PingFang SC", sans-serif';
const easing=Easing.bezier(.22,1,.36,1);
const clamp={extrapolateLeft:'clamp',extrapolateRight:'clamp'} as const;

export function Component(props:Props) {
  const f=useCurrentFrame();
  const maskId=useId();
  const {width:w,height:h,fps}=useVideoConfig();
  const t=f/fps;
  const p=colors[props.theme];
  const landscape=w>h;
  const q=Math.min(w/1080,h/1440);
  const progress=(start:number,end:number)=>interpolate(t,[start,end],[0,1],{...clamp,easing});
  const intro=progress(0,.38);
  const iris=progress(.44,1.19);
  const ring=progress(1.16,1.85);
  const line=progress(1.33,1.93);
  const card=progress(1.73,2.30);
  const exit=progress(props.seconds-.39,props.seconds);
  const doc={x:landscape?w*.07:w*.09,y:landscape?h*.24:h*.245,w:landscape?w*.49:w*.82,h:landscape?h*.58:h*.39};
  const rowTop=doc.y+doc.h*.34;
  const spacing=doc.h*.175;
  const target={x:doc.x+doc.w*.045,y:rowTop+(props.targetRow-1)*spacing,w:doc.w*.91,h:spacing*.84};
  const lerp=(from:number,to:number)=>from+(to-from)*iris;
  const hole={x:lerp(doc.x,target.x),y:lerp(doc.y,target.y),w:lerp(doc.w,target.w),h:lerp(doc.h,target.h)};
  const note={x:landscape?w*.625:w*.12,y:landscape?Math.min(h*.66,Math.max(h*.34,target.y-50*q)):h*.73,w:landscape?w*.30:w*.76};
  const points=landscape
    ? `M ${target.x+target.w} ${target.y+target.h/2} H ${note.x-31*q} V ${note.y+33*q} H ${note.x}`
    : `M ${target.x+target.w-30*q} ${target.y+target.h/2} H ${doc.x+doc.w+19*q} V ${note.y-26*q} H ${note.x+note.w-40*q} V ${note.y}`;
  return <AbsoluteFill style={{background:p.ground,fontFamily:fonts}}>
    <AbsoluteFill style={{opacity:(1-exit)*intro}}>
      <div style={{position:'absolute',left:doc.x,top:h*.102,color:p.paper,fontSize:75*q,fontWeight:800,letterSpacing:1.2*q}}>
        {props.title}
      </div>
      <div style={{position:'absolute',left:doc.x,top:h*.187,width:doc.w*.26,height:4*q,background:p.accent}}/>
      <svg width={w} height={h} style={{position:'absolute',inset:0}} aria-hidden>
        <defs><mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
          <rect width={w} height={h} fill="white"/>
          <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx={16*q} fill="black"/>
        </mask></defs>
        <rect x={doc.x+10*q} y={doc.y+13*q} width={doc.w} height={doc.h} rx={14*q} fill="#000" opacity={.32}/>
        <rect x={doc.x} y={doc.y} width={doc.w} height={doc.h} rx={14*q} fill={p.paper}/>
        <line x1={doc.x+doc.w*.06} y1={rowTop-17*q} x2={doc.x+doc.w*.94} y2={rowTop-17*q} stroke={p.soft} strokeWidth={2*q}/>
        {[1,2].map((i)=><line key={i} x1={doc.x+doc.w*.06} y1={rowTop+i*spacing-6*q} x2={doc.x+doc.w*.94} y2={rowTop+i*spacing-6*q} stroke={p.soft} strokeWidth={2*q}/>)}
      </svg>
      <div style={{position:'absolute',left:doc.x+doc.w*.06,top:doc.y+doc.h*.098,color:p.ink,fontSize:51*q,fontWeight:800}}>
        {props.documentTitle}
      </div>
      {props.rows.map((row,i)=><div key={i} style={{position:'absolute',left:doc.x+doc.w*.075,top:rowTop+spacing*i+spacing*.15,width:doc.w*.85,
        display:'grid',gridTemplateColumns:'35% 65%',alignItems:'center',fontSize:37*q,color:p.ink}}>
        <span style={{color:p.sub}}>{row.label}</span><span style={{fontWeight:750,whiteSpace:'nowrap'}}>{row.value}</span>
      </div>)}
      <svg width={w} height={h} style={{position:'absolute',inset:0}} aria-hidden>
        <rect x={doc.x} y={doc.y} width={doc.w} height={doc.h} rx={14*q} fill={p.ground} opacity={iris*.56} mask={`url(#${maskId})`}/>
        <rect x={target.x} y={target.y} width={target.w} height={target.h} rx={14*q} fill="none"
          stroke={p.accent} strokeWidth={4*q} opacity={progress(1.08,1.30)}/>
        <rect x={target.x-ring*18*q} y={target.y-ring*11*q} width={target.w+ring*36*q} height={target.h+ring*22*q}
          rx={15*q} fill="none" stroke={p.accent} strokeWidth={4*q} opacity={f/fps<1.16?0:(1-ring)*.72}/>
        <path d={points} pathLength={1} fill="none" stroke={p.accent} strokeWidth={3*q} strokeDasharray={1} strokeDashoffset={1-line}/>
        <circle cx={landscape?target.x+target.w:target.x+target.w-30*q} cy={target.y+target.h/2} r={7*q} fill={p.accent} opacity={progress(1.25,1.45)}/>
      </svg>
      <div style={{position:'absolute',left:note.x,top:note.y,width:note.w,boxSizing:'border-box',transform:`translateY(${(1-card)*20*q}px)`,
        opacity:card,background:p.accent,color:p.ink,borderRadius:12*q,padding:`${23*q}px ${30*q}px`,minHeight:138*q}}>
        <div style={{fontSize:45*q,fontWeight:800,lineHeight:1.15}}>{props.callout}</div>
        <div style={{fontSize:31*q,marginTop:10*q,lineHeight:1.35}}>{props.detail}</div>
      </div>
    </AbsoluteFill>
  </AbsoluteFill>;
}
