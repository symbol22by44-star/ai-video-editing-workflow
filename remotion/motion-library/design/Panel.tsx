import React from 'react';
import type {CSSProperties, ReactNode} from 'react';
import {useVideoConfig} from 'remotion';
import type {CommonProps} from './params';
import {getTheme, type Theme} from './themes';
import {layout,space,type} from './tokens';
import {revealStyle, useMotion} from '../motion/primitives';

const anchors: Record<CommonProps['anchor'],string> = {
  'top-left':'0 0',top:'-50% 0','top-right':'-100% 0',
  left:'0 -50%',center:'-50% -50%',right:'-100% -50%',
  'bottom-left':'0 -100%',bottom:'-50% -100%','bottom-right':'-100% -100%',
};
export function Panel({props,children}: {props: CommonProps; children:ReactNode}) {
  const {width,height}=useVideoConfig();
  const theme=getTheme(props.theme,props.accent);
  const zoom=Math.min(width*props.maxWidth/layout.designWidth,height/layout.referenceHeight*1.2)*props.scale;
  const origin=anchors[props.anchor].split(' ').map((value)=>value==='0'?'0%':value.slice(1)).join(' ');
  const clock=useMotion(props);
  return <div style={{position:'absolute',left:width*props.x,top:height*props.y,width:layout.designWidth,
    translate:anchors[props.anchor],scale:zoom,transformOrigin:origin}}>
    <section style={{...revealStyle(clock.progress()),boxSizing:'border-box',fontFamily:type.family,lineHeight:1.28,
      color:theme.text,background:theme.surface,borderRadius:layout.radius,padding:space.xl,
      border:'1px solid '+theme.line,borderTop:'3px solid '+theme.accent,textAlign:props.alignment,
      overflowWrap:'anywhere'}}>
      {children}
    </section>
  </div>;
}
export function Heading({title,caption,theme}:{title:string;caption?:string;theme:Theme}) {
  return <header style={{marginBottom:space.lg}}>
    <div style={{fontSize:type.heading,fontWeight:740,letterSpacing:'-.03em'}}>{title}</div>
    {caption&&<div style={{fontSize:type.caption,color:theme.muted,marginTop:space.xs}}>{caption}</div>}
  </header>;
}
export const numerals:CSSProperties={fontVariantNumeric:'tabular-nums',fontFeatureSettings:'"tnum"'};
