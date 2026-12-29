// Run in QingYueLocal after npm ci. Never write Vite output to the app.
import fs from 'node:fs';
import { build } from 'vite';

const read = path => fs.readFileSync(path, 'utf8').replace(/\r\n?/g, '\n').trim();
const lock = JSON.parse(read('package-lock.json')).packages;
const nameOf = dir => dir.split('node_modules/').pop();
const keyOf = dir => nameOf(dir) + '@' + lock[dir].version;
const packages = new Map();
for (const dir of Object.keys(lock).filter(Boolean).sort()) {
  const key = keyOf(dir);
  if (!packages.has(key) || fs.existsSync(dir + '/package.json')) packages.set(key, dir);
}

const rendered = new Set();
await build({
  logLevel: 'silent',
  build: { write: false },
  plugins: [{
    name: 'collect-npm-notices',
    generateBundle(_, bundle) {
      const root = process.cwd().replaceAll('\\', '/') + '/';
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const [id, info] of Object.entries(chunk.modules)) {
          if (!info.renderedLength) continue;
          const path = id.replaceAll('\\', '/').replaceAll('\0', '').split(root).pop();
          if (!path.startsWith('node_modules/')) continue;
          let dir = path.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/?]+)/)[1];
          if (/^node_modules\/html-dom-parser\/lib\/node_modules\/(domhandler|domelementtype)$/.test(dir)) {
            dir = 'node_modules/html-dom-parser';
          }
          if (!lock[dir]) throw Error('Unknown rendered module ' + dir);
          rendered.add(keyOf(dir));
        }
      }
    },
  }],
});
if (!rendered.size) throw Error('Empty Vite module inventory');

// Include notices for bundled shims, JSZip UMD, re-exports and vendor code.
const extra = new Set([
  'domhandler', 'domelementtype', 'buffer', 'process', 'ieee754', 'base64-js',
  'pako', 'lie', 'immediate', 'setimmediate', 'readable-stream', 'string_decoder',
  'safe-buffer', 'inherits', 'core-util-is', 'process-nextick-args', 'util-deprecate',
  'isarray', '@babel/runtime', 'react-router-dom', 'victory-vendor', 'internmap',
]);
const runtime = new Set(rendered);
for (const [key, dir] of packages) {
  if (extra.has(nameOf(dir)) || nameOf(dir).startsWith('d3-')) runtime.add(key);
}

// Keep supplemental notices pinned to the reviewed package version.
const upstream = {
  'dingbat-to-unicode@1.0.1': ['dingbat', 'mwilliamson/dingbat-to-unicode/blob/js-1.0.2/js/LICENSE'],
  'react-property@2.0.2': ['react', 'facebook/react/blob/v17.0.2/LICENSE'],
  'html-parse-stringify@3.0.1': ['html', 'HenrikJoreteg/html-parse-stringify/blob/master/LICENSE'],
  'parse5@5.1.0': ['parse5', 'inikulin/parse5/blob/v5.1.0/LICENSE'],
  'w3c-xmlserializer@1.1.2': ['xml2', 'jsdom/w3c-xmlserializer/blob/main/LICENSE.md'],
  '@rollup/plugin-inject@5.0.5': ['inject', 'rollup/plugins/blob/inject-v5.0.5/LICENSE'],
  'victory-vendor@37.3.6': ['victory', 'FormidableLabs/victory/blob/v37.3.6/LICENSE.txt'],
  'fsevents@2.3.3': ['fsEvents', 'fsevents/fsevents/blob/v2.3.3/LICENSE'],
};
const supplemental = (file, source) => 'Supplemental upstream notice (not from the npm tarball)\n' +
  'https://github.com/' + source + '\n\n' + read('../third_party/npm-sources/' + file + '.txt');

function notices(key, dir) {
  const name = nameOf(dir);
  if (upstream[key]) return supplemental(...upstream[key]);
  if (key === '@napi-rs/lzma-linux-x64-gnu@1.5.1' && !runtime.has(key)) {
    return 'Optional Linux binary, not distributed. MIT per npm metadata only.\n' +
      'No separate license file found at https://github.com/Brooooooklyn/lzma/tree/f164df92d83e095f195d628b1a68a141ae2eb638';
  }
  if (/^@(esbuild|rollup)\/(?!plugin)/.test(name)) {
    const parent = name.split('/')[0].slice(1) + '@' + lock[dir].version;
    if (!packages.has(parent) || runtime.has(key)) throw Error('Review binary ' + key);
    return 'Optional platform build. See ' + parent + ' in this inventory for project license.';
  }
  const pkg = JSON.parse(read(dir + '/package.json'));
  if (pkg.name + '@' + pkg.version !== key) throw Error('Run npm ci for ' + key);
  const files = fs.readdirSync(dir).sort();
  const texts = files.filter(f => /^(licen[cs]e|copying|notice|copyright|third.party)/i.test(f))
    .map(f => f + '\n' + read(dir + '/' + f));
  if (!texts.length) {
    const md = files.find(f => /^readme\.md$/i.test(f));
    const mit = md && read(dir + '/' + md).match(/^Copyright [\s\S]*?Permission is hereby granted[\s\S]*?DEALINGS IN[\s\S]*?SOFTWARE\./im);
    if (!mit || lock[dir].license !== 'MIT') throw Error('Missing notice for ' + key);
    texts.push(md + '\n' + mit[0].replaceAll('&lt;', '<').replaceAll('&gt;', '>'));
  }
  if (name === 'pako') {
    const header = read(dir + '/lib/zlib/deflate.js').split('\n\n')[1];
    if (!header.includes('3. This notice')) throw Error('Review pako header');
    texts.push('lib/zlib/deflate.js\n' + header);
  }
  if (name === 'lottie-web') {
    const blocks = read(dir + '/build/player/lottie.js').match(/\/\*[\s\S]*?\*\//g);
    for (const marker of ['BezierEasing -', 'Transformation Matrix v2.0', 'Copyright 2014 David Bau']) {
      const block = blocks.find(s => s.includes(marker));
      if (!block) throw Error('Missing ' + marker);
      texts.push(block);
    }
    texts.push(supplemental('bezier', 'gre/bezier-easing/blob/master/LICENSE'));
  }
  return texts.join('\n\n');
}

const mit = new Set(['base-64@0.1.0', 'color-thief-browser@2.0.2', 'console-browserify@1.2.0',
  'prelude-ls@1.1.2', 'querystring-es3@0.2.1', 'rangy@1.3.0']);
const choices = { jszip: 'MIT', dompurify: 'Apache-2.0', 'json-schema': 'BSD-3-Clause', lzma1: 'MIT' };
const outputs = [];
for (const shipped of [true, false]) {
  const keys = [...packages.keys()].filter(k => runtime.has(k) === shipped).sort();
  const sections = [shipped ? [
    'QingYue | npm notices for the Android WebView',
    'Vite rendered packages: ' + rendered.size + '. Including supplemental notices: ' + keys.length + '.',
    'Supplemental entries use lockfile versions as references for bundled code and re-exports.',
    'Exact inline versions may differ. html-dom-parser embeds domhandler and domelementtype.',
    'JSZip includes pako. Node polyfill shims bundle buffer, base64-js, ieee754 and process.',
    'For the full Apache License 2.0 applicable to @mozilla/readability see localforage below.',
  ].join('\n') : 'QingYue | Other npm lockfile entries (tools, optional and unused packages): ' + keys.length,
  'Generated by QingYueLocal/scripts/npm-notices.mjs from package-lock.json and upstream notices.',
  'Index'];
  const bodies = [];
  for (const key of keys) {
    const dir = packages.get(key);
    const name = nameOf(dir);
    const license = key === 'duck@0.1.12' ? 'BSD-2-Clause' : lock[dir].license || (mit.has(key) && 'MIT');
    if (!license) throw Error('Review license ' + key);
    const label = key + ' | ' + license + (choices[name] ? ' | selected ' + choices[name] : '') +
      (shipped && !rendered.has(key) ? ' | supplemental' : '');
    sections.push(label);
    bodies.push('==== ' + key + ' ====\nhttps://www.npmjs.com/package/' + name + '/v/' +
      lock[dir].version + '\n\n' + notices(key, dir));
  }
  const file = '../third_party/' + (shipped ? 'NPM_LICENSES.txt' : 'NPM_OTHER_LICENSES.txt');
  const content = (sections.join('\n') + '\n\n' + bodies.join('\n\n') + '\n').replace(/[ \t]+$/gm, '');
  outputs.push({ file, content, count: keys.length });
}
for (const { file, content, count } of outputs) {
  if (process.argv.includes('--check')) {
    if (read(file) !== content.trim()) throw Error('Stale ' + file + '. Run npm run licenses.');
  } else {
    fs.writeFileSync(file, content);
  }
  console.log(file, count);
}
