import { build } from 'esbuild';
import fs from 'node:fs/promises';
await fs.mkdir('build',{recursive:true});
await build({entryPoints:['src/main.mjs'],bundle:true,outfile:'build/renderer.js',format:'iife',platform:'browser',target:'chrome140',sourcemap:true,legalComments:'eof'});
await build({entryPoints:['src/pitch.worker.mjs'],bundle:true,outfile:'build/pitch-worker.js',format:'iife',platform:'browser',target:'chrome140'});
await build({entryPoints:['src/export-page.mjs'],bundle:true,outfile:'build/export-worker.js',format:'iife',platform:'browser',target:'chrome140'});
await build({entryPoints:['src/reverb.mjs'],bundle:true,outfile:'build/reverb-check-bundle.js',format:'esm',platform:'browser',target:'chrome140'});
await fs.writeFile('build/style.css',(await fs.readFile('src/style.css','utf8'))+'\n'+(await fs.readFile('src/theme.css','utf8')));
console.log('Built HARMONIA renderer.');
