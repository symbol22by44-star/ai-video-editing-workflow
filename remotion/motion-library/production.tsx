import React from 'react';
import {AbsoluteFill,Sequence,useCurrentFrame} from 'remotion';
import {z} from 'zod';
import {commonSchema} from './design/params';
import {resolveProduction} from './registry';

const frame=z.number().int().min(0);
const sceneSchema=z.object({
  id:z.string().trim().min(1).max(128),
  decision:z.string().trim().min(1),
  start_frame:frame.nullable().optional(),
  end_frame:frame.nullable().optional(),
  component_id:z.string().nullable().optional(),
  params:z.record(z.string(),z.unknown()).default({}),
  layout:z.object({
    x_norm:commonSchema.shape.x.optional(),y_norm:commonSchema.shape.y.optional(),
    max_width_norm:commonSchema.shape.maxWidth.optional(),scale:commonSchema.shape.scale.optional(),
    anchor:commonSchema.shape.anchor.optional(),alignment:commonSchema.shape.alignment.optional(),
  }).optional(),
  motion:z.object({
    speed:commonSchema.shape.speed.optional(),
    exit:z.object({
      type:z.literal('FADE_OUT'),start_frame_local:frame,duration_frames:frame.min(1),
    }).optional(),
  }).optional(),
});
export const planSchema=z.object({
  timeline:z.object({
    fps:z.number().int().min(12).max(120),width:frame.min(240).max(7680),height:frame.min(240).max(7680),
    durationInFrames:frame.min(2).max(864000),
  }),
  scenes:z.array(sceneSchema).max(500),
});
export type MotionPlan=z.input<typeof planSchema>;

export function compileMotionPlan(input:unknown){
  const {timeline,scenes}=planSchema.parse(input);
  const active=scenes.filter(({decision})=>decision==='USE_MOTION');
  const ids=new Set<string>();
  const clips=active.map((scene)=>{
    const {id,component_id,start_frame,end_frame,layout,motion,params}=scene;
    if(ids.has(id)) throw new Error('重复动效场景 '+id);
    ids.add(id);
    if(start_frame==null||end_frame==null||end_frame-start_frame<2||end_frame>timeline.durationInFrames){
      throw new Error(id+' 的帧区间无效。至少两帧，右端点为开区间。');
    }
    if(!component_id) throw new Error(id+' 缺少正式组件 ID');
    const exit=motion?.exit;
    const duration=end_frame-start_frame;
    if(exit&&exit.start_frame_local+exit.duration_frames>duration){
      throw new Error(id+' 的退出段超出该镜头');
    }
    const candidate={
      x:layout?.x_norm,y:layout?.y_norm,maxWidth:layout?.max_width_norm,
      scale:layout?.scale,anchor:layout?.anchor,alignment:layout?.alignment,speed:motion?.speed,
    };
    const placement=Object.fromEntries(Object.entries(candidate).filter(([,value])=>value!==undefined));
    const content=resolveProduction(component_id,{...placement,...params});
    return {id,from:start_frame,duration,exit,content};
  });
  return {timeline,clips};
}
type Clip=ReturnType<typeof compileMotionPlan>['clips'][number];
function MotionClip({exit,content}:Clip){
  const index=useCurrentFrame();
  const opacity=exit?1-Math.max(0,Math.min(1,(index-exit.start_frame_local+1)/exit.duration_frames)):1;
  return <AbsoluteFill style={{opacity,pointerEvents:'none'}}>{content}</AbsoluteFill>;
}

export function MotionTrack({plan}:{plan:MotionPlan}){
  const {clips}=compileMotionPlan(plan);
  return <>{clips.map((clip)=>
    <Sequence key={clip.id} name={clip.id} from={clip.from} durationInFrames={clip.duration}>
      <MotionClip {...clip}/>
    </Sequence>
  )}</>;
}
