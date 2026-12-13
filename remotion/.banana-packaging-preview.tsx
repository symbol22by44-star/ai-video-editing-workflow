import {AbsoluteFill, Composition, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {progress} from './motion/MotionPrimitives';

const warmWhite = '#F8F7F2';
const graphite = '#242424';
const yellow = '#F5C842';
const edge = '#E7E5DD';
const frames = 187;

function PurchaseCriteria() {
  const frame = useCurrentFrame();
  const card = progress(frame, 0, 12);
  const first = progress(frame, 29, 45);
  const second = progress(frame, 90, 106);
  const fade = progress(frame, frames - 11, frames - 1);

  return <AbsoluteFill>
    <style>{`@font-face {font-family: 'Purchase Preview'; src: url('${staticFile('banana/source-han-sans-cn.woff2')}') format('woff2'); font-weight: 300 900;}`}</style>
    <div style={{position: 'absolute', left: 102, top: 166, width: 876, height: 252,
      boxSizing: 'border-box', background: warmWhite, color: graphite, padding: '30px 35px',
      fontFamily: 'Purchase Preview, sans-serif', opacity: 1 - fade,
      clipPath: `inset(0 ${(1 - card) * 100}% 0 0)`}}>
      <div style={{fontSize: 38, fontWeight: 760, lineHeight: 1.2}}>用户为什么会下单？</div>
      <div style={{position: 'relative', margin: '24px 0 14px', height: 3, background: edge}}>
        <div style={{height: '100%', width: 402 * (first + second), background: graphite}} />
      </div>
      <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14}}>
        {[{title: '切中痛点', reveal: first, focus: 1 - second},
          {title: '建立信任', reveal: second, focus: second}].map(({title, reveal, focus}) => (
          <div key={title} style={{position: 'relative', overflow: 'hidden', height: 83,
            clipPath: `inset(0 ${(1 - reveal) * 100}% 0 0)`, background: edge}}>
            <div style={{position: 'absolute', inset: 0, background: yellow, opacity: focus}} />
            <div style={{position: 'relative', padding: '8px 17px', fontSize: 44, fontWeight: 830}}>{title}</div>
          </div>
        ))}
      </div>
    </div>
  </AbsoluteFill>;
}

function PackagingPreview() {
  return <Composition id="PurchaseCriteria" component={PurchaseCriteria} width={1080} height={1920}
    durationInFrames={frames} fps={30} />;
}

registerRoot(PackagingPreview);
