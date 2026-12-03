// Ảnh tạm (SVG) cho đến khi bạn tải ảnh cưới thật lên.
const PALETTES = [
  ['#E9D5CC', '#C9A79A', '#F6ECE6'],
  ['#D8DCCF', '#A9B39C', '#EEF0E8'],
  ['#E7D3DC', '#C29AAE', '#F5EAF0'],
  ['#D6DCE5', '#9DAAC0', '#ECF0F5'],
  ['#E8DCC7', '#C2A77E', '#F5EEE2'],
  ['#DCD3E6', '#A797C2', '#F0ECF6'],
];

export function placeholder(seed = 0, w = 800, h = 1000, label = 'Ảnh cưới'): string {
  const [a, b, c] = PALETTES[Math.abs(seed) % PALETTES.length];
  const r = (n: number) => ((Math.sin(seed * 999 + n * 37.7) + 1) / 2);
  const dots = Array.from({ length: 9 }, (_, i) => {
    const cx = Math.round(r(i) * w);
    const cy = Math.round(r(i + 20) * h);
    const rr = Math.round(30 + r(i + 40) * 140);
    return `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#fff" opacity="${(0.06 + r(i + 60) * 0.16).toFixed(2)}"/>`;
  }).join('');
  const s = Math.min(w, h);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
<radialGradient id="v" cx=".5" cy=".45" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></radialGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>${dots}
<g transform="translate(${w / 2} ${h / 2}) scale(${(s / 800).toFixed(3)})" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
<path d="M-62 -18h22l12 -18h56l12 18h22a12 12 0 0 1 12 12v66a12 12 0 0 1 -12 12h-124a12 12 0 0 1 -12 -12v-66a12 12 0 0 1 12 -12z"/>
<circle cx="0" cy="24" r="26"/></g>
<text x="50%" y="${h / 2 + (s / 800) * 120}" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="${Math.round(s / 20)}" fill="#fff" fill-opacity=".9">${label}</text>
<rect width="${w}" height="${h}" fill="url(#v)"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export const isPlaceholder = (src: string) => !src || src.startsWith('data:image/svg');
