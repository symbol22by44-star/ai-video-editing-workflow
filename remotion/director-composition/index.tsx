import React from 'react';
import {AbsoluteFill, Audio, Composition, Img, OffthreadVideo, Sequence, interpolate, registerRoot, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

type Layer = {id: string; source: string; start: number; end: number; inFrame: number; fadeIn: number; fadeOut: number; still: boolean};
type Caption = {id: string; start: number; end: number; text: string};
type Props = {width: number; height: number; fps: number; frames: number; picture?: string; voice?: string; music?: string; sfx?: string; ambience?: string;
  transitionSfx?: string; outroAudio?: string; overlays: Layer[]; captions: Caption[]};

const fill = {width: '100%', height: '100%', objectFit: 'cover'} as const;

function Visual({layer}: {layer: Layer}) {
  const index = useCurrentFrame();
  const len = layer.end - layer.start;
  const hold = layer.fadeIn ? interpolate(index, [0, layer.fadeIn], [0, 1], {extrapolateRight: 'clamp'}) : 1;
  const leave = layer.fadeOut ? interpolate(index, [len - layer.fadeOut - 1, len - 1], [1, 0], {extrapolateLeft: 'clamp'}) : 1;
  return <AbsoluteFill style={{opacity: Math.min(hold, leave)}}>
    {layer.still ? <Img src={staticFile(layer.source)} style={fill}/>
      : <OffthreadVideo src={staticFile(layer.source)} trimBefore={layer.inFrame} muted transparent={/\.(mov|webm)$/i.test(layer.source)} style={fill}/>}
  </AbsoluteFill>;
}

function Subtitle({text}: {text: string}) {
  const {width, height} = useVideoConfig();
  return <AbsoluteFill style={{alignItems: 'center', justifyContent: 'flex-end', paddingBottom: height * .065}}>
    <div style={{background: 'rgba(0,0,0,.6)', color: '#FFF', borderRadius: 4, fontWeight: 650, fontFamily: 'Microsoft YaHei, sans-serif',
      fontSize: width * .037, lineHeight: 1.24, whiteSpace: 'pre-line', textAlign: 'center', maxWidth: '88%', padding: '.12em .28em'}}>{text}</div>
  </AbsoluteFill>;
}

function DirectorMaster({picture, voice, music, sfx, ambience, transitionSfx, outroAudio, overlays, captions}: Props) {
  return <AbsoluteFill style={{background: '#131C2C'}}>
    {picture && <OffthreadVideo src={staticFile(picture)} muted style={fill}/>}
    {overlays.map((item) => <Sequence key={item.id} name={item.id} from={item.start} durationInFrames={item.end - item.start}>
      <Visual layer={item}/>
    </Sequence>)}
    {captions.map((item) => <Sequence key={item.id} name={`口播字幕 ${item.id}`} from={item.start} durationInFrames={item.end - item.start}>
      <Subtitle text={item.text}/>
    </Sequence>)}
    {voice && <Audio src={staticFile(voice)} />}
    {music && <Audio src={staticFile(music)} />}
    {sfx && <Audio src={staticFile(sfx)} />}
    {ambience && <Audio src={staticFile(ambience)} />}
    {transitionSfx && <Audio src={staticFile(transitionSfx)} />}
    {outroAudio && <Audio src={staticFile(outroAudio)} />}
  </AbsoluteFill>;
}

registerRoot(() => <Composition id="DirectorMaster" component={DirectorMaster} width={1080} height={1440} fps={30} durationInFrames={1800}
  defaultProps={{width: 1080, height: 1440, fps: 30, frames: 1800, overlays: [], captions: []} as Props}
  calculateMetadata={({props}) => ({width: props.width, height: props.height, fps: props.fps, durationInFrames: props.frames})}/>);
