import * as esbuild from 'esbuild';
const watch = process.argv.includes('--watch');
const builds = [
  { entryPoints: ['src/extension.ts'], bundle: true, platform: 'node', format: 'cjs', target: 'node20', outfile: 'dist/extension.js', external: ['vscode'], sourcemap: true },
  { entryPoints: ['src/webview/main.ts'], bundle: true, platform: 'browser', format: 'iife', target: 'chrome128', outfile: 'dist/webview/main.js', minify: true }
];
for (const options of builds) {
  const context = await esbuild.context(options);
  if (watch) await context.watch(); else { await context.rebuild(); await context.dispose(); }
}
