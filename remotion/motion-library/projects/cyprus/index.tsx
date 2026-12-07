import React, {type ReactNode} from 'react';
import {AbsoluteFill, Composition, Img, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {ContrastPair, ListReveal} from '../../components/Editorial';
import {GreeceMap} from '../../components/GreeceMap';
import {type} from '../../design/tokens';

const blue='#77ADFF';
const ink='#F3F7FF';
const subtle='#B9CADF';
const layout={width:1080,height:1440,fps:25};
const gradient='radial-gradient(ellipse at 18% 20%,#254C75 0%,#142D48 39%,#081425 89%)';
const panel={background:'#101F33',border:'1px solid #426184',borderRadius:28};
const tone={theme:'editorial' as const,accent:blue,x:.5,maxWidth:.87,alignment:'left' as const};

function Stage({children}:{children:ReactNode}){
  return <AbsoluteFill style={{background:gradient,color:ink,fontFamily:type.family}}>
    {children}
  </AbsoluteFill>;
}

function MapView(){
  return <Stage>
    <GreeceMap {...tone} accent="#153BDE" y={.538} title="希腊" subtitle="申根区成员"
      cameraPush={.057} showNeighbors={false}
      markers={[{label:'雅典',longitude:23.7275,latitude:37.9838,primary:true,side:'right'}]}/>
    <div style={{position:'absolute',top:1225,left:85,fontSize:33,color:subtle,fontWeight:600}}>
      按规则短期通行申根区
    </div>
  </Stage>;
}

function Prices(){
  return <Stage>
    <ContrastPair {...tone} y={.50} title="希腊常规房产门槛" labelSize={67}
      first={{label:'40 万欧',statement:'其他地区'}}
      second={{label:'80 万欧',statement:'指定高门槛地区'}}/>
  </Stage>;
}

function Conditions(){
  const frame=useCurrentFrame();
  const final=frame>=233;
  return <Stage>
    <ListReveal {...tone} y={.51} title="两个项目的三个前提" dimPrevious items={[
      {title:'居留与入籍',detail:'居留许可与入籍分别办理',revealAt:0},
      {title:'工作权与例外',detail:'工作权受限，特定董事有例外',revealAt:5},
      {title:'合规持有',detail:'出售或违规使用可能影响身份',revealAt:9.32},
    ]}/>
    {final&&<div style={{position:'absolute',left:84,top:1102,color:subtle,fontSize:30}}>
      具体要求按适用政策核对
    </div>}
  </Stage>;
}

function Paper({title,value,scope,meta,children}:{title:string;value:string;scope:string;meta:string;children:ReactNode}){
  return <Stage>
    <section style={{...panel,position:'absolute',left:76,right:76,top:414,padding:'46px 48px 42px'}}>
      <div style={{fontSize:42,fontWeight:720,marginBottom:20}}>{title}</div>
      <div style={{borderLeft:`6px solid ${blue}`,paddingLeft:24}}>
        <div style={{fontSize:73,fontWeight:800,lineHeight:1.15,letterSpacing:-2}}>{value}</div>
        <div style={{fontSize:31,color:subtle,marginTop:16,lineHeight:1.42}}>{scope}</div>
      </div>
      <div style={{marginTop:37,padding:'24px 26px 23px',background:'#F4F7FD',color:'#182C48',borderRadius:16}}>
        <div style={{fontSize:24,letterSpacing:.6,fontWeight:750,marginBottom:16}}>{meta}</div>
        {children}
      </div>
    </section>
  </Stage>;
}

function TaxNotice(){
  return <Paper title="希腊住宅转让税" value="2027 年 7 月 1 日起"
    scope="适用欧盟及欧洲经济区以外的税务居民个人购住宅，按最终合同签订日计算"
    meta="希腊政府公报 · 5355/2026 · 第 53 条第 8 款节选">
    <Img src={staticFile('greece-tax-excerpt.png')} style={{width:'100%',display:'block'}}/>
  </Paper>;
}

function Income(){
  return <Paper title="塞浦路斯住宅投资居留" value="每年至少 5 万欧"
    scope="主申请人的个人稳定收入，住宅投资路径要求来自境外"
    meta="塞浦路斯移民局 · 投资者居留许可 §2.2 节选">
    <div style={{fontSize:31,lineHeight:1.42}}>
      personal secure annual income of at least €50,000
    </div>
    <div style={{marginTop:12,fontSize:27,lineHeight:1.35,color:'#35577D'}}>This income should derive from abroad</div>
  </Paper>;
}

function Root(){
  return <>
    <Composition id="B01-ReliefMap" component={MapView} {...layout} durationInFrames={81}/>
    <Composition id="M01-PriceBands" component={Prices} {...layout} durationInFrames={66}/>
    <Composition id="B02-TaxNotice" component={TaxNotice} {...layout} durationInFrames={95}/>
    <Composition id="B04-Income" component={Income} {...layout} durationInFrames={94}/>
    <Composition id="M02-CommonConditions" component={Conditions} {...layout} durationInFrames={359}/>
  </>;
}

registerRoot(Root);
