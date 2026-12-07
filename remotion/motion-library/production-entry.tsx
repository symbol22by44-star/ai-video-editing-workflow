import React from 'react';
import {Composition,registerRoot} from 'remotion';
import {compileMotionPlan, MotionTrack, type MotionPlan} from './production';

const defaultPlan:MotionPlan={timeline:{width:1080,height:1440,fps:30,durationInFrames:120},scenes:[]};
registerRoot(()=> <Composition id="MotionLibraryProduction" component={MotionTrack}
  width={1080} height={1440} fps={30} durationInFrames={120}
  defaultProps={{plan:defaultPlan}}
  calculateMetadata={({props})=>{
    const {timeline,clips}=compileMotionPlan(props.plan);
    if(clips.length===0) throw new Error('生产计划至少需要一个 USE_MOTION 镜头');
    return {...timeline,defaultCodec:'prores',defaultProResProfile:'4444',defaultVideoImageFormat:'png',defaultPixelFormat:'yuva444p10le'};
  }}/>);
