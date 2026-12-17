// Generate sanitized source-derived structures and scoped CSS; no source scripts are run.
// Chạy: node scripts/import-reference-templates.mjs (đọc research/, ghi src/templates/generated/).
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { writeReferenceTemplates } from './lib/reference-templates.mjs';
const require = createRequire(import.meta.url);
// Python nhúng dạng String.raw: không dùng backtick hay "${" trong khối này.
const python = String.raw`
from html.parser import HTMLParser
import os, sys, json, re
VOID = set('area base br col embed hr img input link meta param source track wbr'.split())

class P(HTMLParser):
  def __init__(self):
    super().__init__(convert_charrefs=True); self.stack = []; self.root = None; self.global_classes = []
  def handle_starttag(self, t, a):
    node = {'t': t, 'a': dict(a), 'c': []}
    if t in ('html', 'body'): self.global_classes.extend((node['a'].get('class') or '').split())
    if self.stack: self.stack[-1]['c'].append(node)
    if 'tpl-root' in (node['a'].get('class') or '').split(): self.root = node
    if t not in VOID: self.stack.append(node)
  def handle_startendtag(self, t, a): self.handle_starttag(t, a); self.handle_endtag(t)
  def handle_endtag(self, t):
    for i in range(len(self.stack) - 1, -1, -1):
      if self.stack[i]['t'] == t: del self.stack[i:]; return
  def handle_data(self, s):
    if self.stack: self.stack[-1]['c'].append(s)

ALLOWED = ['class','src','alt','width','height','viewbox','fill','stroke','d','points','cx','cy','r','x','y','x1','x2','y1','y2','rx','ry','opacity','preserveaspectratio','xmlns','aria-hidden','style','data-edit','data-src-tag','data-fx-draw','data-fill','id','href','hidden','transform','stroke-width','stroke-opacity','stroke-linecap','stroke-linejoin','stroke-dasharray','stroke-dashoffset','stroke-miterlimit','fill-opacity','fill-rule','clip-rule','clip-path','mask','filter','offset','stop-color','stop-opacity','pathlength','text-anchor','dominant-baseline','font-size','font-family','font-style','font-weight','letter-spacing','dx','dy','stddeviation','flood-color','flood-opacity','vector-effect','patternunits','patterntransform','patterncontentunits','gradientunits','gradienttransform','spreadmethod','fx','fy','startoffset','textlength','lengthadjust','maskunits','clippathunits']
# Thuộc tính thêm cho phần nội dung (form thật, vai trò, hiệu ứng nguồn dựa trên [data-fx]).
SECTION_ATTRS = ['name','type','placeholder','maxlength','min','max','rows','role','aria-checked','aria-selected','aria-expanded','aria-haspopup','aria-label','aria-live','inputmode','autocomplete','tabindex','title','data-fx','data-fx-stagger','data-fx-split','data-fx-delay','checked','selected','value','data-href','data-ref-role','data-edit-photo']
LINK_RE = re.compile(r'^https://(www\.)?(google\.[a-z.]+/maps|maps\.google\.|calendar\.google\.com)')

def clean(n, section=False):
  if isinstance(n, str): return n
  t = n['t']; a = dict(n['a'])
  if section:
    if t in ('script','style','iframe','audio','video'): return None
    if t == 'a':
      href = a.get('href') or ''
      if LINK_RE.match(href): a['data-href'] = href
      t = 'span'; a['data-src-tag'] = 'a'
    elif t == 'button' and not (a.get('type') == 'submit' or a.get('role') == 'radio'):
      a['data-src-tag'] = 'button'
  else:
    # Giữ <button> thật: nút canh giữa nội dung và lấy baseline chữ khác span (lệch vài px).
    if t == 'a': t = 'span'; a['data-src-tag'] = 'a'
    elif t == 'button': a['data-src-tag'] = 'button'
    if t in ['script','style','iframe','form','audio','video','input','textarea','select']: return None
  allowed = ALLOWED + SECTION_ATTRS if section else ALLOWED + ['data-fx','data-fx-delay','data-fx-stagger','data-fx-split']
  a = {k: v for k, v in a.items() if (k in allowed or k in ('data-on', 'data-opener', 'data-music-toggle', 'data-ref-nopad', 'data-fx-parallax', 'data-fx-float', 'data-fx-sway', 'data-fx-spin', 'data-fx-pulse', 'data-fx-sign')) and v is not None and not (k == 'href' and not v.startswith('#'))}
  # Không mang giá trị mẫu của ô chữ (tên khách mẫu…) vào thiệp thật; chỉ giữ số người và giá trị lựa chọn.
  if 'value' in a and not (t == 'option' or (t == 'input' and (a.get('name') == 'count' or a.get('type') in ('radio','checkbox')))): del a['value']
  return {'t': t, 'a': a, 'c': [v for c in n['c'] if (v := clean(c, section)) is not None]}

def descendants(n):
  if isinstance(n, str): return [n]
  return sum((descendants(x) for x in n['c']), [])
def elements(n):
  if isinstance(n, str): return []
  return [n] + sum((elements(c) for c in n['c']), [])
def classes_of(n): return (n['a'].get('class') or '').split()

TEXT_RULES = [('gallery', r'album ảnh|album cưới'), ('schedule', r'lịch trình'), ('map', r'chỉ đường|bản đồ'), ('couple', r'cô dâu.*chú rể|chú rể.*cô dâu'), ('events', r'thông tin lễ cưới|thông tin tiệc cưới|lễ thành hôn'), ('story', r'chuyện tình|câu chuyện'), ('thanks', r'cảm ơn')]
GIFT_RE = r'mừng cưới|hộp quà|quà mừng|mừng chú rể|mừng cô dâu'
def classify(n):
  text = ' '.join(descendants(n)).lower()
  els = elements(n)
  forms = [e for e in els if e['t'] == 'form']
  for f in forms:
    if any(e['t'] == 'textarea' and e['a'].get('name') in ('text','msg') for e in elements(f)): return 'wishes'
  for f in forms:
    fe = elements(f)
    names = [e['a'].get('name') for e in fe if e['t'] in ('input','textarea','select')]
    submits = [' '.join(''.join(descendants(e)).split()) for e in fe if e['t'] == 'button' and e['a'].get('type') == 'submit']
    has_msg = any(e['t'] == 'textarea' and e['a'].get('name') in ('text','msg') for e in fe)
    if not has_msg and ('count' in names or any(s and s != 'Gửi lời chúc' for s in submits)): return 'rsvp'
  cls = set(c for e in els for c in classes_of(e))
  if 'lx-wishes' in cls or 'lx-write' in cls: return 'wishes'
  if 'lx-sheet-open' in cls and re.search(r'xác nhận|tham dự|rsvp', text): return 'rsvp'
  if re.search(GIFT_RE, text): return 'gift'
  for key, pattern in TEXT_RULES:
    if re.search(pattern, text): return key
  return 'other'

def annotate(n):
  """Gắn data-ref-role cho phần nội dung; phần chứa nhiều chức năng thì gắn ở từng khối con."""
  role = classify(n)
  kids = [c for c in n['c'] if isinstance(c, dict)]
  # Đi xuống qua lớp bọc duy nhất (div bọc nội dung) để tìm các khối con.
  while len(kids) == 1 and kids[0]['t'] in ('div',):
    kids = [c for c in kids[0]['c'] if isinstance(c, dict)]
  sub = [(k, classify(k)) for k in kids]
  special = set(r for k, r in sub if r in ('rsvp','wishes','gift'))
  if len(special) >= 2:
    n['a']['data-ref-role'] = 'mixed'
    for k, r in sub:
      if r in ('rsvp','wishes','gift'): k['a']['data-ref-role'] = r
  else:
    n['a']['data-ref-role'] = role
  return role

def outer_sections(n):
  out = []
  for c in n['c']:
    if isinstance(c, str): continue
    if c['t'] == 'section': out.append(c)
    else: out += outer_sections(c)
  return out

result = {}
for it in json.load(open('research/invio-assets/reference-data.json'))['templates']['items']:
  path = 'research/invio-assets/files/invio.click/mau/' + it['id'] + '/xem/index.html'
  html = open(path).read(); p = P(); p.feed(html)
  nodes = [n for n in p.root['c'] if isinstance(n, dict)]
  hero = next((n for n in nodes if n['t'] == 'header' or (n['t'] == 'section' and re.search(r'style_(cover|hero|inside|photoCover)__', n['a'].get('class') or '') and 'gate' not in (n['a'].get('class') or ''))), None)
  if not hero: raise Exception(it['id'])
  gate = next((n for n in nodes if 'gate' in (n['a'].get('class') or '') and n is not hero), None)
  is_group = lambda n: n['t'] in ('main','footer','header','section') or (n['t'] == 'div' and any(isinstance(c, dict) and c['t'] == 'section' for c in n['c']))
  # Lớp bọc giữ phần lớp nền (sectionClasses) cho các phần cũ được thêm vào khi nguồn không có.
  all_sections = [n for n in nodes if n['t'] == 'section' and n is not hero and n is not gate]
  for n in nodes:
    if n['t'] in ('main','div') and n is not hero and n is not gate and is_group(n): all_sections += [x for x in n['c'] if isinstance(x, dict) and x['t'] == 'section']
  section_classes = {}
  legacy_rules = [('rsvp', r'xác nhận tham dự'), ('wishes', r'sổ (lưu bút|lời chúc)|gửi lời chúc'), ('gift', r'quà mừng|mừng cưới')] + TEXT_RULES
  for n in all_sections:
    text = ' '.join(descendants(n)).lower()
    for key, pattern in legacy_rules:
      if key not in section_classes and re.search(pattern, text): section_classes[key] = n['a'].get('class') or ''; break
  layout = []
  for n in nodes:
    if n is gate: layout.append({'k': 'gate'})
    elif n is hero: layout.append({'k': 'hero'})
    elif is_group(n):
      targets = [n] if n['t'] in ('section','footer','header') else (outer_sections(n) or [n])
      for s in targets: annotate(s)
      layout.append({'k': 'section', 'node': clean(n, True)})
    else:
      c = clean(n)
      if c: layout.append({'k': 'extra', 'node': c})
  seen = {}
  def collect(n):
    if isinstance(n, str): return
    k = n['a'].get('data-edit')
    def own(x):
      if isinstance(x, str): return [x]
      return sum((own(c) for c in x['c'] if isinstance(c, str) or not c['a'].get('data-edit')), [])
    parts = own(n) if k else []
    value = re.sub(r'\s*(&|và|and|\+)\s*$', '', ' '.join(''.join(parts).split()))
    single = len([x for x in parts if x.strip() and x.strip() not in ('&','và','and','+')]) == 1
    if k and value: seen.setdefault(k, []).append((value, single))
    for child in n['c']: collect(child)
  collect(p.root)
  preview = {}
  for k, v in seen.items():
    vals = [x for x, one in v if one] or [x for x, one in v]
    preview[k] = sorted(set(vals), key=lambda x: (-vals.count(x), len(x)))[0]
  def grab(pattern):
    m = re.search(pattern, html); return m.group(1) if m else ''
  # Bìa sau khi bấm nút mở trong bìa ([data-opener]), quan sát từ trang nguồn lưu trữ (scripts/extract-opener-states.mjs).
  gate_open = None
  gpath = 'src/templates/generated/opened-gate/' + it['id'] + '.html'
  if os.path.exists(gpath) and gate is not None:
    # Không dùng DOM đã qua runtime (SplitText tách ký tự…): lấy màn mở gốc và chỉ thêm các lớp trạng thái mới.
    q = P(); q.feed('<div class="tpl-root">' + open(gpath).read() + '</div>')
    first = next((n for n in q.root['c'] if isinstance(n, dict)), None)
    def els(n):
      if isinstance(n, str): return []
      return [n] + sum((els(c) for c in n['c']), [])
    def base(n):
      cl = (n['a'].get('class') or '').split()
      return next((c for c in cl if '__' in c), cl[0] if cl else '')
    ssr_classes = set(c for e in els(gate) for c in (e['a'].get('class') or '').split())
    adds = []
    for e in els(first) if first else []:
      extra = [c for c in (e['a'].get('class') or '').split() if c not in ssr_classes]
      if extra: adds.append((base(e), extra))
    gate_open = clean(json.loads(json.dumps(gate)))
    # Phần tử nguồn gỡ sau khi mở (vd dòng gợi ý "Chạm vào phong bì…"): lớp nguồn của nó không còn trong DOM đã mở.
    opened_bases = set(base(e) for e in els(first)) if first else set()
    def prune(n):
      if isinstance(n, str): return n
      b = base(n)
      if '__' in b and b not in opened_bases: return None
      n['c'] = [x for x in (prune(c) for c in n['c']) if x is not None]
      return n
    gate_open = prune(gate_open)
    used = set()
    for b, extra in adds:
      for k, e in enumerate(els(gate_open)):
        if k in used or base(e) != b: continue
        e['a']['class'] = ((e['a'].get('class') or '') + ' ' + ' '.join(extra)).strip(); used.add(k); break
  hero_open = None
  opened_path = 'src/templates/generated/opened-hero/' + it['id'] + '.html'
  if os.path.exists(opened_path):
    q = P(); q.feed('<div class="tpl-root">' + open(opened_path).read() + '</div>')
    first = next((n for n in q.root['c'] if isinstance(n, dict)), None)
    if first: hero_open = clean(first)
  # Object dữ liệu demo mà trang nguồn dựng thiệp (payload RSC), dùng để gắn dữ liệu đúng cách trình bày.
  source_data = None
  for mm in re.finditer(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', html):
    payload = json.loads('"' + mm.group(1) + '"')
    kk = payload.find('"templateId":"' + it['id'] + '","data":')
    if kk < 0: continue
    jj = payload.index('"data":', kk) + 7
    source_data, _ = json.JSONDecoder().raw_decode(payload[jj:])
    break
  if source_data is None: raise Exception('Không tìm thấy dữ liệu demo nguồn: ' + it['id'])
  # Phần tử chỉ tạo phía trình duyệt (không có trong HTML lưu trữ), chép theo chunk nguồn:
  # nhung-do (chunk 9366, hàm er): dòng "Còn D ngày H giờ M phút" cuối khối lịch, ẩn khi đã qua ngày cưới.
  RUNTIME_ADD = {'nhung-do': [('style_cal__', {'t': 'p', 'a': {'class': 'style_count__UaOS6', 'role': 'timer', 'data-ref-nopad': ''}, 'c': ['Còn ', {'t': 'b', 'a': {}, 'c': ['--']}, ' ngày ', {'t': 'b', 'a': {}, 'c': ['--']}, ' giờ ', {'t': 'b', 'a': {}, 'c': ['--']}, ' phút']})]}
  def add_runtime(n, rules):
    if isinstance(n, str): return
    cls = (n['a'].get('class') or '').split()
    for prefix, extra in rules:
      if any(c.startswith(prefix) for c in cls): n['c'].append(json.loads(json.dumps(extra)))
    for c in n['c']: add_runtime(c, rules)
  for entry in layout:
    if entry.get('node') and it['id'] in RUNTIME_ADD: add_runtime(entry['node'], RUNTIME_ADD[it['id']])
  result[it['id']] = {
    'preview': preview,
    'data': {k: source_data.get(k) for k in ('groom','bride','events','story','program','invitationText','footerText','quote','dressCode','rsvpDeadline','lunarDate','photos','gift','texts','features')},
    'rootClass': ' '.join(p.global_classes + (p.root['a'].get('class') or '').split()),
    'rootStyle': p.root['a'].get('style') or '',
    'shellNames': ' '.join(grab(r'InvitationShell_names__[\w-]+">([^<]*)<').replace('&amp;', '&').split()),
    'shellCover': grab(r'InvitationShell_backdrop__[\w-]+" aria-hidden="true"><img src="([^"]+)'),
    'shellBg': grab(r'InvitationShell_shell__[\w-]+" style="--tbg:([^;"]+)'),
    'layout': layout, 'hero': clean(hero), 'heroOpen': hero_open, 'gateOpen': gate_open, 'gate': clean(gate) if gate else None,
    'sectionClasses': section_classes,
    'styles': re.findall(r'href="(/_next/static/css/[^"]+\.css)"', html),
  }
open(sys.argv[1], 'w', encoding='utf8').write(json.dumps(result, ensure_ascii=False, separators=(',', ':')))
`;
const fs=require('fs'), postcss=require('postcss');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-templates-'));
let data;
try{const file=path.join(tmp,'templates.json');execFileSync('python3',['-c',python,file],{stdio:'inherit'});data=JSON.parse(fs.readFileSync(file,'utf8'));}
finally{fs.rmSync(tmp,{recursive:true,force:true});}
const assets=JSON.parse(fs.readFileSync('src/assets/reference.generated.json')).assets;
// Bản nhẹ của vài ảnh nền quá nặng (scripts/optimize-reference-images.mjs).
const light=JSON.parse(fs.readFileSync('public/reference/optimized.json','utf8'));
const localUrl=(u,base)=>{let target;try {target=new URL(u,base).pathname}catch{return null};const a=assets.find(a=>{if(a.replacementFor)return false;try{return new URL(a.sourceUrl).pathname===target}catch{return false}});return a?a.localUrl:null;};
// Biến CSS inline trên tpl-root (ảnh nền giấy, băng keo…) phải đi cùng mẫu; URL nguồn đổi sang file cục bộ.
for(const [id,item] of Object.entries(data)){item.rootStyle=(item.rootStyle||'').replace(/url\(([^)]+)\)/g,(all,v)=>{const u=v.trim().replace(/^["']|["']$/g,'');if(u.startsWith('data:'))return all;const local=localUrl(u,`https://invio.click/mau/${id}/xem`);if(!local)throw new Error(`Thiếu asset cục bộ cho ${u} (${id})`);return `url("${local}")`;});}
// Lớp do bộ dựng tự tạo (bảng gửi lời chúc/xác nhận, hộp quà) theo đúng markup thư viện lx-* của nguồn.
const SYNTH_CLASSES='lx-sheet lx-sheet-bg lx-sheet-in lx-sheet-grip lx-sheet-x is-open lx-form lx-choice lx-msg lx-note lx-btn lx-submit tx-side tx-side-b on lx-gift lx-tabs lx-gift-card lx-qr lx-acc lx-copy lx-two'.split(' ');
// Lớp trạng thái do runtime nguồn thêm khi phần tử cuộn tới (không có trong DOM tĩnh).
// Lớp nháy của widget xoay ảnh (src/templates/shared/rotation.tsx), runtime nguồn bật/tắt theo hẹn giờ.
const ROTATION_CLASSES={'nhung-hy':['style_flashOn__W1ALK'],'o-liu':['style_flashOn__OkCR3']};
// Lớp theo trạng thái phát nhạc mà nguồn thêm lúc chạy (chunk 9972, nút đĩa than hong-phan): đĩa quay (spin), cần gạt hạ xuống (armOn), nốt nhạc bay (notes).
const MUSIC_CLASSES={'hong-phan':['style_spin__9uvGJ','style_armOn__aZnYU','style_notes__aUURL']};
const STATE_RE=/^(style_on__|is-on$|style_in__|is-in$|style_show__)/;
const CONTROL_TAGS=new Set(['button','input','label','select','option','textarea','form','fieldset']);
function indexNodes(roots){
 const els=[];
 const visit=(n,parent)=>{if(typeof n==='string')return;const raw=n.a.class||'';const e={n,parent,cls:raw.split(/\s+/).filter(Boolean),dyn:/^\s|\s$|\s\s/.test(raw),control:CONTROL_TAGS.has(n.t)||n.a['data-src-tag']==='button'||['radio','tab'].includes(n.a.role)};els.push(e);n.c.forEach(c=>visit(c,e));};
 roots.forEach(r=>visit(r,null));return els;
}
function revealPairs(item,sheets){
 const sectionRoots=(item.layout||[]).filter(l=>l.k==='section').map(l=>l.node);
 const els=indexNodes(sectionRoots);const dom=new Set(els.flatMap(e=>e.cls));
 const byClass=new Map();for(const e of els)for(const c of e.cls){if(!byClass.has(c))byClass.set(c,[]);byClass.get(c).push(e);}
 const pairs=new Set();
 const add=(e,state)=>{if(e&&!e.control&&e.cls.length&&!e.cls.includes(state))pairs.add(JSON.stringify([e.cls[0],state]));};
 for(const root of sheets)root.walkRules(r=>{
  if(r.parent.type==='atrule'&&/keyframes/.test(r.parent.name))return;
  for(const sel of r.selectors){
   const compounds=sel.replace(/:not\([^)]*\)/g,'').replace(/::?[\w-]+(\([^)]*\))?/g,'').split(/\s*[>+~]\s*|\s+/).filter(Boolean);
   compounds.forEach((comp,i)=>{
    const cls=[...comp.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map(m=>m[1]);
    for(const state of cls.filter(c=>STATE_RE.test(c))){
     // Lớp trạng thái có sẵn trong DOM tĩnh ở phần tử khác (vd nút lựa chọn style_on mặc định) vẫn là lớp runtime ở đây;
     // chỉ bỏ khi chính các phần tử đích đã mang nó (trạng thái bật/tắt, không phải hiện khi cuộn).
     const fixed=c=>(byClass.get(c)||[]).some(e=>e.cls.includes(state));
     const self=cls.filter(c=>c!==state&&dom.has(c));
     if(self.length){if(!self.some(fixed))for(const c of self)for(const e of byClass.get(c))add(e,state);continue;}
     // ".on .x" / ".on>.x": lớp trạng thái nằm ở tổ tiên gần nhất có khe lớp động (class kết thúc bằng khoảng trắng).
     for(const later of compounds.slice(i+1))for(const c of [...later.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map(m=>m[1]).filter(c=>dom.has(c)))for(const e of byClass.get(c)){
      let a=e.parent;while(a&&!(a.dyn&&!a.control))a=a.parent;
      add(a||e.parent,state);
     }
    }
   });
  }
 });
 // Lớp trạng thái đứng riêng trong CSS mà runtime nguồn thêm khi phần tử hiện ra (vd o-liu: style_flower__ → style_flowerOn__,
 // IntersectionObserver ngưỡng .3, chunk 2076). Không dùng luật chung /On__/: style_flashOn là hiệu ứng nháy, không phải trạng thái hiện.
 // o-liu khung viền: cùng component (chunk 2076) thêm style_drawOn vào style_framed khi vào khung nhìn (ngưỡng .4); CSS ẩn nét trừ khi có ".style_drawOn .style_frameArt".
 const EXTRA=[[/^style_flower__/,/^style_flowerOn__/],[/^style_mai__/,/^style_maiOn__/],[/^style_fan__/,/^style_fanOn__/],[/^style_framed__/,/^style_drawOn__/]];
 for(const root of sheets)root.walkRules(r=>{for(const sel of r.selectors)for(const m of sel.matchAll(/\.([a-zA-Z_][\w-]*)/g))for(const [el,st] of EXTRA)if(st.test(m[1])&&!dom.has(m[1]))for(const e of els)if(e.cls.some(c=>el.test(c)))add(e,m[1]);});
 return [...pairs].map(p=>JSON.parse(p));
}
let output=''; const fontRules=new Set();
const openerStates=JSON.parse(fs.readFileSync('src/templates/generated/openers.json','utf8'));
for(const [id,item] of Object.entries(data)){
 let classes=new Set(item.rootClass.split(/\s+/));
 function walk(n){if(typeof n==='string')return;for(const c of (n.a.class||'').split(/\s+/))classes.add(c);n.c.forEach(walk)}walk(item.hero);if(item.heroOpen)walk(item.heroOpen);if(item.gateOpen)walk(item.gateOpen);if(item.gate)walk(item.gate);for(const l of item.layout||[])if(l.node)walk(l.node);for(const cls of Object.values(item.sectionClasses))for(const c of cls.split(/\s+/))classes.add(c);
 if([...classes].some(c=>c.startsWith('lx-')))SYNTH_CLASSES.forEach(c=>classes.add(c));
 let prefix=`[data-reference-template="${id}"]`;
 const sheets=[...new Set(item.styles)].map(file=>({file,path:'research/invio-assets/files/invio.click'+file})).filter(s=>fs.existsSync(s.path)).map(s=>({...s,root:postcss.parse(fs.readFileSync(s.path,'utf8'))}));
 // Thanh tương tác dựng động: form bị lược khỏi DOM lưu trữ nhưng các lớp của component vẫn cần CSS nguồn.
 if(classes.has('ib')){
  classes.add('is-on');
  for(const {root} of sheets)root.walkRules(r=>{for(const sel of r.selectors)for(const m of sel.matchAll(/\.(ib(?:-[\w-]+)?)(?![\w-])/g))classes.add(m[1]);});
 }
 item.revealPairs=revealPairs(item,sheets.map(s=>s.root));
 // Giữ CSS của lớp trạng thái do runtime thêm (luật đứng riêng như .style_flowerOn{opacity:1}).
 for(const [,st] of item.revealPairs)classes.add(st);
 for(const c of ROTATION_CLASSES[id]||[])classes.add(c);
 for(const c of MUSIC_CLASSES[id]||[])classes.add(c);
 // Lớp nguồn thêm vào bìa khi mở màn mở (openers.json): giữ cả luật đứng riêng, vd .style_go{--g:1.25s} đặt độ trễ hoạt ảnh bìa.
 for(const change of openerStates[id]?.kind==='gate'?openerStates[id].changes:[])for(const c of change.add||[])if(/^style_/.test(c))classes.add(c);
 for(const {file,root} of sheets){
  root.walkAtRules(r=>{if(!['media','supports','keyframes','-webkit-keyframes','font-face'].includes(r.name))r.remove()});
  root.walkRules(r=>{
   if(r.parent.type==='atrule' && /keyframes/.test(r.parent.name))return;
   const selectors=r.selectors.filter(s=>[...s.matchAll(/\.([a-zA-Z_][\w-]*)/g)].some(m=>classes.has(m[1])));
   if(!selectors.length){r.remove();return;}
   // Thẻ <a> nguồn được dựng thành <span data-src-tag="a"> → selector phần tử `a` cũng phải trỏ vào span đó. Link bản đồ/lịch được dựng lại thành <a> thật (vẫn mang data-src-tag) nên nhận cả hai.
   // Chỉ đổi token `a` đứng ở vị trí selector kiểu (sau đầu chuỗi/khoảng trắng/combinator), không đụng lớp (.a), thuộc tính, giả lớp.
   const aTag=s=>s.replace(/\[[^\]]*\]|"[^"]*"|'[^']*'|(^|[\s>+~(])a(?![\w-])/g,(m,p)=>p===undefined?m:`${p}:is(span,a):where([data-src-tag="a"])`);
   r.selectors=selectors.map(s=>`${prefix} ${aTag(s)}`);
  });
  root.walkDecls(d=>{d.value=d.value.replace(/url\(([^)]+)\)/g,(all,v)=>{const u=v.trim().replace(/^["']|["']$/g,'');if(u.startsWith('data:'))return all;let target;try {target=new URL(u,'https://invio.click'+file).pathname}catch{return 'none'};const a=assets.find(a=>{if(a.replacementFor)return false;try{return new URL(a.sourceUrl).pathname===target}catch{return false}});return a?`url("${light[a.localUrl]?.localUrl||a.localUrl}")`:'none';})});
  root.walkAtRules('font-face', r=>{if(!/src:\s*none/.test(r.toString()))fontRules.add(r.toString());r.remove()});
  output+=root.toString()+'\n';
 }
}
// Lớp theme/base (Tailwind preflight + body) của nguồn, đặt dưới :where() để giữ độ ưu tiên thấp như bản gốc.
{
 const baseFile='research/invio-assets/files/invio.click/_next/static/css/ca2ef05c07a4276b.css';
 const root=postcss.parse(fs.readFileSync(baseFile,'utf8'));const scope=':where([data-reference-template] .tpl-root)';let base='';
 const map=sel=>sel.split(',').map(x=>x.trim()).map(x=>/^(html|:host|:root|body)$/.test(x)?scope:`${scope} ${x}`).join(',');
 root.walkAtRules('layer',layer=>{if(!['theme','base'].includes(layer.params))return;layer.each(node=>{
  if(node.type!=='rule')return;const r=node.clone();r.selector=map(r.selector);
  r.walkDecls(d=>{if(d.prop==='background'||/url\(/.test(d.value))d.remove();});base+=r.toString()+'\n';});});
 root.walkRules(r=>{if(r.selector==='body'&&r.parent.type==='root'){const c=r.clone();c.selector=scope;c.walkDecls(d=>{if(d.prop==='background')d.remove();});base+=c.toString()+'\n';}});
 base+=`${scope}{font-size:16px;letter-spacing:normal;text-rendering:auto;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}\n`;
 output=base+output;
}
// Font nguồn trùng tên họ với @fontsource của app → trình duyệt trộn file. Đổi tên họ nguồn thành "<tên> Ref".
const unescapeIdent=v=>v.replace(/\\(.)/g,'$1'); // CSS nguồn viết "Baloo\ 2"
const families=[...new Set([...fontRules].map(r=>(r.match(/font-family:\s*["']?([^;"'}]+?)["']?\s*[;}]/)||[])[1]).filter(Boolean).map(unescapeIdent))].sort((a,b)=>b.length-a.length);
const renameList=v=>v.split(',').map(t=>{const name=unescapeIdent(t.trim().replace(/^["']|["']$/g,''));return families.includes(name)?`"${name} Ref"`:t}).join(',');
let fontCss=[...fontRules].join('\n').replace(/font-family:\s*([^;}]+)/g,(all,v)=>`font-family:${renameList(v)}`);
let ruleCss=output.replace(/(font-family:|--[\w-]+:)([^;}]+)/g,(all,prop,v)=>prop+(prop==='font-family:'||/["']/.test(v)?renameList(v):v));
writeReferenceTemplates(data,fontCss+'\n'+ruleCss);
