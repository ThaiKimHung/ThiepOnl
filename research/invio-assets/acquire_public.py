#!/usr/bin/env python3
"""Lưu tài nguyên được tham chiếu công khai; không gọi API/tài khoản riêng."""
from __future__ import annotations

import ast
import concurrent.futures
import hashlib
import html
import json
import mimetypes
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ORIGIN = 'https://invio.click'
HEADERS = {'User-Agent': 'Mozilla/5.0', 'Referer': ORIGIN + '/'}
HOSTS = {'invio.click', 'fonts.googleapis.com', 'fonts.gstatic.com'}
PREFIXES = ('/_next/static/', '/tpl/', '/templates/', '/demo/', '/music/', '/slideshow/', '/led/')
EXTS = {'.js', '.css', '.json', '.webp', '.png', '.jpg', '.jpeg', '.svg', '.gif', '.ico', '.avif', '.mp4', '.webm', '.mp3', '.m4a', '.ogg', '.wav', '.woff', '.woff2', '.ttf', '.otf', '.html'}
PAGES = {ORIGIN + '/', ORIGIN + '/mau', ORIGIN + '/trinh-chieu', ORIGIN + '/man-hinh-led'}
catalog = json.loads((ROOT / 'catalog.json').read_text())
PAGES.update(p[k] for p in catalog['templates'] for k in ('detailUrl', 'previewUrl'))
PAGES.update(p['url'] for p in catalog['led']['pages'])
ASSET_LIMIT = 2500
TOTAL_LIMIT = 600 * 1024 * 1024
FILE_LIMIT = 64 * 1024 * 1024


def normalize(raw: str, base: str) -> str | None:
    raw = html.unescape(raw.strip().strip('"\''))
    if not raw or any(x in raw for x in ('${', '{', '}', 'blob:', 'data:', 'javascript:')):
        return None
    u = urllib.parse.urlsplit(urllib.parse.urljoin(base, raw))
    if u.scheme not in ('https', 'http') or u.hostname not in HOSTS:
        return None
    url = urllib.parse.urlunsplit(('https', u.netloc, u.path, u.query, ''))
    if url in PAGES:
        return url
    if u.hostname == 'fonts.googleapis.com' and u.path in ('/css', '/css2'):
        return url
    if u.hostname == 'fonts.gstatic.com':
        return url if Path(u.path).suffix.lower() in EXTS else None
    if not u.path.startswith(PREFIXES) or Path(u.path).suffix.lower() not in EXTS:
        return None
    return url


class References(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.urls: set[str] = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ('src', 'poster'):
            if attrs.get(key):
                self.urls.add(attrs[key])
        if tag == 'link' and attrs.get('href'):
            self.urls.add(attrs['href'])
        if attrs.get('srcset'):
            self.urls.update(x.strip().split(' ')[0] for x in attrs['srcset'].split(','))


def discover(text: str, url: str, content_type: str) -> set[str]:
    refs: set[str] = set()
    if 'html' in content_type:
        parser = References()
        parser.feed(text)
        refs.update(parser.urls)
    clean = html.unescape(text.replace('\\/', '/').replace('\\u0026', '&').replace('\\"', '"'))
    # URL literal trong HTML, RSC, CSS và bundle JS. Không thực thi mã nguồn tải về.
    refs.update(re.findall(r'''["'`]((?:https?://|/|\./|\.\./)[^\s"'`<>\\]{1,700})["'`]''', clean))
    refs.update(re.findall(r'''url\(\s*["']?([^\s)"']+)["']?\s*\)''', clean))
    # Các URL nằm trong chuỗi JSON đã escape nhiều lớp.
    refs.update(re.findall(r'''(?:https://invio\.click)?/(?:_next/static|tpl|templates|demo|music|slideshow|led)/[^\s"'`<>\\(){}]+\.(?:webp|png|jpg|jpeg|svg|avif|mp4|webm|mp3|m4a|ogg|wav|css|js|json|woff2?|ttf|otf)(?:\?[^\s"'`<>\\(){}]*)?''', clean))
    # Manifest ảnh công khai là JSON.parse(<string literal>); URL được helper nguồn
    # ghép từ slug / cover hoặc group/name / ext / version. Chỉ giải mã literal.
    if 'javascript' in content_type or url.endswith('.js'):
        for match in re.finditer(r'''JSON\.parse\(('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")\)''', text):
            try:
                data = json.loads(ast.literal_eval(match.group(1)))
            except (ValueError, SyntaxError, TypeError):
                continue
            if not isinstance(data, dict):
                continue
            for slug, entry in data.items():
                if not isinstance(entry, dict) or not isinstance(entry.get('cover'), dict):
                    continue
                cover = entry['cover']
                if all(k in cover for k in ('w', 'h', 'v')):
                    refs.add(f'/tpl/{slug}/cover.webp?v={cover["v"]}')
                for group in ('decor', 'demo'):
                    for name, meta in entry.get(group, {}).items():
                        if isinstance(meta, dict) and 'v' in meta:
                            refs.add(f'/tpl/{slug}/{group}/{name}.{meta.get("ext", "webp")}?v={meta["v"]}')
    # Tên chunk được công bố trong runtime webpack, ghép theo công thức runtime.
    if '/webpack-' in url and '.u=' in text:
        js_part = text.split('.u=', 1)[1].split('.miniCssF=', 1)[0]
        aliases = dict(re.findall(r'''(?:[,{])\s*(\d+)\s*:\s*"([a-f0-9]{8})"''', js_part))
        for chunk, digest in re.findall(r'''(?:[,{])\s*(\d+)\s*:\s*"([a-f0-9]{16})"''', js_part):
            refs.add(f'/_next/static/chunks/{aliases.get(chunk, chunk)}.{digest}.js')
        for name in re.findall(r'''"static/chunks/([^"/]+\.js)"''', js_part):
            refs.add('/_next/static/chunks/' + name)
        if '.miniCssF=' in text:
            css_part = text.split('.miniCssF=', 1)[1].split('.g=', 1)[0]
            for digest in re.findall(r'''\d+\s*:\s*"([a-f0-9]{16})"''', css_part):
                refs.add(f'/_next/static/css/{digest}.css')
    return {u for raw in refs if (u := normalize(raw, url)) is not None}


def file_for(url: str, content_type: str = '') -> Path:
    u = urllib.parse.urlsplit(url)
    p = Path('files') / u.hostname / urllib.parse.unquote(u.path).lstrip('/')
    if url in PAGES and not Path(u.path).suffix:
        p /= 'index.html'
    if u.query:
        p = p.with_name(p.stem + '__' + hashlib.sha256(u.query.encode()).hexdigest()[:8] + p.suffix)
    if not p.suffix:
        p = p.with_name(p.name + ('.css' if 'css' in content_type or u.hostname == 'fonts.googleapis.com' else '.bin'))
    out = ROOT / p
    if not out.resolve().is_relative_to(ROOT):
        raise ValueError('Đường dẫn không hợp lệ')
    return out


def kind_for(url: str, content_type: str) -> str:
    suffix = Path(urllib.parse.urlsplit(url).path).suffix.lower()
    if 'html' in content_type: return 'html'
    if suffix == '.js': return 'script'
    if suffix == '.css' or 'text/css' in content_type: return 'stylesheet'
    if suffix in ('.mp3', '.m4a', '.ogg', '.wav'): return 'audio'
    if suffix in ('.mp4', '.webm'): return 'video'
    if suffix in ('.woff', '.woff2', '.ttf', '.otf'): return 'font'
    if content_type.startswith('image/') or suffix in ('.webp', '.png', '.jpg', '.jpeg', '.svg', '.gif', '.ico', '.avif'): return 'image'
    if suffix == '.json': return 'data'
    return 'other'


def validate_content(url: str, content_type: str, data: bytes) -> str:
    suffix = Path(urllib.parse.urlsplit(url).path).suffix.lower()
    prefix = data[:200].lower().lstrip(b' \r\n\t\xef\xbb\xbf')
    is_html = 'html' in content_type.lower() or prefix.startswith((b'<!doctype html', b'<html'))
    if suffix in EXTS - {'.html'} and is_html:
        raise ValueError('Phản hồi HTML thay cho file tài nguyên')
    return kind_for(url, content_type)


def fetch(url: str, parents: list[str], previous: dict | None):
    try:
        if previous and (ROOT / previous['file']).is_file():
            data = (ROOT / previous['file']).read_bytes()
            content_type = previous.get('contentType') or mimetypes.guess_type(url)[0] or ''
            path = ROOT / previous['file']
            status = previous.get('status', 200)
        else:
            request = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(request, timeout=40) as response:
                if urllib.parse.urlsplit(response.url).hostname not in HOSTS:
                    raise ValueError('Chuyển hướng ra ngoài phạm vi')
                status = response.status
                content_type = response.headers.get('Content-Type', '').split(';')[0]
                expected = response.headers.get('Content-Length')
                if expected and int(expected) > FILE_LIMIT: raise ValueError('Vượt giới hạn 64 MiB/file')
                data = response.read(FILE_LIMIT + 1)
                if len(data) > FILE_LIMIT: raise ValueError('Vượt giới hạn 64 MiB/file')
                if expected and len(data) != int(expected): raise ValueError('File chưa tải hết')
            path = file_for(url, content_type)
            validate_content(url, content_type, data)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        kind = validate_content(url, content_type, data)
        record = {'url': url, 'file': str(path.relative_to(ROOT)), 'kind': kind, 'contentType': content_type,
                  'status': status, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
                  'provenance': 'public HTTP reference; browser user-agent; no credentials', 'referencedBy': parents,
                  'reusePermission': 'not_verified'}
        children = discover(data.decode('utf-8', errors='replace'), url, content_type) if kind in ('html', 'script', 'stylesheet', 'data') else set()
        return record, children, None
    except Exception as exc:
        return None, set(), {'url': url, 'referencedBy': parents, 'httpStatus': exc.code if isinstance(exc, urllib.error.HTTPError) else None,
                             'errorType': type(exc).__name__, 'error': str(exc)}


def run():
    original = json.loads((ROOT / 'manifest.json').read_text())
    records = {a['url']: a for a in original['downloadedAssets']}
    # Chạy lại an toàn: giữ các file đã lưu và chỉ tải các URL chưa có.
    pending = {u: {'seed'} for u in PAGES}
    pending[ORIGIN + '/led/led-config.js'] = {'catalog.json'}
    for u in catalog['slideshow']['musicUrls']: pending[u] = {'catalog.json'}
    reference_data = ROOT / 'reference-data.json'
    if reference_data.exists():
        data = json.loads(reference_data.read_text())
        for background in data.get('slideshow', {}).get('backgrounds', {}).get('items', []):
            for key in ('videoFile', 'posterFile', 'thumbnailFile'):
                if (u := normalize(background.get(key, ''), ORIGIN)):
                    pending.setdefault(u, set()).add('reference-data.json: source URL constructor')
    for a in original.get('failedAssets', []):
        if normalize(a['url'], ORIGIN): pending[a['url']] = {'previous failed asset'}
    attempted: set[str] = set()
    failures: dict[str, dict] = {}
    rounds = 0
    while pending:
        rounds += 1
        batch = [(u, sorted(parents)) for u, parents in pending.items() if u not in attempted]
        pending = {}
        if not batch: break
        if len(attempted) + len(batch) > ASSET_LIMIT: raise RuntimeError('Vượt giới hạn URL; xem manifest trước khi tải thêm')
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
            futures = {pool.submit(fetch, u, parents, records.get(u)): u for u, parents in batch}
            for future in concurrent.futures.as_completed(futures):
                u = futures[future]; attempted.add(u)
                record, children, failure = future.result()
                if failure:
                    failures[u] = failure
                else:
                    records[u] = record; failures.pop(u, None)
                    for child in children:
                        if child not in attempted: pending.setdefault(child, set()).add(u)
        total = sum(a['bytes'] for a in records.values())
        output = {**original, 'updatedDate': '2026-12-02', 'downloadedAssets': sorted(records.values(), key=lambda a: a['url']),
                  'failedAssets': list(failures.values()), 'acquisition': {'method': 'public referenced URLs only, no login/API',
                  'seedPages': sorted(PAGES), 'attemptedUrls': len(attempted), 'rounds': rounds,
                  'byteLimit': TOTAL_LIMIT, 'remainingQueue': sorted(pending)}}
        (ROOT / 'manifest.json').write_text(json.dumps(output, ensure_ascii=False, indent=2))
        print(json.dumps({'round': rounds, 'attempted': len(attempted), 'saved': len(records), 'pending': len(pending), 'failed': len(failures),
                          'MiB': round(total / 1024**2, 2), 'kinds': dict(Counter(a['kind'] for a in records.values()))}), flush=True)
        if total > TOTAL_LIMIT: raise RuntimeError('Vượt giới hạn tổng 600 MiB')
    print('DONE', flush=True)


if __name__ == '__main__':
    run()
