const fs=require('node:fs');
const path=require('node:path');
const load=require('./tests/load-ts.cjs');
const {buildCatalog}=load(path.join(__dirname,'registry.ts'));
const catalog=JSON.stringify(buildCatalog(),null,2)+String.fromCharCode(10);
const output=path.join(__dirname,'catalog.json');
if(process.argv.includes('--check')){
  if(fs.readFileSync(output,'utf8')!==catalog) throw new Error('catalog.json is out of date');
}else{
  fs.writeFileSync(output,catalog,'utf8');
}
