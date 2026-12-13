import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {buildSync} from 'esbuild';
import {curve,curveNames,steadyNames,roles,forAction,track} from '../web/keyframes.js';
import {resolveTheme} from './resolver.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' != '+expected);
test('30 curves + linear, endpoints, symmetry and contact times',()=>{
  assert.equal(curveNames.length,31);
  for(const name of curveNames){
    const fn=curve(name);
    assert.deepEqual([-7,0,1,8].map(fn),[0,0,1,1]);
    assert.throws(()=>fn(NaN));
    for(let i=0;i<=400;i++){
      const t=i/400;
      assert.ok(Number.isFinite(fn(t)));
      if(name.startsWith('easeInOut'))near(fn(t)+fn(1-t),1);
      else if(name.startsWith('easeIn'))near(fn(t)+curve(name.replace('In','Out'))(1-t),1);
    }
  }
  for(const hit of [4/11,8/11,10/11])near(curve('easeOutBounce')(hit),1);
  near(curve('easeOutBounce')(6/11),.75);
  near(curve('easeInOutCubic')(.25),.0625);
  near(curve('easeOutSine')(.5),Math.SQRT1_2);
  assert.ok(curve('easeOutBack')(.6)>1);
  assert.ok(curve('easeOutElastic')(.15)>1.3);
  assert.throws(()=>curve('unknown'));
});
test('theme channels remain monotone and bounded, camera starts and stops gently',()=>{
  assert.equal(steadyNames.length,22);
  for(const name of steadyNames){
    const fn=curve(name);
    let last=0;
    for(let i=0;i<=1200;i++){
      const v=fn(i/1200);assert.ok(v>=last-1e-11 && v>=0 && v<=1);last=v;
    }
  }
  for(const [key,value] of Object.entries(roles)){
    near(forAction('directed',key)(.23),curve(value)(.23));
    const passthrough=x=>x;
    for(const old of ['smooth','editorial','snappy',undefined])assert.equal(forAction(old,key,passthrough),passthrough);
  }
  const camera=forAction('directed','camera');
  assert.ok(camera(.01)<.001 && 1-camera(.99)<.001);
  assert.throws(()=>forAction({mode:'directed',camera:'easeOutBack'},'camera'));
});
test('piecewise keyframes support random seeking, holds and explicit output limits',()=>{
  const keys=[{at:0,value:0,easing:'easeOutBack'},{at:10,value:1},{at:20,value:1,easing:'easeInQuad'},{at:30,value:0}];
  const fn=track(keys),alpha=track(keys,[0,1]);
  assert.ok(fn(6)>1);
  assert.deepEqual([31,20,25,0,10,15,6,-1,25].map(alpha),[0,1,.75,0,1,1,1,0,.75]);
  assert.throws(()=>track([keys[0],keys[0]]));
  assert.throws(()=>track(keys,[1,0]));
});
test('role overrides are validated without changing the default look or bypassing color locks',()=>{
  const make=easing=>resolveTheme({client:'banana',edits:{motion:{easing}}}).tokens;
  assert.equal(resolveTheme({client:'banana'}).tokens.motion.easing,'editorial');
  assert.deepEqual(make('directed').color,resolveTheme({client:'banana'}).tokens.color);
  const custom={mode:'directed',camera:'easeInOutQuad',data:'linear'};
  assert.deepEqual(make(custom).motion.easing,custom);
  assert.throws(()=>make({...custom,unknown:'linear'}));
  assert.throws(()=>make({...custom,data:'easeOutBounce'}));
  assert.throws(()=>resolveTheme({client:'banana',edits:{color:{accent:'#222222'}}}),/锁定/);
});

// Exercise real TSX, easing and interpolation. Only the frame, video context and media elements are simulated.
const require=createRequire(import.meta.url);
const React=require('react'), {renderToStaticMarkup}=require('react-dom/server');
const remotion=require('remotion');
const root=new URL('../02-experimental/',import.meta.url);
const assets=readdirSync(root,{recursive:true}).filter(item=>/metadata\.json$/.test(item))
 .map(item=>'../02-experimental/'+item.replaceAll('\\','/').slice(0,-'metadata.json'.length));
const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
test('all theme-enabled trial components compile and change movement, retaining the final hold',()=>{
  let count=0;
  for(const dir of assets){
    const meta=read(dir+'metadata.json');
    if(meta.themeContract!==1)continue;
    const props=read(dir+'default-props.json');
    const {outputFiles}=buildSync({stdin:{contents:
      "export {Component} from '"+dir+"Component.tsx'; export {ThemeStage} from './stage.tsx';",
      resolveDir:import.meta.dirname},platform:'node',jsx:'automatic',format:'cjs',
      external:['react','react/*','remotion'],bundle:true,write:false});
    const mod={exports:{}};
    let frame=0;
    const durationInFrames=Math.round(props.seconds*30);
    const context={...remotion,useCurrentFrame:()=>frame,useVideoConfig:()=>({width:1080,height:1920,fps:30,durationInFrames}),
      AbsoluteFill:'section',staticFile:key=>key,Img:'img',OffthreadVideo:'video',Freeze:({children})=>children};
    new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,id=>id==='remotion'?context:require(id));
    const {ThemeStage,Component}=mod.exports;
    const before=resolveTheme(meta.defaultContext??{});
    const after=resolveTheme({...meta.defaultContext,edits:{motion:{easing:'directed'}}});
    function draw(look){
      const node=meta.stageMode==='full-frame'?React.createElement(Component,{...props,look}):
        React.createElement(ThemeStage,{Asset:Component,content:props,tokens:look.tokens,logoData:null});
      const text=renderToStaticMarkup(node);
      assert.doesNotMatch(text,/NaN|Infinity/);
      // Legacy code divides (.68-EPSILON) by .68, producing 99.99999999999999% at rest.
      return text.replace(/-?\d+\.\d+(?:e-\d+)?/g,token=>String(+Number(token).toFixed(9)));
    }
    let changed=false;
    for(frame of [0,4,9,13,19,24,31,42,53]){
      const normal=draw(before),next=draw(after);
      if(normal!==next)changed=true;
      if(frame===0)assert.equal(normal,next,meta.id+' start frame');
    }
    assert.ok(changed,meta.id+' unchanged');
    frame=durationInFrames-1;
    assert.equal(draw(before),draw(after),meta.id+' end frame');
    count++;
  }
  assert.ok(count>=10);
});
