import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {resolveTheme,saveProfile,themeCatalog,themeFolder} from './resolver.mjs';

test('style layers preserve unedited siblings and client locks across styles',()=>{
  const system=resolveTheme();
  const documentary=resolveTheme({client:'maige'});
  const minimal=resolveTheme({client:'maige',style:'minimal'});
  assert.equal(themeCatalog().styles.length>=6,true);
  assert.equal(documentary.tokens.color.text,system.tokens.color.text);
  assert.equal(documentary.tokens.color.accent,minimal.tokens.color.accent);
  assert.notEqual(documentary.tokens.color.background,minimal.tokens.color.background);
  const edited=resolveTheme({client:'maige',edits:{color:{surface:'#125029'}}});
  assert.equal(edited.tokens.color.surface,'#125029');
  assert.equal(edited.tokens.color.background,documentary.tokens.color.background);
  assert.throws(()=>resolveTheme({client:'maige',edits:{color:{accent:'#FFFFFF'}}}),/品牌锁定/);
});

test('project and temporary edits resolve in priority order; content overrides frame if allowed',()=>{
  const context={project:'quarterly-explainer',tone:'calm',edits:{motion:{speed:1.09},frame:{ratio:'3:4'}}};
  const look=resolveTheme(context,{ratio:'9:16'});
  assert.equal(look.client,'maige');
  assert.equal(look.style,'finance');
  assert.equal(look.tokens.motion.speed,1.09);
  assert.equal(look.tokens.motion.hold,3.1);
  assert.equal(look.tokens.mood.tone,'calm');
  assert.equal(look.tokens.frame.ratio,'9:16');
  assert.throws(()=>resolveTheme({client:'lab-demo',project:context.project}),/另一个客户/);
  assert.throws(()=>resolveTheme({edits:{motion:{speed:0}}}),/0.65/);
  assert.throws(()=>resolveTheme({edits:{motion:{track:'wrong'}}}),/track/);
});

test('saved style, client and project reload; incompatible edits leave saved project intact',()=>{
  const temp=fs.realpathSync(os.tmpdir());
  const root=fs.mkdtempSync(path.join(temp,'motion-config-'));
  try{
    fs.copyFileSync(path.join(themeFolder,'system.json'),path.join(root,'system.json'));
    for(const kind of ['styles','clients','projects'])fs.mkdirSync(path.join(root,kind));
    saveProfile('styles',{id:'custom',name:'自定义',tokens:{color:{surface:'#AA5533'}}},root);
    const client={id:'test',name:'测试品牌',style:'custom',locks:['frame.ratio','brand.mark'],projectPaths:['color','frame'],
      tokens:{frame:{ratio:'3:4'},brand:{mark:'示例'}}};
    saveProfile('clients',client,root);
    const project={id:'one',name:'测试项目',client:'test',tokens:{color:{line:'#007788'}}};
    saveProfile('projects',project,root);
    assert.deepEqual(themeCatalog(root).projects,[project]);
    const look=resolveTheme({project:'one'},{root});
    assert.equal(look.tokens.color.surface,'#AA5533');
    assert.equal(look.tokens.color.line,'#007788');
    assert.throws(()=>resolveTheme({project:'one'},{root,ratio:'16:9'}),/frame.ratio/);
    assert.throws(()=>saveProfile('projects',{...project,tokens:{motion:{speed:1.3}}},root),/未开放/);
    assert.throws(()=>saveProfile('clients',{...client,projectPaths:[]},root),/已保存项目/);
    assert.throws(()=>saveProfile('clients',{...client,locks:['color.accent']},root),/明确的品牌值/);
    assert.deepEqual(themeCatalog(root).projects,[project]);
  }finally{
    const resolved=fs.realpathSync(root);
    if(path.dirname(resolved)===temp&&path.basename(resolved).startsWith('motion-config-'))fs.rmSync(resolved,{recursive:true});
  }
});
