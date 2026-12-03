#!/usr/bin/env python3
"""Kiểm tra file, media và độ khép kín của đồ thị tham chiếu công khai."""
import concurrent.futures
import hashlib
import json
import subprocess
import urllib.parse
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

from acquire_public import ROOT, PAGES, discover, normalize, validate_content

CONFIRMED_MISSING = {
    f'https://invio.click/templates/{slug}/gate.webp'
    for slug in ('hoang-gia', 'sao-bang', 'song-hy-kim', 'tinh-khoi')
}


def decode(a):
    cmd = ['ffmpeg', '-nostdin', '-v', 'error', '-i', str(ROOT / a['file'])]
    if a['kind'] == 'image': cmd += ['-frames:v', '1']
    cmd += ['-f', 'null', '-']
    result = subprocess.run(cmd, capture_output=True, text=True)
    probe = None
    if a['kind'] in ('video', 'audio'):
        p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_name,codec_type,width,height', '-of', 'json', str(ROOT / a['file'])], capture_output=True, text=True)
        probe = json.loads(p.stdout) if p.returncode == 0 else {'error': p.stderr}
    return {'file': a['file'], 'url': a['url'], 'kind': a['kind'], 'exitCode': result.returncode, 'error': result.stderr.strip(), 'media': probe}


def main():
    m = json.loads((ROOT / 'manifest.json').read_text())
    records = m['downloadedAssets']
    by_url = {a['url']: a for a in records}
    known_failed = {a['url'] for a in m['failedAssets'] if a['url'] in CONFIRMED_MISSING and a.get('httpStatus') == 404}
    unexpected_failures = [a for a in m['failedAssets'] if a['url'] not in known_failed]
    errors = []
    references = set()
    direct_by_page = {}
    for a in records:
        p = ROOT / a['file']
        if not p.is_file():
            errors.append({'file': a['file'], 'error': 'missing local file'})
            continue
        data = p.read_bytes()
        if hashlib.sha256(data).hexdigest() != a['sha256'] or len(data) != a['bytes']:
            errors.append({'file': a['file'], 'error': 'checksum/length mismatch'})
        try:
            actual_kind = validate_content(a['url'], a.get('contentType') or '', data)
            if actual_kind != a['kind']:
                errors.append({'file': a['file'], 'error': f'kind mismatch: {a["kind"]} vs {actual_kind}'})
        except ValueError as exc:
            errors.append({'file': a['file'], 'error': str(exc)})
        if a['kind'] == 'image' and p.suffix == '.svg':
            try: ET.fromstring(data)
            except ET.ParseError as exc: errors.append({'file': a['file'], 'error': str(exc)})
        if a['kind'] == 'font' and data[:4] not in (b'wOF2', b'wOFF', b'OTTO', b'\x00\x01\x00\x00', b'ttcf'):
            errors.append({'file': a['file'], 'error': 'unexpected font signature'})
        if a['kind'] in ('html', 'script', 'stylesheet', 'data'):
            refs = discover(data.decode('utf-8', errors='replace'), a['url'], a.get('contentType') or '')
            references.update(refs)
            if a['kind'] == 'html': direct_by_page[a['url']] = sorted(refs)
    # Bao gồm URL ghép động đã được extractor xác định từ công thức nguồn.
    derived = set()
    index_file = ROOT / 'template-asset-index.json'
    if index_file.exists():
        for items in json.loads(index_file.read_text())['templates'].values():
            derived.update(x['url'] for x in items)
    reference_file = ROOT / 'reference-data.json'
    if reference_file.exists():
        for bg in json.loads(reference_file.read_text()).get('slideshow', {}).get('backgrounds', {}).get('items', []):
            for key in ('videoFile', 'posterFile', 'thumbnailFile'):
                if (url := normalize(bg.get(key, ''), 'https://invio.click/')):
                    derived.add(url)
    references.update(derived)
    missing = sorted(references - set(by_url) - known_failed)
    media = [a for a in records if a['kind'] in ('video', 'audio') or (a['kind'] == 'image' and not a['file'].endswith('.svg'))]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        checks = list(pool.map(decode, media))
    bad_media = [a for a in checks if a['exitCode'] or a['error']]
    coverage = {'definition': 'All statically referenced resources from the captured public seed pages and JS/CSS graph; excludes account APIs, dynamic arbitrary user content and unobserved authenticated UI.',
                'seedPages': len(PAGES), 'savedSeedPages': len(PAGES & set(by_url)),
                'referencedResources': len(references), 'sourceDerivedResources': len(derived), 'unresolvedReferences': missing,
                'unexpectedDownloadFailures': unexpected_failures,
                'knownSource404': sorted(known_failed), 'directReferencesByHtml': direct_by_page}
    verification = {'capturedDate': '2026-12-02', 'files': len(records), 'kinds': dict(Counter(a['kind'] for a in records)),
                    'bytes': sum(a['bytes'] for a in records), 'uniqueContent': len({a['sha256'] for a in records}),
                    'checksumsChecked': len(records), 'assetProblems': errors, 'mediaDecodeChecks': checks,
                    'mediaFailures': bad_media, 'unresolvedReferences': missing,
                    'seedPageCoverage': f"{coverage['savedSeedPages']}/{coverage['seedPages']}",
                    'knownSource404': sorted(known_failed),
                    'unexpectedDownloadFailures': unexpected_failures,
                    'pass': not errors and not bad_media and not missing and not unexpected_failures and coverage['savedSeedPages'] == coverage['seedPages']}
    (ROOT / 'coverage.json').write_text(json.dumps(coverage, ensure_ascii=False, indent=2))
    (ROOT / 'verification.json').write_text(json.dumps(verification, ensure_ascii=False, indent=2))
    print(json.dumps({k: v for k, v in verification.items() if k not in ('mediaDecodeChecks',)}, ensure_ascii=False, indent=2))
    if not verification['pass']: raise SystemExit(1)


if __name__ == '__main__': main()
