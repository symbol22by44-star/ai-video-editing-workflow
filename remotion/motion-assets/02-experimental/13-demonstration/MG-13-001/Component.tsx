import {AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Props} from './schema';
import {forAction} from '../../../web/keyframes.js';
import type {Mode,Role} from '../../../web/keyframes.js';

const defaultColors = {background: '#F8F7F2', accent: '#F5C842', text: '#242424', line: '#E7E5DD'};
const clips = [
  {label: '主句', x: 0, width: 186, phase: .3},
  {label: '重复表达', x: 194, width: 151, phase: 1.2},
  {label: '保留气口', x: 353, width: 116, phase: 2.8},
  {label: '下一句', x: 477, width: 205, phase: 2.1},
];

type Look = {tokens: {color: typeof defaultColors;motion?:{easing?:Mode}}};

export function Component({title, look}: Props & {look?: Look}) {
  const {background: warm, accent: yellow, text: ink, line: light} = look?.tokens.color ?? defaultColors;
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const at = (start: number, end: number, role:Role='travel') => interpolate(frame / fps, [start, end], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: forAction(look?.tokens.motion?.easing,role,Easing.bezier(.22, .8, .3, 1)),
  });
  const scan = at(.03, 1.09,'connect');
  const select = at(.98, 1.22,'focus');
  const lift = at(1.59, 1.93,'exit');
  const close = at(1.94, 2.44);
  const settled = frame > fps * 2.2;
  const playhead = 102 + 162 * scan + (settled ? 362 * at(2.32, 3.46,'connect') : 0);
  const status = settled ? '音画同步，字幕重新对齐' : select > .2 ? '按字幕定位重复段' : '先读取字幕和原声';

  return <AbsoluteFill style={{background: warm, color: ink, fontFamily: '"Source Han Sans SC", sans-serif'}}>
    <style>{`@font-face {font-family: 'Source Han Sans SC';
      src: url('${staticFile('banana/source-han-sans-cn.woff2')}') format('woff2'); font-weight: 250 900;}`}</style>
    <div style={{position: 'absolute', left: 90, right: 90, top: 256, borderTop: `3px solid ${ink}`, paddingTop: 28}}>
      <div style={{fontWeight: 750, fontSize: 29, letterSpacing: 3}}>AI 粗剪 · 流程演示</div>
      <div style={{fontWeight: 870, fontSize: 106, lineHeight: 1.12, letterSpacing: -5, marginTop: 30,
        whiteSpace: 'pre-line'}}>{title}</div>
    </div>
    <div style={{position: 'absolute', left: 90, right: 90, top: 690, height: 526, boxSizing: 'border-box',
      background: ink, color: warm, padding: '34px 30px'}}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 21, borderBottom: '1px solid #6B6964'}}>
        <div style={{fontSize: 30, fontWeight: 720}}>{status}</div>
        <div style={{width: 16, height: 16, borderRadius: '50%', background: yellow}} />
      </div>
      <div style={{position: 'absolute', top: 127, left: 128, width: 684, height: 235,
        backgroundImage: 'repeating-linear-gradient(90deg, #43423F 0 1px, transparent 1px 56px)'}}>
        {(['口播', '字幕'] as const).map((track, row) => <div key={track} style={{position: 'absolute', inset: 0, top: row * 125}}>
          <div style={{position: 'absolute', left: -91, top: 12, fontSize: 24}}>{track}</div>
          {clips.map((clip, index) => {
            const duplicate = index === 1;
            const gap = index === 2;
            return <div key={clip.label} style={{position: 'absolute', left: clip.x - (index > 1 ? 159 * close : 0),
              width: clip.width, height: row ? 78 : 98, opacity: duplicate ? 1 - lift : 1,
              transform: `translateY(${duplicate ? -22 * lift : 0}px)`, boxSizing: 'border-box', overflow: 'hidden',
              background: duplicate && select > .15 ? yellow : gap ? '#363531' : row ? light : '#5B5950',
              color: duplicate && select > .15 || row && !gap ? ink : warm, border: gap ? '1px dashed #8D8A81' : 'none',
              display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 660}}>
              {row || gap ? clip.label : <div style={{display: 'flex', alignItems: 'center', gap: 4}}>
                {Array.from({length: Math.floor(clip.width / 8) - 2}, (_, j) => <i key={j} style={{width: 4,
                  height: 9 + 43 * Math.abs(Math.sin(j * .72 + clip.phase) * Math.cos(j * .37)),
                  background: duplicate && select > .15 ? ink : yellow, opacity: .92}} />)}
              </div>}
            </div>;
          })}
        </div>)}
        <div style={{position: 'absolute', top: -13, bottom: -12, left: playhead, width: 4, background: yellow}} />
      </div>
      <div style={{position: 'absolute', left: 32, right: 32, bottom: 32, borderTop: '1px solid #6B6964',
        paddingTop: 18, color: yellow, fontSize: 31, fontWeight: 700, opacity: at(2.4, 2.73,'opacity')}}>保留自然气口</div>
    </div>
  </AbsoluteFill>;
}
