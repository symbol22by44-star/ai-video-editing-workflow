import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {FeeConditions, PromotionPath, type SceneProps} from './scenes';

type Props = SceneProps & {frames: number; fps: number; width: number; height: number};
const metadata = ({props}: {props: Props}) => ({durationInFrames: props.frames, fps: props.fps, width: props.width, height: props.height});
const defaults: Props = {width: 1080, height: 1440, fps: 30, frames: 240, startFrame: 0,
  phaseOne: 66, phaseTwo: 131, phaseThree: 207, label: '口播示例', title: '什么时候收成功费？'};

registerRoot(() => <>
  <Composition id="DirectorFeeConditions" component={FeeConditions} fps={30} width={1080} height={1440}
    durationInFrames={240} defaultProps={defaults} calculateMetadata={metadata}/>
  <Composition id="DirectorPromotionPath" component={PromotionPath} fps={30} width={1080} height={1440}
    durationInFrames={120} defaultProps={{...defaults, frames: 120, phaseOne: 0, phaseTwo: 50, phaseThree: 75,
      title: '推广回报为什么会错位？'}} calculateMetadata={metadata}/>
</>);
