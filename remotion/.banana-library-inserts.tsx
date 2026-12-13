import {Composition, Sequence, registerRoot} from 'remotion';
import {Logic, TypePoster} from './motion-assets/theme/brands/banana/remotion/scenes';
import type {Look} from './motion-assets/theme/brands/banana/remotion/frame';

type LibraryProps = {
  look: Look;
  poster: {title: string; subtitle: string; frames: number};
  diagram: {title: string; subtitle: string; inputs: string[]; result: string; frames: number};
};

function LibraryInserts({look, poster, diagram}: LibraryProps) {
  const preview = {...look, tokens: {...look.tokens, brand: {...look.tokens.brand, mark: ''}}};
  return <>
    <Sequence from={0} durationInFrames={poster.frames}>
      <TypePoster look={preview} title={poster.title} subtitle={poster.subtitle} />
    </Sequence>
    <Sequence from={poster.frames} durationInFrames={diagram.frames}>
      <Logic look={preview} title={diagram.title} subtitle={diagram.subtitle}
        inputs={diagram.inputs} result={diagram.result} />
    </Sequence>
  </>;
}

function Root() {
  return <Composition<undefined, LibraryProps> id="LibraryInserts" component={LibraryInserts}
    fps={30} width={1080} height={1920} durationInFrames={416}
    calculateMetadata={({props}) => ({durationInFrames: props.poster.frames + props.diagram.frames})} />;
}

registerRoot(Root);
