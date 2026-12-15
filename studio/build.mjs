import { build } from 'esbuild'
import { readFileSync as read, mkdirSync, writeFileSync } from 'node:fs'
const options = {
  bundle: true,
  platform: 'browser',
  target: 'chrome110',
  format: 'iife',
  minify: true,
  charset: 'utf8',
  legalComments: 'inline',
  write: false,
  loader: { '.glsl': 'text' },
}
const compile = async (file, define = {}) =>
  (await build({ ...options, entryPoints: ['src/' + file], define })).outputFiles[0].text
const worker = await compile('skp-worker.js')
const code = await compile('app.js', { SKP_WORKER: JSON.stringify(worker) })
const licenses = ['three', 'openskp', 'earcut', 'fflate', 'flatbuffers', 'ag-psd', 'base64-js', 'pako']
  .map((name) => name + '\n' + read('node_modules/' + name + '/LICENSE', 'utf8'))
  .join('\n\n')
const html = read('src/studio.html', 'utf8')
  .replace('/*CSS*/', () => read('src/studio.css', 'utf8'))
  .replace('/*JS*/', () => code.replace(/<\/script/gi, '<\\/script'))
  .replace(
    '<!--LICENSES-->',
    () =>
      '<template id="licenses">' + licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</template>',
  )
if (/<(?:script|img|iframe|source)\b[^>]*\ssrc\s*=\s*["'](?:https?:)?\/\//i.test(html))
  throw Error('HTML에 원격 리소스가 포함되어 있습니다.')
mkdirSync('../dist', { recursive: true })
writeFileSync('../dist/index.html', html)
console.log('dist/index.html', Buffer.byteLength(html), 'bytes')
