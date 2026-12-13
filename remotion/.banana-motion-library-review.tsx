import {AbsoluteFill, Composition, Sequence, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {registry, type MotionId} from './motion-library/registry';
import {themes} from './motion-library/design/themes';
import {type as typography} from './motion-library/design/tokens';
import {Component as EditingDemo} from './motion-assets/02-experimental/13-demonstration/MG-13-001/Component';
import {schema as demoSchema} from './motion-assets/02-experimental/13-demonstration/MG-13-001/schema';

const warm = '#F8F7F2';
const ink = '#242424';
const yellow = '#F5C842';
const pale = '#FFF0B8';

// These overrides apply to this review entry in its render process only.
Object.assign(themes.ivory, {surface: warm, field: pale, line: '#E7E5DD', text: ink,
  muted: '#54524B', accent: ink, accentInk: warm});
Object.assign(themes.editorial, {surface: ink, field: '#3D3B35', line: '#67645C', text: warm,
  muted: '#D3CFC3', accent: yellow, accentInk: ink});
Object.assign(typography, {family: '"Source Han Sans SC", "Microsoft YaHei", sans-serif'});

type Insert = {component_id: MotionId | 'EditingDemo'; id: string; frames: number;
  stage: 'overlay' | 'paper' | 'poster'; strap?: string; params: Record<string, unknown>};
type ReviewProps = {scenes: Insert[]};

function InsertView({scene}: {scene: Insert}) {
  const frame = useCurrentFrame();
  if (scene.component_id === 'EditingDemo') return <EditingDemo {...demoSchema.parse(scene.params)} />;
  const full = scene.stage !== 'overlay';
  const exit = full ? 1 : Math.min(1, (scene.frames - frame - 1) / 7);
  return <AbsoluteFill style={{opacity: exit, background: full ? scene.stage === 'poster' ? yellow : warm : undefined}}>
    {full && <div style={{position: 'absolute', left: 90, right: 90, top: 245, bottom: 566,
      borderTop: `3px solid ${ink}`, borderBottom: `2px solid ${ink}`}}>
      {scene.strap && <div style={{fontFamily: typography.family, color: ink, paddingTop: 19,
        fontSize: 27, fontWeight: 750, letterSpacing: 2}}>{scene.strap}</div>}
      {scene.stage === 'paper' && <div style={{position: 'absolute', left: 0, bottom: -2,
        width: 114, height: 10, background: yellow}} />}
    </div>}
    {registry[scene.component_id].render(scene.params)}
  </AbsoluteFill>;
}

function ReviewReel({scenes}: ReviewProps) {
  let start = 0;
  return <AbsoluteFill>
    <style>{`@font-face {font-family: 'Source Han Sans SC';
      src: url('${staticFile('banana/source-han-sans-cn.woff2')}') format('woff2'); font-weight: 250 900;}`}</style>
    {scenes.map((scene) => {
      const from = start;
      start += scene.frames;
      return <Sequence key={scene.id} from={from} durationInFrames={scene.frames} name={scene.id}>
        <InsertView scene={scene} />
      </Sequence>;
    })}
  </AbsoluteFill>;
}

registerRoot(() => <Composition<undefined, ReviewProps> id="BananaMotionReview" component={ReviewReel}
  fps={30} width={1080} height={1920} durationInFrames={2}
  defaultProps={{scenes: []}} calculateMetadata={({props}) => ({
    durationInFrames: Math.max(2, props.scenes.reduce((total, scene) => total + scene.frames, 0)),
  })} />);
