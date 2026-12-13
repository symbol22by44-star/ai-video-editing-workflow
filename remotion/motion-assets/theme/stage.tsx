import type {ComponentType, CSSProperties} from 'react';
import {AbsoluteFill, Easing, Img, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {forAction} from '../web/keyframes.js';
import type {Mode, ActionProgress, Role} from '../web/keyframes.js';

type Tokens = {
  color:Record<'background'|'surface'|'text'|'muted'|'accent'|'onAccent'|'line',string>;
  font:Record<'heading'|'body'|'mono',string>;
  layout:{titleScale:number;density:number;letterSpacing:number};
  shape:{radius:number;border:number}; material:{finish:string;grain:number}; light:{glow:number;shadow:number};
  camera:{perspective:number;tilt:number;yaw:number;depth:number};
  motion:{speed:number;easing:Mode;enter:number;hold:number;exit:number};
  mood:{tone:string;intensity:number}; brand:{mark:string}; frame:{safeX:number;safeTop:number;safeBottom:number};
};

const curves = {
  editorial:Easing.bezier(.22,1,.36,1), smooth:Easing.bezier(.42,0,.24,1), snappy:Easing.bezier(.16,.92,.28,1),
};

export function ThemeStage<T extends {title:string; subtitle:string; seconds:number}>({Asset,content,tokens,logoData}: {
  Asset:ComponentType<T & {progress:number;action?:ActionProgress;scale:number;portrait:boolean;camera:Tokens['camera']; intensity:number}>;
  content:T;tokens:Tokens;logoData:string|null;
}) {
  const {width,height,fps,durationInFrames} = useVideoConfig();
  const frame = useCurrentFrame();
  const {color,font,layout,shape,material,light,camera,motion,mood,brand} = tokens;
  const portrait = height>width;
  const q = Math.min(width/(portrait?1100:1440),height/900);
  const duration = (durationInFrames-1)/fps;
  const time = frame/fps;
  const exitSeconds = motion.exit/motion.speed;
  const enterSeconds = motion.enter/motion.speed;
  const fit = Math.min(1,duration/(enterSeconds+motion.hold+exitSeconds));
  const exitAt = duration - exitSeconds*fit;
  const mode=motion.easing;
  const directed=mode==='directed'||typeof mode==='object';
  const legacy=typeof mode==='string'&&mode!=='directed'?curves[mode]:curves.editorial;
  const options=(role:Role)=>({extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:forAction(mode,role,legacy)} as const);
  const fadeIn=interpolate(time,[0,enterSeconds*fit*.55],[0,1],options('opacity'));
  const enter=directed?interpolate(time,[0,enterSeconds*fit*.72],[0,1],options('reveal')):fadeIn;
  const action:ActionProgress=(role,delay=0)=>interpolate(time,
    [enterSeconds*fit*(.18+.82*delay),enterSeconds*fit],[0,1],options(role));
  const progress=action('travel');
  const fadeOut=interpolate(time,[exitAt,duration],[1,0],options('exit'));
  const shine = light.glow*(.58+mood.intensity*.42);
  const backdrop = `radial-gradient(ellipse at 76% 16%, ${color.accent}${Math.round(shine*45).toString(16).padStart(2,'0')}, transparent 58%), ${color.background}`;
  const finish = material.finish==='glass' ? `linear-gradient(145deg, ${color.accent}28, ${color.surface} 68%)`
    : material.finish==='metal' ? `linear-gradient(160deg, ${color.surface}, ${color.line} 82%)` : color.surface;
  const variables = {
    '--surface':color.surface, '--finish':finish, '--ink':color.text, '--muted':color.muted, '--accent':color.accent,
    '--on-accent':color.onAccent, '--line':color.line, '--mono':`${font.mono}, Consolas, monospace`,
    '--radius':`${shape.radius*q}px`, '--border':`${shape.border*q}px`, '--shadow':`0 ${q*14}px ${q*38}px rgba(4,10,21,${light.shadow})`,
    '--size':`${q}px`, '--density':layout.density,
  } as CSSProperties;
  return <AbsoluteFill style={{...variables,background:backdrop,color:color.text,fontFamily:`${font.body}, Microsoft YaHei, sans-serif`}}>
    {material.grain>0 && <AbsoluteFill style={{opacity:material.grain,
      background:`repeating-linear-gradient(170deg, ${color.line} 0px, transparent 1px, transparent 6px)`}}/>}
    <div style={{position:'absolute',inset:`${tokens.frame.safeTop*100}% ${tokens.frame.safeX*100}% ${tokens.frame.safeBottom*100}%`,
      display:'flex',flexDirection:'column',gap:(portrait?31:24)*q/layout.density,opacity:fadeIn*fadeOut,
      transform:`translateY(${(1-enter)*17*q}px)`}}>
      <header style={{display:'flex',justifyContent:'space-between',gap:24*q,alignItems:'flex-start'}}>
        <div style={{minWidth:0}}>
          <div style={{borderLeft:`${6*q}px solid ${color.accent}`,paddingLeft:16*q,fontSize:(portrait?61:65)*q*layout.titleScale,
            fontWeight:760,lineHeight:1.13,letterSpacing:`${layout.letterSpacing}em`,fontFamily:`${font.heading}, Microsoft YaHei, sans-serif`}}>{content.title}</div>
          <div style={{fontSize:24*q,color:color.muted,marginTop:12*q,paddingLeft:22*q,lineHeight:1.3}}>{content.subtitle}</div>
        </div>
        {logoData ? <Img src={logoData} style={{width:152*q,height:54*q,objectFit:'contain',objectPosition:'top right'}}/>
          : brand.mark && <span style={{borderBottom:`${2*q}px solid ${color.accent}`,paddingBottom:7*q,color:color.text,fontSize:21*q,flexShrink:0}}>{brand.mark}</span>}
      </header>
      <div style={{flex:1,position:'relative',minHeight:0}}>
        <Asset {...content} progress={progress} action={directed?action:undefined} scale={q} portrait={portrait} camera={camera} intensity={mood.intensity}/>
      </div>
    </div>
  </AbsoluteFill>;
}
