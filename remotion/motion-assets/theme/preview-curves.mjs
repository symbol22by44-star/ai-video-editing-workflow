// Build a portable preview that uses the same easing math as Remotion and the archive.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname} from 'node:path';
import {buildSync} from 'esbuild';
const here=path=>fileURLToPath(new URL(path,import.meta.url));
const html=readFileSync(here('../web/curves.html'),'utf8');
const pattern=/<script type="module">([\s\S]*?)<\/script>/;
const source=html.match(pattern)[1];
const {outputFiles}=buildSync({stdin:{contents:source,resolveDir:here('../web')},bundle:true,format:'iife',write:false});
const file=here('../../../output/动效测试/关键帧曲线对照.html');
mkdirSync(dirname(file),{recursive:true});
writeFileSync(file,html.replace(pattern,()=>'<script>'+outputFiles[0].text+'</script>'));
console.log(file);
