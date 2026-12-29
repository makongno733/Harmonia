import { build } from 'esbuild';
import fs from 'node:fs/promises';
import { demoSong } from '../src/demo-song.mjs';
import { demoSongCn } from '../src/demo-song-cn.mjs';

await fs.mkdir('build/demos',{recursive:true});
// 按需懒加载示例工程 JSON：把 1.6 MB 示例曲移出 renderer.js 首屏主包
await fs.writeFile('build/demos/alice-maestra.json', JSON.stringify(demoSong()));
await fs.writeFile('build/demos/qiandeng-cn.json', JSON.stringify(demoSongCn()));

await build({entryPoints:['src/main.mjs'],bundle:true,outfile:'build/renderer.js',format:'iife',platform:'browser',target:'chrome140',sourcemap:true,legalComments:'eof'});
await build({entryPoints:['src/pitch.worker.mjs'],bundle:true,outfile:'build/pitch-worker.js',format:'iife',platform:'browser',target:'chrome140'});
await build({entryPoints:['src/export-page.mjs'],bundle:true,outfile:'build/export-worker.js',format:'iife',platform:'browser',target:'chrome140'});
await build({entryPoints:['src/reverb.mjs'],bundle:true,outfile:'build/reverb-check-bundle.js',format:'esm',platform:'browser',target:'chrome140'});
await build({entryPoints:['electron/mcp-bundle-entry.mjs'],bundle:true,outfile:'build/harmonia-mcp-server.cjs',format:'cjs',platform:'node',target:'node20',banner:{js:'#!/usr/bin/env node'}});
await fs.writeFile('build/style.css',(await fs.readFile('src/style.css','utf8'))+'\n'+(await fs.readFile('src/theme.css','utf8')));
console.log('Built HARMONIA renderer.');
