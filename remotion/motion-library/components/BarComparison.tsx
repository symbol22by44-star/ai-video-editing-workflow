import React from 'react';
import {z} from 'zod';
import {commonSchema,text} from '../design/params';
import {getTheme} from '../design/themes';
import {space,type} from '../design/tokens';
import {Heading,numerals,Panel} from '../design/Panel';
import {motion,revealStyle,useMotion} from '../motion/primitives';
import {defineComponent} from './define';

const row=z.strictObject({label:text(20),value:z.number().min(0).max(1e12),emphasis:z.boolean().default(false)});
export const barComparisonSchema=commonSchema.extend({
  title:text(26).default('渠道成交对比'),
  caption:text(42).default('示例数据 · 同期、同口径'),
  items:z.array(row).min(2).max(5).default([
    {label:'渠道 A',value:72,emphasis:true},{label:'渠道 B',value:53,emphasis:false},{label:'渠道 C',value:34,emphasis:false},
  ]),
  unit:z.string().max(8).default('件'),
  decimals:z.number().int().min(0).max(3).default(0),
  maxValue:z.number().positive().max(1e12).optional(),
}).superRefine(({maxValue,items},ctx)=>{
  if(maxValue!==undefined&&items.some(({value})=>value>maxValue)){
    ctx.addIssue({code:'custom',path:['maxValue'],message:'共同刻度上限须大于或等于所有数值'});
  }
});
export type BarComparisonProps=z.input<typeof barComparisonSchema>;

function BarView(props:z.output<typeof barComparisonSchema>) {
  const {items,title,caption,unit,maxValue,decimals}=props;
  const theme=getTheme(props.theme,props.accent);
  const clock=useMotion(props);
  const maximum=maxValue ?? (Math.max(...items.map(({value})=>value)) || 1);
  const format=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
  return <Panel props={props}>
    <Heading title={title} caption={caption} theme={theme}/>
    <div style={{display:'grid',gap:space.md}}>
      {items.map(({label,value,emphasis},index)=>{
        const at=.22+index*motion.duration.stagger;
        const grow=clock.progress(at,motion.duration.reveal);
        const ratio=value/maximum;
        return <div key={index} style={revealStyle(clock.progress(at,.34),10)}>
          <div style={{display:'flex',alignItems:'baseline',justifyContent:'space-between',gap:space.sm,marginBottom:space.xs}}>
            <span style={{fontSize:type.body,fontWeight:620}}>{label}</span>
            <span style={{...numerals,flexShrink:0,fontSize:type.body,color:emphasis?theme.accent:theme.text}}>
              {format.format(value)}{unit&&<small style={{marginLeft:space.xs,fontSize:type.micro,color:theme.muted}}>{unit}</small>}
            </span>
          </div>
          <div style={{height:17,position:'relative',borderRadius:4,background:theme.field,overflow:'hidden'}}>
            <div style={{height:'100%',width:(100*ratio*grow)+'%',background:emphasis?theme.accent:theme.muted,opacity:emphasis?1:.54,borderRadius:4}}/>
          </div>
        </div>;
      })}
    </div>
    <div style={{...numerals,display:'flex',justifyContent:'space-between',color:theme.muted,fontSize:type.micro,
      marginTop:space.sm,paddingTop:space.sm,borderTop:'1px solid '+theme.line}}>
      <span>0</span><span>{format.format(maximum)}{unit&&' '+unit}</span>
    </div>
  </Panel>;
}
export const barComparison=defineComponent(barComparisonSchema,BarView);
export const BarComparison=barComparison.Component;
