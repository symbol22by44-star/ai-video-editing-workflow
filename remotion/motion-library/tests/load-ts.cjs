const path=require('node:path');
const {createRequire}=require('node:module');
const {buildSync}=require('esbuild');
module.exports=function load(file){
  const source=buildSync({
    entryPoints:[file],bundle:true,write:false,platform:'node',target:'node20',
    format:'cjs',packages:'external',logLevel:'silent',
  }).outputFiles[0].text;
  const result={exports:{}};
  new Function('module','exports','require',source)(result,result.exports,createRequire(path.resolve(file)));
  return result.exports;
};
