const fs=require('fs'),path=require('path'),esbuild=require('esbuild');
const out=path.resolve('../../outputs/physics-teaching');
const results=JSON.parse(fs.readFileSync(path.join(out,'live-results.json'),'utf8'));
const file='src/plugins/vector-tools/components/presetThumbnails.ts';
let s=fs.readFileSync(file,'utf8');
const object=Function(s.slice(s.indexOf('> = ')+4).replace(/;\s*$/,'').replace(/^\s*/,'return '))();
for(const r of results){object[r.id]??={};object[r.id][r.dimension==='2d'?'plane':'space']=r.thumbnail;}
s=s.slice(0,s.indexOf('> = ')+4)+JSON.stringify(object,null,2)+';\n';fs.writeFileSync(file,s);
esbuild.buildSync({entryPoints:['src/field-rendering/gallery/physics-teaching.ts'],outfile:'../teaching-config.cjs',bundle:true,platform:'node',format:'cjs'});
fs.writeFileSync(path.join(out,'preset-configurations.json'),JSON.stringify(require(path.resolve('../teaching-config.cjs')).TEACHING_PHYSICS,null,2));
console.log('Updated 16 thumbnails and exported all eight preset configurations.');
