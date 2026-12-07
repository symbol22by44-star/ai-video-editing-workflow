import React from 'react';
import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Composition, Easing, Interactive, Sequence, interpolate, registerRoot, useCurrentFrame} from 'remotion';

type Scene = {
  id: string;
  component_id: string;
  start_frame: number;
  end_frame: number;
  title: string;
  anchor_frames: number[];
  content: {context?: string; value?: string; detail?: string; labels?: string[]; subtitles?: string[]};
};
type MotionProps = {scenes: Scene[]};
const BLUE = '#0129E1';
const SKY = '#91BAFF';
const NAVY = '#0B1E39';
const SLATE = '#536B84';
const WHITE = '#F9FBFF';
const EDIT_FONT = '"Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const smooth = Easing.bezier(0.17, 0.73, 0.28, 1);
const exitEase = Easing.bezier(.42, 0, .88, .27);

const reveal = (frame: number, from: number, span: number) => interpolate(frame, [from, from + span], [0, 1], {
  easing: smooth, extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
});
const opacityOut = (frame: number, duration: number) => interpolate(frame, [duration - 8, duration - 1], [1, 0], {
  easing: exitEase, extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
});

const text = (size: number, color = NAVY, weight = 700): CSSProperties => ({
  fontFamily: EDIT_FONT, fontSize: size, color, fontWeight: weight, lineHeight: 1.28,
});
const frameBox: CSSProperties = {
  position: 'absolute', left: 64, right: 64, bottom: 224,
  fontFamily: EDIT_FONT, color: NAVY,
};
const surface: CSSProperties = {
  borderRadius: 14, background: 'rgba(249, 251, 255, 0.97)', border: '1px solid #D7E5FD',
  boxShadow: '0 10px 34px rgba(5, 25, 55, .20)', overflow: 'hidden', boxSizing: 'border-box',
};

function DrawIcon({name, color = BLUE, size = 60}: {name: string; color?: string; size?: number}) {
  const paths: Record<string, ReactNode> = {
    file: <><path d="M16 7h20l11 11v37H16z"/><path d="M35 7v13h12M24 29h15m-15 8h15m-15 8h10"/></>,
    cash: <><rect x="7" y="17" width="50" height="30" rx="3"/><path d="M7 25q8 0 9-8m41 8q-8 0-9-8M7 39q8 0 9 8m41-8q-8 0-9 8"/><circle cx="32" cy="32" r="6"/></>,
    person: <><circle cx="32" cy="19" r="9"/><path d="M13 54v-5a19 19 0 0 1 38 0v5z"/></>,
    home: <><path d="M8 29 32 10l24 19M14 26v29h36V26M27 55V37h10v18"/></>,
    office: <><path d="M11 55h44M17 55V12h24v43m0-27h9v27M24 22h10m-10 8h10m-10 8h10m-10 8h10"/></>,
    pie: <><path d="M29 9a23 23 0 1 0 26 26H29z"/><path d="M36 8v20h20A23 23 0 0 0 36 8z"/></>,
    lock: <><path d="M20 26v-9a12 12 0 0 1 24 0v9"/><rect x="13" y="26" width="38" height="29" rx="4"/><path d="M32 37v8"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke={color}
    strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Calendar({scene}: {scene: Scene}) {
  const f = useCurrentFrame();
  const base = reveal(f, 0, 11);
  const flip = reveal(f, Math.min(scene.anchor_frames[0] ?? 0, 43), 9);
  const {context, value, detail} = scene.content;
  return <div style={{...frameBox, left: 121, right:121, transform:'translateY(' + (1-base)*24 + 'px)', opacity:base}}>
    <div style={{...surface, position:'relative', display:'grid', gridTemplateColumns:'166px 1fr', minHeight:223}}>
      <div style={{background:BLUE, color:'white', display:'grid', placeItems:'center'}}>
        <svg width="72" height="78" viewBox="0 0 78 80" fill="none" stroke="white" strokeWidth="3">
          <rect x="10" y="15" width="57" height="54" rx="6"/>
          <path d="M10 30h57M26 8v16m25-16v16M22 44h9m7 0h9m7 0h3m-35 11h9m7 0h9"/>
          <path d="M67 48 47 69" opacity={.45}/>
        </svg>
      </div>
      <div style={{padding:'27px 27px 20px 32px', overflow:'hidden'}}>
        <Interactive.Div name="日期说明" style={{...text(31,SLATE,700), marginBottom:8}}>{context}</Interactive.Div>
        <div style={{overflow:'hidden',height:99,display:'grid',alignItems:'center',perspective:700}}>
          <Interactive.Div name="日期" style={{...text(76,BLUE,800), fontVariantNumeric:'tabular-nums',
            transform:'rotateX(' + (-58 * (1-flip)) + 'deg) translateY(' + (14*(1-flip)) + 'px)',
            opacity:.20 + .80*flip, transformOrigin:'center top', letterSpacing:'-.045em'}}>{value}</Interactive.Div>
        </div>
        <Interactive.Div name="日期出处" style={{...text(25,SLATE,600)}}>{detail}</Interactive.Div>
      </div>
    </div>
  </div>;
}

function Row({scene, examples}: {scene: Scene; examples: boolean}) {
  const f = useCurrentFrame();
  const labels = scene.content.labels ?? [];
  const shape = examples ? ['home','office','pie'] : ['file','cash','person'];
  return <div style={{...frameBox, opacity:reveal(f,0,7)}}>
    <Interactive.Div name="结构图标题" style={{...text(33,'white'), display:'table', background:NAVY,
      padding:'9px 22px', borderRadius:6, marginBottom:12}}>{scene.title}</Interactive.Div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3, 1fr)',gap:16}}>
      {labels.map((name,i) => {
        const p = reveal(f,scene.anchor_frames[i] ?? 0,9);
        return <article key={name} style={{...surface, minHeight: examples ? 153 : 198, padding:'19px 25px 18px',
          borderTop:'5px solid '+BOX_COLOR(i), opacity:.14+.86*p, transform:'translateY(' +(18*(1-p))+'px)'}}>
          <DrawIcon name={shape[i]} size={53}/>
          <div style={{...text(examples ? 33 : 37), marginTop:5}}>{name}</div>
          {!examples && <div style={{...text(25,SLATE,600), marginTop:3}}>{scene.content.subtitles?.[i]}</div>}
        </article>;
      })}
    </div>
  </div>;
}
const BOX_COLOR = (index: number) => ['#0129E1','#2954E8','#5378F4'][index] ?? BLUE;

function LookThrough({scene}: {scene: Scene}) {
  const f = useCurrentFrame();
  const travel = reveal(f,scene.anchor_frames[1] ?? 32,24);
  const final = reveal(f,scene.anchor_frames[2] ?? 72,8);
  return <div style={{...frameBox, ...surface, background:NAVY, borderColor:'#27496E', color:WHITE,
    padding:'23px 31px 26px', opacity:reveal(f,0,7)}}>
    <Interactive.Div name="穿透判断标题" style={text(32,WHITE)}>{scene.title}</Interactive.Div>
    <div style={{display:'flex', alignItems:'center', gap:23, marginTop:21}}>
      <div style={{display:'flex',gap:10, position:'relative'}}>
        {(scene.content.labels ?? []).map((label,i)=><div key={label} style={{...text(31,'white'), border:'1px solid #718DB3',
          background:'rgba(72,108,162,.24)', padding:'12px 19px', borderRadius:6, opacity:1-.52*final}}>
          {label}
        </div>)}
      </div>
      <svg width="82" height="36" viewBox="0 0 82 36" fill="none">
        <path d="M1 18h73m-12-8 11 8-11 8" stroke={SKY} strokeWidth="3" strokeLinecap="round" strokeDasharray="7 5" opacity={travel}/>
        <circle cx={10+55*travel} cy="18" r="5" fill="#D2E3FF" opacity={travel}/>
      </svg>
      <div style={{...text(36,'#FFFFFF'), opacity: .22+.78*travel, padding:'11px 13px', borderRadius:6,
        background:final>.03?'#1042BD':'transparent', whiteSpace:'nowrap'}}>实际控制关系</div>
    </div>
  </div>;
}

function Process({scene}: {scene: Scene}) {
  const f = useCurrentFrame();
  const enter = reveal(f,0,9);
  const path = reveal(f,scene.anchor_frames[1] ?? 65,16);
  const confirm = reveal(f,scene.anchor_frames[2] ?? 130,9);
  const [first,second] = scene.content.labels ?? [];
  return <div style={{...frameBox,...surface, padding:'23px 30px 25px', opacity:enter,
    clipPath:'inset(0 0 ' + (100*(1-enter)) + '% 0 round 14px)'}}>
    <Interactive.Div name="流程标题" style={text(41)}>{scene.title}</Interactive.Div>
    <div style={{display:'grid',gridTemplateColumns:'1fr 112px 1fr',alignItems:'center',marginTop:19,marginBottom:17}}>
      <div style={{...stepBox,background:'#ECF2FF'}}>
        <DrawIcon name="file" size={55}/><Interactive.Div name="前置文件" style={text(37,BLUE)}>{first}</Interactive.Div>
      </div>
      <svg width="112" height="46" viewBox="0 0 112 46" fill="none">
        <path d="M15 23h78" stroke="#C6D7F6" strokeWidth="4" strokeLinecap="round"/>
        <path d="M15 23h78" stroke={BLUE} strokeWidth="4" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-path}/>
        <path d="m84 14 10 9-10 9" stroke={BLUE} strokeWidth="4" strokeLinecap="round" opacity={path}/>
      </svg>
      <div style={{...stepBox, background:'#EDF3FF', opacity:.28+.72*path, borderColor:confirm>.5?'#809BEE':'#E0EBFF'}}>
        <DrawIcon name="cash" size={55}/><Interactive.Div name="资金手续" style={text(37)}>{second}</Interactive.Div>
      </div>
    </div>
    <Interactive.Div name="适用范围" style={text(26,SLATE,650)}>{scene.content.detail}</Interactive.Div>
  </div>;
}
const stepBox: CSSProperties = {display:'flex', alignItems:'center', gap:15, borderRadius:9, padding:'13px 15px',
  border:'2px solid #E0EBFF', whiteSpace:'nowrap', boxSizing:'border-box'};

function Doors({scene}: {scene: Scene}) {
  const f = useCurrentFrame();
  const opening = reveal(f, scene.anchor_frames[3] ?? 69, 14);
  return <div style={{...frameBox, opacity:reveal(f,0,9), display:'grid',justifyItems:'center'}}>
    <Interactive.Div name="三道关口标题" style={{...text(40,WHITE), background:NAVY, padding:'8px 24px', borderRadius:6,
      marginBottom:13}}>{scene.title}</Interactive.Div>
    <div style={{...surface, alignSelf:'stretch', width:'100%',display:'grid',padding:'19px 26px 16px',boxSizing:'border-box'}}>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3, 1fr)',columnGap:12}}>
        {(scene.content.labels ?? []).map((label,i)=>{
          const p = reveal(f,scene.anchor_frames[i] ?? 0,8);
          const swing = i === 0 ? opening : 0;
          return <div key={label} style={{display:'grid',justifyItems:'center',gap:5, opacity:.32+.68*p}}>
            <div style={{position:'relative', height:109,width:80,boxSizing:'border-box',borderRadius:'8px 8px 0 0',
              border:'4px solid #143672',borderBottom:'none',perspective:360,background:'#D8E7FF'}}>
              <div style={{position:'absolute',inset:0,background:BLUE,borderRadius:'2px 2px 0 0',transformOrigin:'left center',
                transform:'rotateY(' + (-78*swing) + 'deg)',boxShadow:'inset 0 0 0 1px rgba(255,255,255,.3)'}}>
                <div style={{position:'absolute', right:11, top:56,width:6,height:6,background:WHITE,borderRadius:6}} />
              </div>
              {i > 0 && <div style={{position:'absolute',top:27,left:17,opacity:p}}><DrawIcon name="lock" color={WHITE} size={39}/></div>}
            </div>
            <div style={text(34)}>{label}</div>
          </div>;
        })}
      </div>
      <Interactive.Div name="示意说明" style={{...text(25,SLATE,600), textAlign:'center',marginTop:5}}>{scene.content.detail}</Interactive.Div>
    </div>
  </div>;
}

function Graphic({scene}: {scene: Scene}) {
  const f = useCurrentFrame();
  const duration = scene.end_frame - scene.start_frame;
  const pages: Record<string, ReactNode> = {
    CalendarTurn:<Calendar scene={scene}/>,
    PolicyLocks:<Row scene={scene} examples={false}/>,
    PolicyIcons:<Row scene={scene} examples/>,
    LookThrough:<LookThrough scene={scene}/>,
    PolicyProcess:<Process scene={scene}/>,
    PolicyDoors:<Doors scene={scene}/>,
  };
  if (!(scene.component_id in pages)) throw new Error('Unknown policy graphic ' + scene.component_id);
  return <AbsoluteFill style={{opacity:opacityOut(f,duration)}}>{pages[scene.component_id]}</AbsoluteFill>;
}

function MotionSequence({scenes}: MotionProps) {
  let start = 0;
  return <AbsoluteFill>
    {scenes.map((scene) => {
      const duration = scene.end_frame - scene.start_frame;
      const out = <Sequence key={scene.id} name={scene.title} from={start} durationInFrames={duration}><Graphic scene={scene}/></Sequence>;
      start += duration;
      return out;
    })}
  </AbsoluteFill>;
}

const defaultProps: MotionProps = {scenes: [{
  id:'calendar-example', component_id:'CalendarTurn', start_frame:0, end_frame:75,
  title:'日期卡', anchor_frames:[1], content:{context:'《对外投资管理办法》', value:'2026.12.01', detail:'国家发展改革委令第49号'},
}]};

registerRoot(() => <Composition id="PolicyVisuals" component={MotionSequence} defaultProps={defaultProps}
  width={1080} height={1440} fps={25} durationInFrames={75} calculateMetadata={({props}) => ({
    durationInFrames: props.scenes.reduce((total, s) => total+s.end_frame-s.start_frame, 0),
  })}/>);
