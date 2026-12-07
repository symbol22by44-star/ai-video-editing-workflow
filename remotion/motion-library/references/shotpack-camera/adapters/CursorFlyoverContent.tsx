import React, {type ReactNode} from 'react';
import {useCurrentFrame} from 'remotion';
import {E, seg} from '../_fixtures/Motion';

// Adapted from upstream/cursor-flyover/CursorFlyover.tsx in the local Shotpack archive.
// Focus and pointer share the original camera interpolation. The host supplies its own content.
type Pose = {tx: number; ty: number; s: number; cx: number; cy: number};
type Move = {start: number; land: number; to: Pose};
const channels: (keyof Pose)[] = ['tx', 'ty', 's', 'cx', 'cy'];

function cameraAt(frame: number, base: Pose, moves: Move[]) {
  const out = {...base};
  let prev = base;
  for (const move of moves) {
    const u = seg(frame, move.start, move.land, E.inOutCubic);
    for (const key of channels) out[key] += u * (move.to[key] - prev[key]);
    prev = move.to;
  }
  return out;
}

export function CursorFlyoverContent({initialPose, moves, children}: {
  initialPose: Pose;
  moves: Move[];
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  const v = cameraAt(frame, initialPose, moves);
  const active = moves.find(({land}) => frame >= land && frame < land + 8);
  const click = active ? seg(frame, active.land, active.land + 8, E.outCubic) : 1;
  const first = moves[0];
  const showPointer = first ? seg(frame, first.start, first.start + 7, E.outCubic) : 0;

  return <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>
    <div style={{
      position: 'absolute', inset: 0, transformOrigin: '0 0',
      transform: `translate(${50 - v.tx * v.s}%, ${50 - v.ty * v.s}%) scale(${v.s})`,
    }}>
      {children}
      <div style={{
        position: 'absolute', left: `${v.cx}%`, top: `${v.cy}%`,
        width: 34, height: 34, boxSizing: 'content-box', borderRadius: '50%',
        border: '2px solid #2c83ff', opacity: (1 - click) * .8, zIndex: 39,
        transform: `translate(-50%, -50%) scale(${(.4 + 1.35 * click) / v.s})`,
      }}/>
      <svg viewBox="0 0 24 24" style={{
        position: 'absolute', left: `${v.cx}%`, top: `${v.cy}%`, width: 37, height: 37,
        transformOrigin: '0 0', transform: `scale(${1 / v.s})`, opacity: showPointer,
        filter: 'drop-shadow(0 3px 5px #061629bb)', pointerEvents: 'none', zIndex: 40,
      }}>
        <path d="M4 2 L4 19 L9 14.4 L12.2 21.5 L15.4 20 L12.2 13 L19 12.6 Z"
          fill="#fff" stroke="#14233b" strokeWidth={1.1}/>
      </svg>
    </div>
  </div>;
}
