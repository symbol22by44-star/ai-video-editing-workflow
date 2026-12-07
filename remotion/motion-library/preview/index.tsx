import React from 'react';
import {Composition,Folder,registerRoot} from 'remotion';
import {registry} from '../registry';
import {ShotpackCameraPreviews} from '../references/shotpack-camera/preview';

registerRoot(()=> <><Folder name="Motion-Library-V01">
  <Composition id="ML-KeywordFocus" component={registry.KeywordFocus.Component} schema={registry.KeywordFocus.schema}
    defaultProps={registry.KeywordFocus.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-ContrastPair" component={registry.ContrastPair.Component} schema={registry.ContrastPair.schema}
    defaultProps={registry.ContrastPair.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-ListReveal" component={registry.ListReveal.Component} schema={registry.ListReveal.schema}
    defaultProps={registry.ListReveal.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-NumberCounter" component={registry.NumberCounter.Component} schema={registry.NumberCounter.schema}
    defaultProps={registry.NumberCounter.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-BarComparison" component={registry.BarComparison.Component} schema={registry.BarComparison.schema}
    defaultProps={registry.BarComparison.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-ProcessFlow" component={registry.ProcessFlow.Component} schema={registry.ProcessFlow.schema}
    defaultProps={registry.ProcessFlow.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-Timeline" component={registry.Timeline.Component} schema={registry.Timeline.schema}
    defaultProps={registry.Timeline.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-RelationshipDiagram" component={registry.RelationshipDiagram.Component} schema={registry.RelationshipDiagram.schema}
    defaultProps={registry.RelationshipDiagram.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-MediaFrame" component={registry.MediaFrame.Component} schema={registry.MediaFrame.schema}
    defaultProps={registry.MediaFrame.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-DocumentHighlight" component={registry.DocumentHighlight.Component} schema={registry.DocumentHighlight.schema}
    defaultProps={registry.DocumentHighlight.defaults} width={1080} height={1440} fps={30} durationInFrames={120}/>
  <Composition id="ML-GreeceMap" component={registry.GreeceMap.Component} schema={registry.GreeceMap.schema}
    defaultProps={registry.GreeceMap.defaults} width={1080} height={1440} fps={30} durationInFrames={180}/>
</Folder><ShotpackCameraPreviews/></>);
