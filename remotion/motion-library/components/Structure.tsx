import React from 'react';
import {z} from 'zod';
import {commonSchema,normalized,text,type CommonProps} from '../design/params';
import {Heading,numerals,Panel} from '../design/Panel';
import {getTheme} from '../design/themes';
import {space,type} from '../design/tokens';
import {revealStyle,useMotion} from '../motion/primitives';
import {defineComponent} from './define';

type Step = {title:string; detail?:string; marker:string};
function SequenceView({props, title,steps,dateMarkers=false}:{
  props:CommonProps;title:string;steps:Step[];dateMarkers?:boolean;
}){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  return <Panel props={props}>
    <Heading title={title} theme={theme}/>
    <div style={{display:'grid'}}>
      {steps.map(({title,detail,marker},index)=>{
        const f=progress(.24+index*.26,.45);
        const next=index<steps.length-1;
        return <div key={index} style={{display:'grid',gridTemplateColumns:(dateMarkers?'166px':'64px')+' minmax(0,1fr)',
          minHeight:104,position:'relative'}}>
          <div style={{position:'relative',textAlign:'left',paddingRight:32}}>
            {next&&<div style={{position:'absolute',right:7,top:21,bottom:-19,width:2,background:theme.line}}>
              <div style={{height:'100%',background:theme.accent,transformOrigin:'top',scale:'1 '+progress(.38+index*.26,.42)}}/>
            </div>}
            <div style={{...numerals,fontSize:dateMarkers?20:type.caption,color:theme.accent,opacity:f}}>{marker}</div>
            <div style={{position:'absolute',right:0,top:12,borderRadius:20,width:16,height:16,background:theme.surface,
              border:'2px solid '+theme.accent,opacity:f}}/>
          </div>
          <div style={{...revealStyle(f,11),paddingLeft:space.lg,paddingBottom:space.sm}}>
            <div style={{fontWeight:710,fontSize:type.body}}>{title}</div>
            {detail&&<div style={{fontSize:type.caption,color:theme.muted,marginTop:space.xs}}>{detail}</div>}
          </div>
        </div>;
      })}
    </div>
  </Panel>;
}

const step=z.strictObject({title:text(20),detail:text(35).optional()});
const processSchema=commonSchema.extend({
  title:text(25).default('跨境设立流程'),
  steps:z.array(step).min(2).max(5).default([
    {title:'确认经营范围',detail:'明确本地运营需求'},
    {title:'准备登记资料',detail:'整理主体与授权文件'},
    {title:'完成后续配置',detail:'对接财税和办公支持'},
  ]),
});
export type ProcessFlowProps=z.input<typeof processSchema>;
export const processFlow=defineComponent(processSchema,(props)=><SequenceView props={props} title={props.title}
  steps={props.steps.map((step,index)=>({...step,marker:'0'+(index+1)}))}/>);
export const ProcessFlow=processFlow.Component;

const event=z.strictObject({date:z.iso.date(),title:text(20),detail:text(35).optional()});
const timelineSchema=commonSchema.extend({
  title:text(25).default('信息披露时间线'),
  events:z.array(event).min(2).max(5).default([
    {date:'2026-01-12',title:'发布征求意见稿',detail:'示例时间与事件'},
    {date:'2026-02-09',title:'征集意见截止'},
    {date:'2026-03-20',title:'公布最终版本'},
  ]),
}).superRefine(({events},ctx)=>{
  events.forEach(({date},i)=>{
    if(i>0&&date<events[i-1].date) ctx.addIssue({code:'custom',path:['events',i,'date'],message:'日期须非递减排列'});
  });
});
export type TimelineProps=z.input<typeof timelineSchema>;
export const timeline=defineComponent(timelineSchema,(props)=><SequenceView props={props} title={props.title}
  steps={props.events.map(({date,...rest})=>({...rest,marker:date}))} dateMarkers/>);
export const Timeline=timeline.Component;

const node=z.strictObject({id:z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,23}$/),label:text(8),
  x:normalized.min(.15).max(.85),y:normalized.min(.13).max(.87),emphasis:z.boolean().default(false)});
const edge=z.strictObject({from:text(24),to:text(24),label:text(10).optional(),dashed:z.boolean().default(false)});
const relationshipSchema=commonSchema.extend({
  title:text(25).default('托管服务关系'),
  nodes:z.array(node).min(2).max(5).default([
    {id:'owner',label:'房主',x:.22,y:.24,emphasis:false},{id:'agent',label:'托管团队',x:.50,y:.72,emphasis:true},
    {id:'tenant',label:'租客',x:.78,y:.24,emphasis:false},
  ]),
  edges:z.array(edge).min(1).max(7).default([
    {from:'owner',to:'agent',label:'委托管理',dashed:false},{from:'agent',to:'tenant',label:'本地对接',dashed:false},
  ]),
}).superRefine(({nodes,edges},ctx)=>{
  const ids=new Set(nodes.map(({id})=>id));
  if(ids.size!==nodes.length) ctx.addIssue({code:'custom',path:['nodes'],message:'节点 ID 必须唯一'});
  nodes.forEach((a,i)=>nodes.slice(i+1).forEach((b)=>{
    if(Math.abs(a.x-b.x)<.24&&Math.abs(a.y-b.y)<.20){
      ctx.addIssue({code:'custom',path:['nodes',i],message:'节点位置重叠'});
    }
  }));
  const seen=new Set<string>();
  edges.forEach(({from,to},i)=>{
    const key=from+'>'+to;
    if(!ids.has(from)||!ids.has(to)||from===to||seen.has(key)){
      ctx.addIssue({code:'custom',path:['edges',i],message:'关系必须引用两个不同的现有节点且不重复'});
    }
    seen.add(key);
  });
});
export type RelationshipDiagramProps=z.input<typeof relationshipSchema>;
function RelationshipView(props:z.output<typeof relationshipSchema>){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  const width=752,height=410;
  const getPoint=({x,y}: {x:number;y:number})=>({x:x*width,y:y*height});
  return <Panel props={props}>
    <Heading title={props.title} theme={theme}/>
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{display:'block'}}>
      {props.edges.map(({from,to,label,dashed},i)=>{
        const a=getPoint(props.nodes.find(({id})=>id===from)!);
        const b=getPoint(props.nodes.find(({id})=>id===to)!);
        const dx=b.x-a.x,dy=b.y-a.y;
        const trim=Math.min(0.46,Math.min(91/Math.max(Math.abs(dx),1),43/Math.max(Math.abs(dy),1)));
        const f=progress(.43+i*.12,.54);
        const x=a.x+dx*trim+(1-2*trim)*dx*f,y=a.y+dy*trim+(1-2*trim)*dy*f;
        const angle=Math.atan2(dy,dx)*180/Math.PI;
        return <g key={from+'>'+to} opacity={f}>
          <line x1={a.x+dx*trim} y1={a.y+dy*trim} x2={x} y2={y} strokeWidth={2.7} stroke={theme.accent} strokeDasharray={dashed?'7 7':undefined}/>
          <path d="M-11-6 0 0-11 6" transform={`translate(${x} ${y}) rotate(${angle})`} fill="none" stroke={theme.accent} strokeWidth={2.7}/>
          {label&&<text x={(a.x+b.x)/2} y={(a.y+b.y)/2-12} textAnchor="middle" fontSize="22"
            fill={theme.text} stroke={theme.surface} strokeWidth={8} paintOrder="stroke" opacity={progress(.72+i*.12,.35)}>
            {label}
          </text>}
        </g>;
      })}
      {props.nodes.map((item,i)=>{
        const {x,y}=getPoint(item);
        return <g key={item.id} opacity={progress(.12+i*.1,.4)}>
          <rect x={x-87} y={y-39} width={174} height={78} rx={12} fill={theme.field}
            stroke={item.emphasis?theme.accent:theme.line} strokeWidth={2}/>
          <text x={x} y={y+10} textAnchor="middle" fontSize={item.label.length>6?20:26} fontWeight={680}
            fill={item.emphasis?theme.accent:theme.text}>{item.label}</text>
        </g>;
      })}
    </svg>
  </Panel>;
}
export const relationshipDiagram=defineComponent(relationshipSchema,RelationshipView);
export const RelationshipDiagram=relationshipDiagram.Component;
