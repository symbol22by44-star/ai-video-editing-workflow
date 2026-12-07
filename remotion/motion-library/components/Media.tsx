import React from 'react';
import {Img,OffthreadVideo,staticFile} from 'remotion';
import {z} from 'zod';
import {commonSchema,normalized,relativeMedia,text} from '../design/params';
import {Heading,Panel} from '../design/Panel';
import {getTheme} from '../design/themes';
import {space,type} from '../design/tokens';
import {useMotion} from '../motion/primitives';
import {defineComponent} from './define';

const mediaSchema=commonSchema.extend({
  title:text(26).default('区位资料'),
  caption:text(46).default('示例画面 · 城市轮廓'),
  source:text(42).optional(),
  src:relativeMedia.optional(),
  kind:z.enum(['image','video']).default('image'),
  fit:z.enum(['contain','cover']).default('contain'),
  aspectRatio:z.number().min(.85).max(2.4).default(1.65),
}).superRefine(({kind,src},ctx)=>{
  if(kind==='video'&&!src) ctx.addIssue({code:'custom',path:['src'],message:'视频模式需要本地素材路径'});
});
export type MediaFrameProps=z.input<typeof mediaSchema>;
function MediaView(props:z.output<typeof mediaSchema>){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  const mediaStyle={width:'100%',height:'100%',objectFit:props.fit} as const;
  const reveal=progress(.18,.68);
  return <Panel props={props}>
    <Heading title={props.title} theme={theme}/>
    <div style={{position:'relative',aspectRatio:props.aspectRatio,background:theme.field,borderRadius:12,overflow:'hidden',
      clipPath:'inset('+(1-reveal)*12+'% '+(1-reveal)*4+'% round 12px)',opacity:reveal}}>
      {props.src ? props.kind==='video'
        ? <OffthreadVideo src={staticFile(props.src)} muted style={mediaStyle}/>
        : <Img src={staticFile(props.src)} style={mediaStyle}/>
        : <svg viewBox="0 0 744 440" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
            <rect width="744" height="440" fill={theme.field}/>
            <circle cx="555" cy="105" r="54" fill={theme.accent}/>
            <path d="M0 306l127-125 102 54 100-118 92 80 44-38 279 153v128H0Z" fill={theme.accent} opacity=".24"/>
            <path d="M0 324h74v-45h55v45h77v-77h64v49h58v-64h70v92h51v-44h72v44h57v-88h69v59h97v145H0Z" fill={theme.accent} opacity=".76"/>
            <path d="M0 344h744M0 383h744" stroke={theme.surface} opacity=".38"/>
          </svg>}
    </div>
    <div style={{marginTop:space.sm,color:theme.text,fontSize:type.caption,opacity:progress(.58,.52)}}>{props.caption}</div>
    {props.source&&<div style={{marginTop:space.xs,color:theme.muted,fontSize:type.micro}}>{props.source}</div>}
  </Panel>;
}
export const mediaFrame=defineComponent(mediaSchema,MediaView);
export const MediaFrame=mediaFrame.Component;

const highlight=z.strictObject({x:normalized,y:normalized,width:z.number().min(.06).max(1),height:z.number().min(.035).max(1)})
  .refine(({x,y,width,height})=>x+width<=1.000001&&y+height<=1.000001,'高亮区域必须位于页面内');
const documentSchema=commonSchema.extend({
  title:text(25).default('定位资料中的关键条款'),
  caption:text(48).default('示例文档 · 服务交接'),
  source:text(42).optional(),
  src:relativeMedia.optional(),
  pageAspect:z.number().min(.9).max(2.25).default(1.65),
  region:highlight.default({x:.07,y:.36,width:.86,height:.24}),
});
export type DocumentHighlightProps=z.input<typeof documentSchema>;
function DocumentView(props:z.output<typeof documentSchema>){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  const f=progress(.38,.72);
  const {x,y,width,height}=props.region;
  const box={position:'absolute',left:x*100+'%',top:y*100+'%',width:width*100+'%',height:height*100+'%'} as const;
  return <Panel props={props}>
    <Heading title={props.title} caption={props.caption} theme={theme}/>
    <div style={{position:'relative',aspectRatio:props.pageAspect,overflow:'hidden',borderRadius:10,background:'#FFFFFF'}}>
      {props.src ? <Img src={staticFile(props.src)} style={{width:'100%',height:'100%',objectFit:'fill'}}/>
        : <svg width="100%" height="100%" viewBox="0 0 752 456" preserveAspectRatio="none" style={{display:'block'}}>
          <path d="M58 145H688M58 306H688M58 356H640M58 384H665" stroke="#abb1af" strokeWidth="4" opacity=".63"/>
          <text x="58" y="93" fontSize="47" fontWeight="730" fill="#233243">服务交接约定</text>
          <text x="68" y="242" fontSize="31" fontWeight="640" fill="#233243">交接事项须书面确认。</text>
        </svg>}
      <div style={{...box,boxSizing:'border-box',border:'4px solid '+theme.accent,borderRadius:7,
        boxShadow:'0 0 0 1000px #0d1523a0',opacity:f}}/>
    </div>
    {props.source&&<div style={{marginTop:space.sm,color:theme.muted,fontSize:type.micro}}>{props.source}</div>}
  </Panel>;
}
export const documentHighlight=defineComponent(documentSchema,DocumentView);
export const DocumentHighlight=documentHighlight.Component;
