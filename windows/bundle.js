const fs = require('fs'),
  p = require('path'),
  zip = new (require('yazl').ZipFile)();
const root = p.join(__dirname, '..'),
  out = process.argv[2],
  personal = process.argv.includes('--personal');
zip.outputStream.pipe(fs.createWriteStream(out));
function add(folder) {
  for (let f of fs.readdirSync(p.join(root, folder), { withFileTypes: true })) {
    if (
      f.isSymbolicLink() ||
      f.name === '.bin' ||
      ['@fontsource', '@fontsource-variable', 'lucide-static'].includes(f.name)
    )
      continue;
    const rel = folder + '/' + f.name;
    if (f.isDirectory()) add(rel);
    else if (!rel.endsWith('.jpg') || personal) zip.addFile(p.join(root, rel), rel);
  }
}
for (const f of ['lib', 'web', 'node_modules']) add(f);
for (const file of [
  'index.js',
  'Node-LICENSE.txt',
  'Terze-parti.txt',
  'package.json',
  ...(personal ? ['Immagini.txt'] : []),
])
  zip.addFile(p.join(root, file), file);
zip.addFile(process.execPath, 'node.exe');
zip.end();
