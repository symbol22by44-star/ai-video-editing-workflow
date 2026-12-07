const path = require('node:path');
const fs = require('node:fs');
const {createRequire} = require('node:module');
const cliRequire = createRequire(require.resolve('@remotion/cli'));
const {bundle} = cliRequire('@remotion/bundler');
const {selectComposition,renderMedia,renderStill,openBrowser} = cliRequire('@remotion/renderer');

async function main(){
  const pilot=process.argv.includes('--pilot');
  const args=process.argv.slice(2).filter(arg=>arg!=='--pilot');
  const candidates=pilot
    ? ['BarComparison','BarComparisonVariant']
    : JSON.parse(fs.readFileSync(path.join(__dirname,'catalog.json'),'utf8')).components.map(({id})=>id);
  const ids=args.length===0?candidates:args;
  if(ids.some(id=>!candidates.includes(id))) throw new Error('Unknown preview component');
  const serveUrl=await bundle({
    entryPoint:path.join(__dirname,'preview',pilot?'Pilot.tsx':'index.tsx'),
    publicDir:path.resolve(__dirname,'..','public'),
  });
  const folder=path.join(__dirname,'preview','renders');
  fs.mkdirSync(folder,{recursive:true});
  const browser=await openBrowser('chrome');
  try {
    for(const id of ids){
      const variant=id==='BarComparisonVariant';
      const inputProps=variant?JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','bar-variant.json'),'utf8')):{};
      const composition=await selectComposition({serveUrl,id:variant?'ML-BarComparison':'ML-'+id,inputProps,puppeteerInstance:browser});
      await renderMedia({serveUrl,composition,inputProps,puppeteerInstance:browser,
        codec:'h264',imageFormat:'jpeg',jpegQuality:88,concurrency:4,muted:true,crf:20,
        scale:.5,isProduction:false,outputLocation:path.join(folder,id+'.mp4')});
      await renderStill({serveUrl,composition,inputProps,puppeteerInstance:browser,
        frame:Math.floor(composition.durationInFrames*.78),imageFormat:'png',scale:.5,
        isProduction:false,output:path.join(folder,id+'.png')});
      console.log('Rendered',id);
    }
  } finally {
    await browser.close({silent:true});
  }
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
