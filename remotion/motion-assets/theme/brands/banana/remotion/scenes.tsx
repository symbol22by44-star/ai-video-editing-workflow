import {useId} from 'react';
import {Freeze, Img, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Canvas, Footnote, Heading, Marker, paletteMaterial, spatial, type, useFrameBoard} from './frame';
import type {Base, Look} from './frame';

const mix=(from:number,to:number,p:number)=>from+(to-from)*p;
const clamp=(value:number)=>Math.max(0,Math.min(1,value));
const ink='var(--ink)',yellow='var(--yellow)',paper='var(--paper)',rule='var(--rule)';

export function Geometry({look,title,subtitle}:Base) {
  const b=useFrameBoard(look,'geometry');
  const id=useId();
  const draw=b.beat('trace'),wipe=b.beat('aperture','travel'),copy=b.beat('title');
  const top=b.top+118;
  const height=b.h*.50;
  const disc=200+((1-wipe)*135);
  const arcs=Array.from({length:10},(_,i)=>{
    const radius=115+i*24;
    return `M ${452-radius} 706 V 382 Q ${452-radius} ${382-radius} 452 ${382-radius} H ${630+i*25}`;
  });
  return <Canvas look={look} b={b} section="视角">
    <svg viewBox="0 0 900 730" width={b.usable} height={height} style={{position:'absolute',top,left:b.left,overflow:'hidden'}}>
      <defs><clipPath id={id}><circle cx={mix(314,548,wipe)} cy={mix(452,360,wipe)} r={disc*wipe}/></clipPath></defs>
      <path d="M10 706H884M742 76V705" stroke={rule} strokeWidth="2"/>
      <circle cx={mix(314,548,wipe)} cy={mix(452,360,wipe)} r={disc} fill={yellow}/>
      {arcs.map((d,index)=><path key={d} d={d} pathLength="1" fill="none" stroke={ink} strokeWidth="10" strokeDasharray="1"
        strokeDashoffset={1-clamp((draw-index*.026)/(1-index*.026))}/>)}
      <g clipPath={`url(#${id})`}>
        {arcs.map(d=><path key={d} d={d} stroke={paper} strokeWidth="9" fill="none"/>) }
      </g>
      <circle cx="741" cy="706" r="8" fill={ink}/>
    </svg>
    <div style={{position:'absolute',inset:0,clipPath:`inset(0 0 ${b.h-(top+height+26)-240*copy}px 0)`}}>
      <Heading b={b} y={top+height+26} title={title} subtitle={subtitle}/>
    </div>
  </Canvas>;
}

export function TypePoster({look,title,subtitle}:Base) {
  const b=useFrameBoard(look,'type');
  const words=title.split('\n');
  const size=Math.min(b.h>1550?361:302,b.usable/(Math.max(...words.map(word=>[...word].length))*.97));
  const y=b.top+(b.h>1550?214:150);
  const first=b.beat('first'),second=b.beat('second','settle'),note=b.beat('note');
  const stripHeight=size*1.14;
  return <Canvas look={look} b={b} mode="poster" section="观点">
    <div style={{position:'absolute',left:b.left,right:b.left,top:y,borderTop:'4px solid var(--ink)'}}>
      {words.map((line,index)=>{
        const reveal=index===0?first:second;
        return <div key={index} style={{height:stripHeight,position:'relative',overflow:'hidden',display:'flex',alignItems:'center',
          justifyContent:index===1?'end':'start',borderBottom:'4px solid var(--ink)',whiteSpace:'nowrap'}}>
          <div style={{fontFamily:'var(--heading)',fontSize:size,fontWeight:type.weights.cover,lineHeight:1.02,letterSpacing:'-.075em',
            clipPath:`inset(0 ${100*(1-reveal)}% 0 0)`,transform:`translateX(${(1-reveal)*(index===0?-90:110)}px)`}}>{line}</div>
          {index===1&&[...line].length<=2&&<div style={{position:'absolute',left:0,width:stripHeight*.39,height:stripHeight*.39,background:ink,
            borderRadius:'50% 50% 0 50%',transform:`rotate(${mix(-90,0,second)}deg) scale(${second})`,transformOrigin:'left center'}}/>}
        </div>;
      })}
    </div>
    <div style={{position:'absolute',left:b.left,right:b.left,top:y+words.length*stripHeight+48,fontSize:type.secondary,
      maxWidth:b.usable*.73,lineHeight:1.3,clipPath:`inset(0 0 ${100*(1-note)}% 0)`}}>{subtitle}</div>
    <div style={{position:'absolute',left:b.left,right:b.left,bottom:b.h-b.bottom,height:6,background:ink,transform:`scaleX(${second})`,transformOrigin:'left'}}/>
  </Canvas>;
}

type Point=[number,number,number];
const points=(nodes:number[][])=>nodes.map(p=>p.map(v=>v.toFixed(2)).join(',')).join(' ');
function projectedSpace(look:Look,camera:number){
  const y=mix(look.tokens.camera.yaw+spatial.cameraDegrees*.75,look.tokens.camera.yaw+1,camera)*Math.PI/180;
  const tilt=mix(.67,.84,camera)+(look.tokens.camera.tilt-37)*.007;
  const distance=look.tokens.camera.perspective;
  return ([x,elevation,z]:Point)=>{
    const u=x*Math.cos(y)-z*Math.sin(y);
    const v=x*Math.sin(y)+z*Math.cos(y);
    const perspective=distance/(distance+v*.42-elevation*.35);
    return [460+u*perspective,402+(v*tilt-elevation*.72)*perspective];
  };
}

export function Space({look,title,subtitle}:Base) {
  const b=useFrameBoard(look,'space');
  const id=useId();
  const settle=b.beat('settle','settle'),cam=b.beat('camera','travel'),hop=b.beat('sphere');
  const project=projectedSpace(look,cam);
  const floor=(x:number,z:number,w:number,d:number,elevation:number)=>[
    project([x,elevation,z]),project([x+w,elevation,z]),project([x+w,elevation,z+d]),project([x,elevation,z+d]),
  ];
  const depth=look.tokens.camera.depth/116;
  const pieces=[
    {x:-259,z:-211,w:234,d:217,height:60,face:paper,side:'#BDBAB0'},
    {x:8,z:-211,w:221,d:217,height:110,face:yellow,side:paletteMaterial},
    {x:-88,z:32,w:260,d:247,height:43,face:ink,side:'#11110F'},
  ];
  const sphere=project([mix(305,-164,hop),spatial.raise*depth+65+52*Math.sin(Math.PI*hop),mix(112,-115,hop)]);
  const floatingShadow=project([mix(305,-164,hop)+42,49*depth,mix(112,-115,hop)+39]);
  const top=b.top+128,height=b.h*.54;
  return <Canvas look={look} b={b} mode="lab" section="形体研究">
    <svg viewBox="0 0 924 785" width={b.usable} height={height} style={{position:'absolute',top,left:b.left}}>
      <defs>
        <filter id={`${id}-cast`} x="-35%" y="-35%" width="180%" height="180%"><feGaussianBlur stdDeviation="13"/></filter>
        <filter id={`${id}-contact`} x="-40%" y="-48%" width="200%" height="210%"><feGaussianBlur stdDeviation="10"/></filter>
        <radialGradient id={`${id}-ball`} cx="32%" cy="26%" r="78%"><stop offset="0" stopColor="#FFF0B8"/>
          <stop offset=".48" stopColor={yellow}/><stop offset="1" stopColor={paletteMaterial}/></radialGradient>
        <linearGradient id={`${id}-board`} x2="75%" y2="100%"><stop stopColor={paper}/><stop offset="1" stopColor="#E9E1CF"/></linearGradient>
      </defs>
      <polygon points={points(floor(-356+32,-302+46,713,638,-16))} fill={ink} opacity={spatial.shadowOpacity} filter={`url(#${id}-cast)`}/>
      <polygon points={points([...floor(-356,-302,713,638,0).slice(2),...floor(-356,-302,713,638,-15).slice(2).reverse()])} fill="#C8BFA4"/>
      <polygon points={points(floor(-356,-302,713,638,0))} fill={`url(#${id}-board)`}/>
      {[-210,7,230].map(x=><polyline key={x} points={points([project([x,.4,-282]),project([x,.4,312])])} stroke="#CFC7B5" strokeWidth="2"/>) }
      {[-208,15,254].map(z=><polyline key={z} points={points([project([-338,.4,z]),project([339,.4,z])])} stroke="#CFC7B5" strokeWidth="2"/>) }
      {pieces.map((item,index)=>{
        const landed=clamp((settle-index*.11)/(1-index*.11));
        const gap=(1-landed)*240;
        const x=item.x+(1-landed)*(index===1?94:-89);
        const raised=floor(x,item.z,item.w,item.d,gap+item.height*depth);
        const base=floor(x,item.z,item.w,item.d,gap);
        const [keyX,keyZ]=spatial.keyVector;
        const cast=floor(x-keyX*(25+gap*.13),item.z-keyZ*(24+gap*.11),item.w,item.d,3);
        return <g key={item.x}>
          <polygon points={points(cast)} fill={ink} opacity={.23-.10*(1-landed)} filter={`url(#${id}-cast)`}/>
          <polygon points={points([raised[1],raised[2],base[2],base[1]])} fill={item.side} opacity=".86"/>
          <polygon points={points([raised[2],raised[3],base[3],base[2]])} fill={item.side}/>
          <polygon points={points(raised)} fill={item.face}/>
          <polygon points={points([raised[0],raised[1],raised[3]])} fill={paper} opacity={index===2?.09:.24}/>
          <polyline points={points([raised[3],raised[0],raised[1]])} fill="none" stroke={paper} strokeWidth="2.7" opacity=".46"/>
        </g>;
      })}
      <ellipse cx={floatingShadow[0]} cy={floatingShadow[1]} rx="61" ry="24" fill={ink} opacity={.14+.1*hop} filter={`url(#${id}-contact)`}/>
      <circle cx={sphere[0]} cy={sphere[1]} r="61" fill={`url(#${id}-ball)`}/>
    </svg>
    <Heading b={b} y={top+height+24} title={title} subtitle={subtitle}/>
  </Canvas>;
}

type NumberRow={label:string;value:number};
const format=(value:number)=>value.toLocaleString('zh-CN',{maximumFractionDigits:1,useGrouping:false});
export function DataTable({look,title,subtitle,rows,unit,source}:Base&{rows:NumberRow[];unit:string;source:string}) {
  const b=useFrameBoard(look,'data');
  const align=b.beat('align','travel'),bars=b.beat('bars'),focus=b.beat('focus');
  const max=Math.max(...rows.map(row=>row.value));
  const focusIndex=rows.findIndex(row=>row.value===max);
  const exponent=Math.pow(10,Math.floor(Math.log10(max/4)));
  const step=Math.ceil(max/4/exponent)*exponent;
  const tableY=b.top+(b.h>1550?450:352);
  const tableHeight=Math.min(640,b.bottom-tableY-108);
  const rowH=(tableHeight-84)/rows.length;
  const labelWidth=b.column*1.58;
  const numberWidth=114;
  const graphWidth=b.usable-labelWidth-numberWidth;
  return <Canvas look={look} b={b} section="数据">
    <Heading b={b} y={b.top+155} title={title} subtitle={subtitle} size={89}/>
    <div style={{position:'absolute',top:tableY,left:b.left,width:b.usable,height:tableHeight,borderTop:'4px solid var(--ink)'}}>
      <div style={{height:84,position:'relative',display:'flex',alignItems:'center',borderBottom:'2px solid var(--ink)',fontSize:26,fontWeight:700}}>
        <div style={{width:labelWidth}}>阶段</div>
        {Array.from({length:5},(_,i)=><span key={i} style={{position:'absolute',left:labelWidth+graphWidth*i/4,
          transform:'translateX(-40%)',fontFamily:'var(--mono)',fontSize:24,opacity:align}}>{format(step*i)}</span>)}
        <div style={{marginLeft:'auto'}}> {unit} </div>
      </div>
      {rows.map((row,index)=>{
        const highlight=index===focusIndex;
        const grow=b.directed?b.beat('bars','reveal',index*.07):clamp((bars-index*.07)/(1-index*.07));
        return <div key={index} style={{height:rowH,position:'relative',display:'flex',alignItems:'center',borderBottom:'2px solid var(--rule)'}}>
          <div style={{position:'absolute',inset:0,background:'var(--pale)',opacity:highlight?focus*.83:0}}/>
          <div style={{width:labelWidth,display:'flex',gap:14,alignItems:'center',fontSize:30,fontWeight:700,position:'relative',
            transform:`translateX(${(1-align)*(index===1?67:index===2?37:104)}px)`}}><Marker kind={index}/>{row.label}</div>
          <div style={{height:'100%',width:graphWidth,position:'relative',display:'flex',alignItems:'center',opacity:align,
            backgroundImage:'linear-gradient(90deg, var(--rule) 2px, transparent 2px)',backgroundSize:'25% 100%'}}>
            <div style={{height:Math.min(49,rowH*.37),width:`${100*row.value/(step*4)*grow}%`,background:ink}}/>
            {highlight&&<div style={{position:'absolute',height:Math.min(49,rowH*.37),width:`${100*row.value/(step*4)*grow}%`,background:yellow,opacity:focus}}/>}
          </div>
          <span style={{marginLeft:'auto',position:'relative',paddingRight:8,fontFamily:'var(--mono)',fontVariantNumeric:'tabular-nums',fontSize:45,fontWeight:800}}>{format(row.value)}</span>
        </div>;
      })}
    </div>
    <Footnote b={b}>{source}</Footnote>
  </Canvas>;
}

export function Broll({look,title,subtitle,media,mediaSeconds,source}:Base&{media:string;mediaSeconds:number;source:string}) {
  const b=useFrameBoard(look,'broll');
  const {fps}=useVideoConfig();
  const frame=useCurrentFrame();
  const open=b.beat('aperture','travel'),caption=b.beat('caption');
  const start=b.top+180;
  const height=b.h*.46;
  const topClip=(1-open)*.13*height;
  const sideClip=(1-open)*b.usable*.23;
  const url=staticFile(media);
  const isVideo=/\.(mp4|webm)$/i.test(media);
  return <Canvas look={look} b={b} section="影像观察">
    <div style={{position:'absolute',top:start-36,left:b.left,right:b.left,height:height+110,background:yellow}}/>
    <div style={{position:'absolute',top:start,left:b.left,right:b.left,height,clipPath:`inset(${topClip}px ${sideClip}px round ${(1-open)*500}px)`,
      background:ink,overflow:'hidden'}}>
      <div style={{width:'100%',height:'100%',transform:`scale(${mix(1.12,1,open)})`}}>
        {isVideo?<Freeze frame={Math.min(frame,Math.max(0,Math.floor(mediaSeconds*fps)-2))}>
          <OffthreadVideo src={url} muted style={{width:'100%',height:'100%',objectFit:'cover',objectPosition:'center 56%'}}/>
        </Freeze>:<Img src={url} style={{width:'100%',height:'100%',objectFit:'cover'}}/>}
      </div>
    </div>
    <div style={{position:'absolute',top:start+height+16,left:b.left,right:b.left,display:'flex',alignItems:'center',gap:12,padding:'0 16px',
      fontFamily:'var(--body)',fontSize:26,fontWeight:700,opacity:caption}}><Marker kind={0} size={21}/>{source}</div>
    <Heading b={b} y={start+height+123} title={title} subtitle={subtitle} size={80}/>
  </Canvas>;
}

export function Logic({look,title,subtitle,inputs,result}:Base&{inputs:string[];result:string}) {
  const b=useFrameBoard(look,'logic');
  const align=b.beat('organize','travel'),join=b.beat('connect','settle'),end=b.beat('conclude');
  const top=b.top+(b.h>1550?408:352);
  const height=b.bottom-top;
  const leaf=b.usable/3;
  const boxWidth=leaf-22;
  const centers=inputs.map((_,i)=>i*leaf+leaf*.5);
  const middle=b.usable*.5;
  const junction=height*.45;
  const outputY=height*.67;
  return <Canvas look={look} b={b} section="关系">
    <Heading b={b} y={b.top+154} title={title} subtitle={subtitle} size={83}/>
    <div style={{position:'absolute',top,left:b.left,width:b.usable,height}}>
      <svg width={b.usable} height={height} style={{position:'absolute',inset:0}} aria-hidden="true">
        {centers.map(x=><path key={x} pathLength="1" d={`M ${x} 112 V ${junction} H ${middle}`} stroke={ink} strokeWidth="4" fill="none"
          strokeDasharray="1" strokeDashoffset={1-join}/>) }
        <path pathLength="1" d={`M ${middle} ${junction} V ${outputY}`} stroke={ink} strokeWidth="4" strokeDasharray="1" strokeDashoffset={1-end}/>
        <circle cx={middle} cy={junction} r={8*join} fill={ink}/>
      </svg>
      {inputs.map((item,index)=><div key={index} style={{position:'absolute',left:centers[index]-boxWidth*.5,top:0,width:boxWidth,height:112,
        display:'flex',justifyContent:'center',alignItems:'center',gap:15,fontSize:34,fontWeight:700,background:paper,
        border:'2px solid var(--ink)',boxSizing:'border-box',transform:`translate(${(1-align)*(index-1)*33}px,${(1-align)*(index%2===0?104:173)}px)`}}>
        <Marker kind={index}/>{item}
      </div>)}
      <div style={{position:'absolute',left:b.column+18,right:b.column+18,top:outputY,height:152,display:'grid',placeItems:'center',
        background:yellow,fontWeight:800,fontFamily:'var(--heading)',fontSize:57,letterSpacing:'-.055em',
        clipPath:`inset(0 ${50*(1-end)}% 0 ${50*(1-end)}%)`}}>{result}</div>
    </div>
  </Canvas>;
}
