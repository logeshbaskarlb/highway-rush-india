const fs = require('fs');
const js = require('esbuild').buildSync({
  entryPoints: ['game.ts'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2020',
}).outputFiles[0].text;
fs.writeFileSync(
  'index.html',
  fs.readFileSync('shell.html', 'utf8') +
    '<script>\n/*' +
    fs.readFileSync('node_modules/three/LICENSE', 'utf8') +
    '*/\n' +
    js +
    '</script>\n</html>\n',
);
