import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import brand from '../brand.json';
import typography from '../typography.json';
import motion from '../motion.json';
import {forAction} from '../../../../web/keyframes.js';
import type {Mode,Role} from '../../../../web/keyframes.js';

type Color = 'background'|'surface'|'text'|'muted'|'accent'|'onAccent'|'line';
export type Look = {
  tokens:{color:Record<Color,string>; font:{heading:string;body:string;mono:string}; brand:{mark:string};
    material:{grain:number}; camera:{perspective:number;tilt:number;yaw:number;depth:number};
    motion:{easing?:Mode;speed:number;enter:number;hold:number;exit:number}; frame:{safeX:number;safeTop:number;safeBottom:number}};
};
export type Base = {title:string; subtitle:string; look:Look};
type Scene = keyof typeof motion.stage;

export const paletteMaterial = brand.palette.solidMaterial;
export const type = typography.type;
export const spatial = motion.spatial;
const grid = typography.grid;
const actions:Record<string,Role>={
  trace:'connect', aperture:'travel', camera:'camera', sphere:'travel', settle:'settle',
  align:'travel', bars:'data', focus:'focus', organize:'travel', connect:'connect', conclude:'reveal',
};
const curves = {
  reveal:Easing.bezier(...motion.easing.reveal as [number,number,number,number]),
  travel:Easing.bezier(...motion.easing.travel as [number,number,number,number]),
  settle:Easing.bezier(...motion.easing.settle as [number,number,number,number]),
};

export function useFrameBoard(look:Look,scene:Scene) {
  const {width,height,fps,durationInFrames}=useVideoConfig();
  const frame=useCurrentFrame();
  const scale=width/grid.portraitWidth;
  const h=height/scale;
  const top=Math.max(84,Math.round(h*look.tokens.frame.safeTop/12)*12);
  const left=Math.max(grid.margin,Math.round(grid.portraitWidth*look.tokens.frame.safeX/12)*12);
  const usable=grid.portraitWidth-2*left;
  const column=(usable-(grid.columns-1)*grid.gutter)/grid.columns;
  const bottom=h-Math.max(130,Math.round(h*look.tokens.frame.safeBottom/12)*12);
  const cues=motion.stage[scene];
  const last=Math.max(...Object.values(cues).map(range=>range[1]));
  const settle=Math.max(motion.pacing.holdMinSeconds,look.tokens.motion.hold);
  const available=durationInFrames/fps-settle;
  const baseTempo=look.tokens.motion.speed*1.17/look.tokens.motion.enter;
  const t=frame/fps*Math.max(baseTempo,last/Math.max(1,available));
  const mode=look.tokens.motion.easing;
  const directed=mode==='directed'||typeof mode==='object';
  const beat=(key:string,curve:keyof typeof curves='reveal',delay=0)=>{
    const cue=(cues as Record<string,number[]>)[key];
    const easing=forAction(mode,actions[key]??curve,curves[curve]);
    const range=delay && directed ? [cue[0]+(cue[1]-cue[0])*delay,cue[1]] : cue;
    return interpolate(t,range,[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing});
  };
  return {h,scale,top,left,usable,column,bottom,beat,directed};
}

export type FrameBoard = ReturnType<typeof useFrameBoard>;

export function Canvas({look,b,mode='paper',section,children}:{look:Look;b:FrameBoard;
  mode?:'paper'|'poster'|'lab';section:string;children:ReactNode}) {
  const t=look.tokens;
  const fontFace=`@font-face{font-family:'Source Han Sans SC';src:url(${staticFile('banana/source-han-sans-cn.woff2')}) format('woff2');font-weight:250 900;font-display:swap}`
    +[400,600,800].map(weight=>`@font-face{font-family:Inter;src:url(${staticFile(`fonts/inter-${weight}.woff2`)}) format('woff2');font-weight:${weight};font-display:swap}`).join('');
  const css={
    '--paper':t.color.background,'--ink':t.color.text,'--rule':t.color.line,'--grey':t.color.muted,
    '--yellow':t.color.accent,'--pale':t.color.surface,'--material':paletteMaterial,
    '--heading':`${t.font.heading}, sans-serif`,'--body':`${t.font.body}, sans-serif`,
    '--mono':`${t.font.mono}, Arial, sans-serif`,
    fontFamily:`${t.font.body}, sans-serif`,background:mode==='poster'?t.color.accent:mode==='lab'?t.color.surface:t.color.background,
    color:t.color.text,position:'absolute',width:grid.portraitWidth,height:b.h,transform:`scale(${b.scale})`,transformOrigin:'top left',overflow:'hidden',
  } as CSSProperties;
  return <AbsoluteFill><div style={css}>
    <style>{fontFace}</style>
    {mode!=='poster'&&t.material.grain>0&&<div style={{position:'absolute',inset:0,opacity:t.material.grain,
      background:'repeating-linear-gradient(163deg, var(--grey) 0 1px, transparent 1px 4px)',pointerEvents:'none'}}/>}
    <div style={{position:'absolute',left:b.left,right:b.left,top:b.top,display:'flex',alignItems:'baseline',justifyContent:'space-between',gap:18,
      borderTop:'2px solid var(--ink)',paddingTop:14,fontWeight:700}}>
      <span style={{fontFamily:'var(--mono)',fontWeight:800,letterSpacing:'-.06em',fontSize:32}}>{t.brand.mark}</span>
      <span style={{fontSize:type.meta,letterSpacing:'.04em'}}>{section}</span>
    </div>
    {children}
  </div></AbsoluteFill>;
}

export function Heading({b,y,title,subtitle,size=type.headline}:{b:FrameBoard;y:number;title:string;subtitle:string;size?:number}) {
  return <div style={{position:'absolute',left:b.left,right:b.left,top:y}}>
    <div style={{fontFamily:'var(--heading)',fontWeight:type.weights.headline,fontSize:size,lineHeight:type.lineHeight.display,
      letterSpacing:`${type.letterSpacing}em`,overflowWrap:'anywhere'}}>{title}</div>
    <div style={{marginTop:20,fontSize:type.secondary,lineHeight:type.lineHeight.text,fontWeight:type.weights.body}}>{subtitle}</div>
  </div>;
}

export function Footnote({b,children}:{b:FrameBoard;children:ReactNode}) {
  return <div style={{position:'absolute',left:b.left,right:b.left,bottom:b.h-b.bottom,display:'flex',alignItems:'center',gap:14,
    borderTop:'2px solid var(--ink)',paddingTop:12,fontSize:type.credit,lineHeight:1.26,fontWeight:500}}>{children}</div>;
}

export function Marker({kind,size=26,color='var(--ink)'}:{kind:number;size?:number;color?:string}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{display:'block',flexShrink:0}}>
    {kind===0?<circle cx="12" cy="12" r="8.8" fill="none" stroke={color} strokeWidth="2.6"/>
      :kind===1?<rect x="4" y="4" width="16" height="16" fill={color}/>
      :<path d="M12 2.5 22 20.5H2Z" fill={color}/>}
  </svg>;
}
