import {build} from 'esbuild';
await build({entryPoints:['portal/guard.mjs'],bundle:true,format:'esm',target:'es2022',minify:true,
  outfile:'portal/dist/guard.js',legalComments:'inline'});
