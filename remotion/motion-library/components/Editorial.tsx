import React from 'react';
import {z} from 'zod';
import {commonSchema,text} from '../design/params';
import {Heading,numerals,Panel} from '../design/Panel';
import {getTheme} from '../design/themes';
import {space,type} from '../design/tokens';
import {motion,revealStyle,useMotion} from '../motion/primitives';
import {defineComponent} from './define';

const keywordSchema=commonSchema.extend({
  context:text(28).default('判断一个市场之前'),
  keyword:text(18).default('先统一口径'),
  detail:text(48).default('同一时间范围 · 同一统计单位'),
});
export type KeywordFocusProps=z.input<typeof keywordSchema>;
function KeywordView(props:z.output<typeof keywordSchema>){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  const reveal=progress(.18,.72);
  return <Panel props={props}>
    <div style={{color:theme.muted,fontSize:type.caption}}>{props.context}</div>
    <div style={{display:'inline-block',maxWidth:'100%',marginBlock:space.sm,fontSize:type.display,fontWeight:770,
      color:theme.accent,letterSpacing:'-.05em',clipPath:'inset(0 '+100*(1-reveal)+'% 0 0)'}}>
      {props.keyword}
      <div style={{marginTop:3,height:3,width:72,background:theme.accent}}/>
    </div>
    <div style={{...revealStyle(progress(.56,.4),8),fontSize:type.caption}}>{props.detail}</div>
  </Panel>;
}
export const keywordFocus=defineComponent(keywordSchema,KeywordView);
export const KeywordFocus=keywordFocus.Component;

const side=z.strictObject({label:text(14),statement:text(25)});
const contrastSchema=commonSchema.extend({
  title:text(26).default('价格口径'),
  labelSize:z.number().min(type.body).max(type.display).default(type.body),
  first:side.default({label:'挂牌价',statement:'卖方公开报价'}),
  second:side.default({label:'成交价',statement:'买卖双方约定价格'}),
});
export type ContrastPairProps=z.input<typeof contrastSchema>;
function ContrastView(props:z.output<typeof contrastSchema>){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  return <Panel props={props}>
    <Heading title={props.title} theme={theme}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:space.lg}}>
      {[props.first,props.second].map(({label,statement},index)=><div key={index} style={{
        ...revealStyle(progress(.22+index*.46,.48)),minWidth:0,borderTop:'2px solid '+(index?theme.accent:theme.line),paddingTop:space.md}}>
        <div style={{fontSize:props.labelSize,fontWeight:700,color:index?theme.accent:theme.text,marginBottom:space.sm}}>{label}</div>
        <div style={{fontSize:type.caption,color:theme.muted}}>{statement}</div>
      </div>)}
    </div>
  </Panel>;
}
export const contrastPair=defineComponent(contrastSchema,ContrastView);
export const ContrastPair=contrastPair.Component;

const listItem=z.strictObject({
  title:text(21),
  detail:text(32).optional(),
  revealAt:z.number().finite().min(0).max(90).optional(),
});
const listSchema=commonSchema.extend({
  title:text(24).default('签约前核对'),
  dimPrevious:z.boolean().default(false),
  items:z.array(listItem).min(2).max(5).default([
    {title:'产权主体',detail:'核对登记身份及授权'},
    {title:'合同义务',detail:'确认服务范围和期限'},
    {title:'费用明细',detail:'确认计费和结算方式'},
  ]),
});
export type ListRevealProps=z.input<typeof listSchema>;
function ListView(props:z.output<typeof listSchema>){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  const revealAt=(index:number)=>props.items[index].revealAt??(.2+index*motion.duration.stagger);
  return <Panel props={props}>
    <Heading title={props.title} theme={theme}/>
    {props.items.map(({title,detail},index)=>{
      const rise=progress(revealAt(index),.4);
      const dim=props.dimPrevious&&!props.staticLayout&&index+1<props.items.length
        ? 1-.28*progress(revealAt(index+1),.4) : 1;
      return <div key={index} style={{
      ...revealStyle(rise,12),opacity:rise*dim,paddingBlock:space.sm,
      display:'grid',gridTemplateColumns:'52px minmax(0,1fr)',gap:space.md,borderTop:'1px solid '+theme.line}}>
      <span style={{...numerals,color:theme.accent,fontSize:type.caption,textAlign:'left'}}>0{index+1}</span>
      <div><div style={{fontSize:type.body,fontWeight:660}}>{title}</div>
      {detail&&<div style={{color:theme.muted,fontSize:type.caption,marginTop:space.xs}}>{detail}</div>}</div>
    </div>;
    })}
  </Panel>;
}
export const listReveal=defineComponent(listSchema,ListView);
export const ListReveal=listReveal.Component;

const countSchema=commonSchema.extend({
  label:text(25).default('样本总量'),
  from:z.number().min(-1e12).max(1e12).default(0),
  value:z.number().min(-1e12).max(1e12).default(12640),
  prefix:z.string().max(5).default(''),
  unit:z.string().max(8).default('份'),
  decimals:z.number().int().min(0).max(4).default(0),
  caption:text(44).default('示例数据'),
});
export type NumberCounterProps=z.input<typeof countSchema>;
function CounterView(props:z.output<typeof countSchema>){
  const theme=getTheme(props.theme,props.accent);
  const {progress}=useMotion(props);
  const f=progress(.25,motion.duration.count,motion.settling);
  const raw=props.from+(props.value-props.from)*f;
  const value=Math.abs(raw)<0.5*10**-props.decimals?0:raw;
  const formatted=new Intl.NumberFormat('zh-CN',{
    minimumFractionDigits:props.decimals,maximumFractionDigits:props.decimals,
  }).format(value);
  return <Panel props={props}>
    <div style={{color:theme.muted,fontSize:type.body}}>{props.label}</div>
    <div style={{...numerals,display:'inline-flex',alignItems:'baseline',flexWrap:'wrap',gap:space.sm,
      maxWidth:'100%',fontWeight:760,marginBlock:space.md}}>
      <span style={{color:theme.accent,fontSize:Math.min(type.display,1010/(formatted.length+props.prefix.length)),letterSpacing:'-.045em'}}>
        {props.prefix}{formatted}
      </span><span style={{fontSize:type.body}}>{props.unit}</span>
    </div>
    <div style={{borderTop:'1px solid '+theme.line,paddingTop:space.sm,fontSize:type.caption,color:theme.muted}}>
      {props.caption}
    </div>
  </Panel>;
}
export const numberCounter=defineComponent(countSchema,CounterView);
export const NumberCounter=numberCounter.Component;
