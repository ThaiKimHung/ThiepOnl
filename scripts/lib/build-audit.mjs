import { parse } from '@babel/parser';

const patterns = [
  ['Google Analytics', /googletagmanager\.com|google-analytics\.com/i],
  ['Cloudflare Insights', /cloudflareinsights/i],
  ['Google Fonts CSS', /fonts\.googleapis\.com\/css/i],
  ['Next.js runtime', /(?:self|window)\.(?:webpackChunk_N_E|__next_f)|id=["']__NEXT_DATA__["']/],
];

// Only literal provenance fields in an object matching the trusted catalog may
// be excluded from the fonts check. A parse failure leaves the text untouched.
function provenanceRanges(text, trustedAssets) {
  let ast;
  try { ast = parse(text, { sourceType: 'unambiguous' }); } catch { return []; }
  const ranges = [];
  const pending = [ast.program];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'ObjectExpression') {
      const fields = new Map();
      let valid = true;
      for (const property of node.properties) {
        if (property.type !== 'ObjectProperty' || property.computed || property.method) { valid = false; break; }
        const key = property.key.type === 'Identifier' ? property.key.name : property.key.value;
        if (fields.has(key)) { valid = false; break; }
        fields.set(key, property.value);
      }
      if (valid) {
        const value = key => fields.get(key)?.type === 'StringLiteral' ? fields.get(key).value : undefined;
        const trusted = trustedAssets.find(asset => ['id', 'localUrl', 'sha256'].every(key => typeof asset[key] === 'string' && value(key) === asset[key]));
        if (trusted) for (const key of ['sourceUrl', 'replacementFor']) {
          const field = fields.get(key);
          if (field?.type === 'StringLiteral' && typeof trusted[key] === 'string' && field.value === trusted[key]) ranges.push([field.start, field.end]);
        }
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) pending.push(...value);
      else if (value && typeof value === 'object' && value.type) pending.push(value);
    }
  }
  return ranges;
}

// This is a static text check, not proof that a bundle cannot make remote requests.
export function auditBuildText(text, filename, trustedAssets = []) {
  let fontsText = text;
  if (/\.m?js$/i.test(filename)) {
    const chars = text.split('');
    for (const [start, end] of provenanceRanges(text, trustedAssets)) chars.fill(' ', start, end);
    fontsText = chars.join('');
  }
  return patterns.filter(([label, pattern]) => pattern.test(label === 'Google Fonts CSS' ? fontsText : text)).map(([label]) => label);
}
