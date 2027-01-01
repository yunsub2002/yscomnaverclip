# -*- coding: utf-8 -*-
"""Pages 사이트 묶기: 저장소 파일 + 최근 트렌드 클립(릴리스에서 받아 옴) → _site/
feeds/trend/index.json = [{date, made, clips:[{..., src, poster_src}]}] (최근 3일)"""
import json, os, shutil, subprocess, sys
from pathlib import Path
REPO = os.environ['GITHUB_REPOSITORY']; SITE = Path('_site'); KEEP = 3
if SITE.exists(): shutil.rmtree(SITE)
shutil.copytree('.', SITE, ignore=shutil.ignore_patterns('.git', '.github', '_site', 'out', 'trendbot', '*.bat', 'Claude outputs'))
rels = json.loads(subprocess.run(['gh', 'release', 'list', '--repo', REPO, '--limit', '30', '--json', 'tagName'], capture_output=True, text=True, check=True).stdout)
alltags = sorted([r['tagName'] for r in rels if r['tagName'].startswith('trend-')], reverse=True)
for old in alltags[14:]: subprocess.run(['gh', 'release', 'delete', old, '--repo', REPO, '--yes', '--cleanup-tag'])
tags = sorted([r['tagName'] for r in rels if r['tagName'].startswith('trend-')], reverse=True)[:KEEP]
days = []
for tag in tags:
    d = SITE / 'feeds' / 'trend' / tag[6:]; d.mkdir(parents=True, exist_ok=True)
    subprocess.run(['gh', 'release', 'download', tag, '--repo', REPO, '--dir', str(d), '--clobber'], check=True)
    cj = d / 'clips.json'
    if not cj.exists(): continue
    j = json.loads(cj.read_text(encoding='utf-8'))
    for c in j['clips']: c['src'] = f'feeds/trend/{tag[6:]}/{c["file"]}'; c['poster_src'] = f'feeds/trend/{tag[6:]}/{c["poster"]}'
    for c in j.get('cards', []):   # 📰 카드뉴스 영상 + 사진 8장
        c['src'] = f'feeds/trend/{tag[6:]}/{c["file"]}'; c['img_src'] = [f'feeds/trend/{tag[6:]}/{x}' for x in c['images']]
    days.append(j)
(SITE / 'feeds' / 'trend').mkdir(parents=True, exist_ok=True)
(SITE / 'feeds' / 'trend' / 'index.json').write_text(json.dumps(days, ensure_ascii=False), encoding='utf-8')
(SITE / '.nojekyll').write_text('')
print('site ok, trend days:', [x['date'] for x in days])
