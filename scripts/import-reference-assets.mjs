import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, basename } from 'node:path';

const root = 'research/invio-assets';
const read = (file) => JSON.parse(readFileSync(`${root}/${file}`, 'utf8'));
const manifest = read('manifest.json');
const coverage = read('coverage.json');
const reference = read('reference-data.json');
// Các nốt/chord được chuyển tĩnh từ chunk 8978; không thực thi mã nguồn.
const tracks = Object.fromEntries(reference.slideshow.synthMelodies.items.map((track) => [track.id, track]));
const canonChords = [[['D2','D3','F#3','A3'],2],[['A1','A2','C#3','E3'],2],[['B1','B2','D3','F#3'],2],[['F#1','F#2','A2','C#3'],2],[['G1','G2','B2','D3'],2],[['D2','D3','F#3','A3'],2],[['G1','G2','B2','D3'],2],[['A1','A2','C#3','E3'],2]];
tracks.canon.chords = Array.from({length:4}, () => canonChords).flat();
const F=['F2','F3','A3','C4'], C=['C2','C3','E3','G3'], Bb=['Bb1','Bb2','D3','F3'], G=['G1','G2','B2','D3'], D=['D2','A2','C3','F#3'], Am=['A1','A2','C3','E3'], Gd=['D2','A2','D3','F#3'];
tracks.bridal.chords = [[F,6],[C,3],[F,3],[Bb,5],[F,2],[C,2],[C,4],[F,6],[C,3],[F,3],[Bb,2],[C,2],[F,4]];
tracks.joy.chords = [[C,4],[G,4],[C,4],[G,4],[C,4],[G,4],[C,4],[G,2],[C,2],[G,4],[G,2],[C,2],[G,4],[C,2],[G,2],[C,4],[G,4],[C,4],[G,2],[C,2]];
tracks.jesu.melody = 'G4 A4 B4 D5 C5 C5 E5 D5 D5 G5 F#5 G5 D5 B4 G4 A4 B4 C5 D5 E5 D5 C5 B4 A4 B4 G4 F#4 G4 A4 D4 F#4 A4 C5 B4 A4 B4'.split(' ').map((note) => [note,1/3]);
tracks.jesu.chords = [[G,1],[C,1],[G,3],[D,1],[G,1],[Am,1],[G,2],[D,1],[G,1]];
const minuetPart = [['D5',1],['G4',.5],['A4',.5],['B4',.5],['C5',.5],['D5',1],['G4',1],['G4',1],['E5',1],['C5',.5],['D5',.5],['E5',.5],['F#5',.5],['G5',1],['G4',1],['G4',1],['C5',1],['D5',.5],['C5',.5],['B4',.5],['A4',.5],['B4',1],['C5',.5],['B4',.5],['A4',.5],['G4',.5]];
tracks.minuet.melody = [...minuetPart,['F#4',1],['G4',.5],['A4',.5],['B4',.5],['G4',.5],['A4',3],...minuetPart,['A4',1],['B4',.5],['A4',.5],['G4',.5],['F#4',.5],['G4',3]];
tracks.minuet.chords = [[G,6],[C,3],[G,3],[Am,3],[G,3],[Gd,6],[G,6],[C,3],[G,3],[Am,3],[G,3],[Gd,3],[G,3]];
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const assets = [];
const urlMap = new Map();
mkdirSync('public/reference/files', { recursive: true });
mkdirSync('src/assets', { recursive: true });
for (const item of manifest.downloadedAssets.filter((x) => ['image', 'video', 'audio', 'font'].includes(x.kind)).sort((a,b) => a.url.localeCompare(b.url))) {
  const bytes = readFileSync(`${root}/${item.file}`);
  const sha256 = hash(bytes);
  if (sha256 !== item.sha256) throw new Error(`Hash mismatch: ${item.file}`);
  const localUrl = `/reference/files/${sha256}${extname(item.file).toLowerCase()}`;
  copyFileSync(`${root}/${item.file}`, `public${localUrl}`);
  const id = `url:${hash(item.url).slice(0, 24)}`;
  assets.push({ id, sourceUrl: item.url, localUrl, kind: item.kind, sha256, role: item.kind, reusePermission: item.reusePermission });
  urlMap.set(item.url, localUrl);
}
// CSS from the font provider is rewritten only when every dependency is archived.
for (const item of manifest.downloadedAssets.filter((x) => x.kind === 'stylesheet' && x.url.startsWith('https://fonts.googleapis.com/')).sort((a,b) => a.url.localeCompare(b.url))) {
  const original = readFileSync(`${root}/${item.file}`, 'utf8');
  const css = original.replace(/url\(([^)]+)\)/g, (_, raw) => {
    const url = raw.trim().replace(/^['"]|['"]$/g, '');
    if (!urlMap.has(url)) throw new Error(`Missing CSS dependency: ${url}`);
    return `url(${urlMap.get(url)})`;
  });
  const sha256 = hash(css); const localUrl = `/reference/files/${sha256}.css`;
  writeFileSync(`public${localUrl}`, css);
  assets.push({ id: `url:${hash(item.url).slice(0,24)}`, sourceUrl: item.url, localUrl, kind: 'stylesheet', sha256, role: 'font-stylesheet', reusePermission: item.reusePermission });
  urlMap.set(item.url, localUrl);
}
const colors = { 'hoang-gia':['#172b47','#d8b76b','♛'], 'sao-bang':['#111b38','#e6c988','✦'], 'song-hy-kim':['#a71920','#e7c675','囍'], 'tinh-khoi':['#f8f2e8','#bca77c','❀'] };
const replacements = [];
for (const sourceUrl of coverage.knownSource404) {
  const name = sourceUrl.split('/').at(-2); const [bg,ink,icon] = colors[name];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="${bg}"/><path d="M80 1000V365C80 60 720 60 720 365V1000M105 1000V365C105 95 695 95 695 365V1000" fill="none" stroke="${ink}" stroke-width="8"/><circle cx="400" cy="310" r="95" fill="none" stroke="${ink}" stroke-width="5"/><text x="400" y="345" text-anchor="middle" font-size="105" fill="${ink}">${icon}</text></svg>`;
  const sha256 = hash(svg); const localUrl = `/reference/files/${sha256}.svg`; writeFileSync(`public${localUrl}`, svg);
  assets.push({ id: `url:${hash(sourceUrl).slice(0,24)}`, sourceUrl, localUrl, kind:'image', sha256, role:'gate', replacementFor:sourceUrl });
  urlMap.set(sourceUrl, localUrl);
  replacements.push({ replacementFor:sourceUrl, localUrl, attribution:'SVG tự dựng theo mô tả mẫu tham chiếu; không phải tài nguyên gốc.' });
}
writeFileSync('public/reference/replacements.json', JSON.stringify(replacements,null,2)+'\n');
// Retain source metadata but translate known asset paths for runtime consumers.
function localize(value) {
  if (Array.isArray(value)) return value.map(localize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,localize(v)]));
  if (typeof value !== 'string') return value;
  return urlMap.get(value) ?? (value.startsWith('/') ? (urlMap.get(`https://invio.click${value}`) ?? value) : value);
}
writeFileSync('src/assets/reference.generated.json',JSON.stringify({ assets, catalog:localize(reference) },null,2)+'\n');
console.log(`Imported ${assets.length} asset aliases; ${replacements.length} replacements.`);
