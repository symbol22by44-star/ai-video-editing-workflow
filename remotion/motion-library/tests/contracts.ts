import assert from 'node:assert/strict';
import {motionIds,registry,reviewFor,resolveProduction,buildCatalog} from '../registry';
import {compileMotionPlan} from '../production';
import fixture from '../fixtures/production-plan.json';

assert.equal(motionIds.length,11);
assert.equal(registry.BarComparison.defaults.theme,'maige');
for(const id of motionIds){
  const entry=registry[id];
  assert.doesNotThrow(()=>entry.parse(entry.defaults));
  assert.doesNotThrow(()=>entry.parse({theme:'ivory',x:.56,y:.61,maxWidth:.76,scale:.84,alignment:'right',speed:1.6,anchor:'left'}));
  assert.throws(()=>entry.parse({x:1.2}));
  assert.throws(()=>entry.parse({unknown:true}));
  const review=reviewFor(id);
  if(review.status==='approved') assert.doesNotThrow(()=>resolveProduction(id,{}));
  else assert.throws(()=>resolveProduction(id,{}),/人工审核/);
}
assert.throws(()=>resolveProduction('__proto__',{}),/未知/);
const approve={status:'approved' as const,reviewer:'测试审核员',reviewedAt:'2026-11-30T00:00:00Z',revision:registry.BarComparison.revision,notes:'仅测试内存'};
assert.equal(reviewFor('BarComparison',{BarComparison:approve}).status,'approved');
assert.equal(reviewFor('BarComparison',{BarComparison:{...approve,revision:approve.revision-1}}).status,'pending');
assert.equal(reviewFor('BarComparison',{BarComparison:{...approve,status:'rejected'}}).status,'rejected');
assert.throws(()=>registry.BarComparison.parse({items:[{label:'A',value:12},{label:'B',value:8}],maxValue:9}));
assert.throws(()=>registry.BarComparison.parse({items:[{label:'A',value:-1},{label:'B',value:8}]}));
assert.doesNotThrow(()=>registry.BarComparison.parse({items:[{label:'A',value:0},{label:'B',value:0}]}));
assert.throws(()=>registry.ContrastPair.parse({first:{label:'A'}}));
assert.throws(()=>registry.KeywordFocus.parse({keyword:'x'.repeat(19)}));
assert.throws(()=>registry.ListReveal.parse({items:[{title:'A'}]}));
assert.throws(()=>registry.NumberCounter.parse({decimals:5}));
assert.throws(()=>registry.ProcessFlow.parse({steps:[]}));
assert.throws(()=>registry.Timeline.parse({events:[{date:'2026-03-01',title:'A'},{date:'2026-02-01',title:'B'}]}));
assert.throws(()=>registry.RelationshipDiagram.parse({edges:[{from:'unknown',to:'tenant'}]}));
assert.throws(()=>registry.MediaFrame.parse({kind:'video'}));
assert.throws(()=>registry.MediaFrame.parse({src:'../outside.mp4'}));
assert.throws(()=>registry.DocumentHighlight.parse({region:{x:.91,y:.91,width:.3,height:.1}}));
if(reviewFor('BarComparison').status!=='approved'){
  assert.throws(()=>compileMotionPlan(fixture.plan),/人工审核未通过/);
}else{
  assert.equal(compileMotionPlan(fixture.plan).clips[0].duration,120);
}
assert.throws(()=>compileMotionPlan({...fixture.plan,scenes:[{...fixture.plan.scenes[0],end_frame:99999}]}),/帧区间/);
assert.deepEqual(compileMotionPlan({...fixture.plan,scenes:[{...fixture.plan.scenes[0],decision:'SKIP'}]}).clips,[]);
assert.equal(buildCatalog().components.length,11);
assert.throws(()=>registry.GreeceMap.parse({markers:[{label:'越界',longitude:120,latitude:40}]}));
assert.equal(registry.GreeceMap.parse({showRelief:false,markers:[{label:'雅典',longitude:23.73,latitude:37.98}]}).markers[0].side,'right');
console.log('Motion Library contract checks passed.');
