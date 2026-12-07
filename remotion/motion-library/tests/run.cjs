const path=require('node:path');
const load=require('./load-ts.cjs');
load(path.join(__dirname,'contracts.ts'));
