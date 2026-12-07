import React, {useId} from 'react';
import {z} from 'zod';
import {commonSchema,text} from '../design/params';
import {getTheme} from '../design/themes';
import {layout,space} from '../design/tokens';
import {Panel,numerals} from '../design/Panel';
import {useMotion,motion} from '../motion/primitives';
import {defineComponent} from './define';
import geography from '../geodata/greece-relief.json';

const pointSchema = z.strictObject({
  label:text(18),
  longitude:z.number().min(19.3).max(29.5),
  latitude:z.number().min(34.9).max(42.2),
  side:z.enum(['left','right']).default('right'),
  primary:z.boolean().default(false),
});
const greeceMapSchema=commonSchema.extend({
  title:text(8).default('希腊'),
  subtitle:z.string().trim().max(18).default('GREECE'),
  markers:z.array(pointSchema).max(5).default([
    {label:'塞萨洛尼基',longitude:22.9444,latitude:40.6401,side:'right',primary:false},
    {label:'雅典',longitude:23.7275,latitude:37.9838,side:'right',primary:true},
    {label:'伊拉克利翁',longitude:25.1348,latitude:35.3387,side:'right',primary:false},
  ]),
  showNeighbors:z.boolean().default(true),
  showRelief:z.boolean().default(true),
  cameraPush:z.number().min(0).max(.14).default(.09),
});
export type GreeceMapProps=z.input<typeof greeceMapSchema>;

const {west,north,pixelsPerTile}=geography.projection;
const tileY=(lat:number)=>(.5-Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI))*64;
function project(longitude:number,latitude:number){
  return [(longitude-west)/360*64*pixelsPerTile,(tileY(latitude)-tileY(north))*pixelsPerTile] as const;
}
const labels = [
  {title:'阿尔巴尼亚',longitude:19.8,latitude:41.25},
  {title:'北马其顿',longitude:21.75,latitude:41.75},
  {title:'保加利亚',longitude:25.55,latitude:42.63},
  {title:'土耳其',longitude:29.53,latitude:39.45},
];
const greece=geography.shapes.find(({id})=>id==='GRC')!.d;

function MapView(props:z.output<typeof greeceMapSchema>){
  const id=useId();
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  const camera=progress(0,2.6,motion.settling);
  const grow=progress(.13,.78);
  const heading=progress(.55,.51);
  const labelOpacity=progress(.61,.57);
  const scale=1+props.cameraPush*camera;
  const countryTone=props.accent??(props.theme==='maige'?theme.accent:theme.accentInk);
  const url=(name:string)=>'url(#'+id+'-'+name+')';
  const titleX=props.alignment==='left'?78:props.alignment==='right'?762:420;
  const titleAnchor=props.alignment==='left'?'start':props.alignment==='right'?'end':'middle';
  return <Panel props={props}>
    <div style={{margin:-space.xl,overflow:'hidden',borderRadius:layout.radius-1,background:'#071422'}}>
      <svg width="840" height="865" viewBox="0 0 840 865" style={{display:'block',...numerals}}>
        <defs>
          <linearGradient id={id+'-sea'} x2="1" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#132b40"/><stop offset=".64" stopColor="#091727"/><stop offset="1" stopColor="#08121d"/>
          </linearGradient>
          <linearGradient id={id+'-land'} x1=".18" y1="0" x2=".86" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor={countryTone}/><stop offset=".62" stopColor={countryTone}/><stop offset="1" stopColor="#133b79"/>
          </linearGradient>
          <radialGradient id={id+'-edge'} cx=".52" cy=".49" r=".70">
            <stop offset=".43" stopColor="#06111e" stopOpacity="0"/>
            <stop offset="1" stopColor="#06111e" stopOpacity=".70"/>
          </radialGradient>
          <linearGradient id={id+'-title'} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#06111e" stopOpacity=".95"/><stop offset="1" stopColor="#06111e" stopOpacity="0"/>
          </linearGradient>
          <clipPath id={id+'-landmask'}>
            {geography.shapes.map(({id:country,d})=><path key={country} d={d} clipRule="evenodd"/>)}
          </clipPath>
          <clipPath id={id+'-reveal'}><circle cx="376" cy="380" r={grow*750}/></clipPath>
        </defs>
        <rect width="840" height="865" fill={url('sea')}/>
        <g transform={`translate(${-18*camera} ${15*camera}) translate(390 470) scale(${scale}) translate(-390 -470)`}>
          {geography.shapes.map(({id:country,d})=><path key={country} d={d} fillRule="evenodd"
            fill="#263c4b" stroke="#101e2c" strokeWidth="2.1"/>)}
          <g clipPath={url('reveal')}>
            <path d={greece} fill={url('land')} fillRule="evenodd"/>
          </g>
          {props.showRelief&&<image href={geography.relief} width="840" height="865" clipPath={url('landmask')} opacity=".84"/>}
          <path d={greece} fill="none" stroke="#73aaff" strokeOpacity={grow*.2} strokeWidth="8" strokeLinejoin="round"/>
          <path d={greece} fill="none" stroke="#d1e9ff" strokeOpacity={grow*.91} strokeWidth="1.65" strokeLinejoin="round"/>
          {props.showNeighbors&&labels.map(({title,longitude,latitude})=>{
            const [x,y]=project(longitude,latitude);
            return <text key={title} x={x} y={y} fill="#abbdce" opacity={labelOpacity*.74} fontSize="17" textAnchor="middle"
              stroke="#142535" strokeWidth="4" paintOrder="stroke">{title}</text>;
          })}
          {props.markers.map(({label,longitude,latitude,side,primary},index)=>{
            const [x,y]=project(longitude,latitude);
            const at=.84+index*.21;
            const line=progress(at,.48);
            const show=progress(at+.29,.34);
            const pulse=progress(at,.66);
            const sign=side==='right'?1:-1;
            const dx=sign*40,dy=-26;
            return <g key={label+'-'+index} opacity={line}>
              <circle cx={x} cy={y} r={(primary?21:12)+18*pulse} fill="none" stroke="#b2d9ff"
                strokeWidth="1.8" opacity={props.staticLayout?0:(1-pulse)*.72}/>
              <circle cx={x} cy={y} r={primary?12:8} fill="#daefff" opacity=".27"/>
              <circle cx={x} cy={y} r={primary?5.8:4} fill="#fff"/>
              <path d={`M${x+sign*8} ${y-6}l${dx} ${dy}h${sign*15}`} pathLength={1}
                stroke="#dddfff" strokeWidth="2" strokeDasharray="1" strokeDashoffset={1-line} fill="none"/>
              <text x={x+dx+sign*30} y={y+dy} textAnchor={side==='right'?'start':'end'} fontSize={primary?28:22}
                fontWeight={primary?770:650} fill="white" opacity={show} stroke="#0c1e32" strokeWidth="5" paintOrder="stroke">
                {label}
              </text>
            </g>;
          })}
        </g>
        <rect width="840" height="865" fill={url('edge')} pointerEvents="none"/>
        <rect y="0" width="840" height="215" fill={url('title')} pointerEvents="none"/>
        <g opacity={heading} transform={`translate(0 ${(1-heading)*18})`}>
          <text x={titleX} y="120" fill="#fff" fontWeight="820" fontSize="69" letterSpacing="6" textAnchor={titleAnchor}>{props.title}</text>
          {props.subtitle&&<text x={titleX} y="153" fontWeight="680" fontSize="20" letterSpacing="4"
            fill="#bdd6f5" textAnchor={titleAnchor}>{props.subtitle}</text>}
        </g>
      </svg>
    </div>
  </Panel>;
}
export const greeceMap=defineComponent(greeceMapSchema,MapView);
export const GreeceMap=greeceMap.Component;
