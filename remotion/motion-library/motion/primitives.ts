import {Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import type {CommonProps} from '../design/params';

export const motion = {
  reveal:Easing.bezier(.2,.7,.2,1),
  settling:Easing.bezier(.35,0,.2,1),
  duration:{entrance:.48, reveal:.68, stagger:.14, count:1.18},
  lift:18,
} as const;
export type Clock = ReturnType<typeof useMotion>;

export function useMotion({speed,staticLayout}:CommonProps) {
  const frame=useCurrentFrame();
  const {fps,durationInFrames}=useVideoConfig();
  const available=(durationInFrames-1)/fps;
  const elapsed=frame/fps*speed;
  const progress=(start=0,length:number=motion.duration.entrance,curve=motion.reveal)=>{
    if(staticLayout) return 1;
    // Preserve a final reading beat even in a short production segment.
    const end=available*speed*.88;
    const compression=Math.min(1,end/2.65);
    return interpolate(elapsed,[start*compression,(start+length)*compression],[0,1],
      {easing:curve,extrapolateLeft:'clamp',extrapolateRight:'clamp'});
  };
  return {progress};
}
export const revealStyle = (p:number, lift:number=motion.lift) => ({
  opacity:p, translate:'0 '+(1-p)*lift+'px',
});
