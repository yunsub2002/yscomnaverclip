# -*- coding: utf-8 -*-
"""오늘의 트렌드 클립 — Google Trends(한국) 급상승 검색어로 'AI 현장 리포트' 세로 숏폼(9:16)을 매일 자동 제작
- 사진은 쓰지 않음(언론사 사진 저작권·실존 인물 초상 문제) → 속보 화면풍 모션그래픽 + AI 음성
- 사망·사고·범죄·정치 키워드가 들어간 주제는 건너뜀 (자동 요약이 상처가 되거나 한쪽으로 치우칠 수 있어서)
- 결과: out/<날짜>/clip01.mp4 … + poster + clips.json  (워크플로가 GitHub 릴리스에 올리고 feeds/trend/index.json 갱신)
사용: python trendbot/make_trend_clips.py [개수=3] [출력폴더=out]
"""
import asyncio, html, json, math, os, random, re, subprocess, sys, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

N = int(sys.argv[1]) if len(sys.argv) > 1 else 3
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else 'out')
KST = timezone(timedelta(hours=9)); NOW = datetime.now(KST); DAY = NOW.strftime('%Y-%m-%d')
W, H, FPS = 1080, 1920, 30
VOICE = os.environ.get('TREND_VOICE', 'ko-KR-SunHiNeural')
RSS = 'https://trends.google.com/trending/rss?geo=KR'
NS = {'ht': 'https://trends.google.com/trending/rss'}
SKIP = re.compile(r'사망|숨져|숨진|숨졌|별세|부고|참사|사고|살해|살인|성폭|성범죄|자살|극단적|추락|화재|폭행|실종|학대|마약|흉기|테러|전쟁|공습|'
                  r'(?i:\bkill|\bdead\b|\bdeath|\bdies\b|\bcrash|\bshoot|\bmurder)|대통령|국회|선거|탄핵|여당|야당|국민의힘|민주당|정당|의원|검찰|구속|기소|재판')


def font(size, bold=True):
    for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc' if bold else '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
              '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc']:
        if os.path.exists(p): return ImageFont.truetype(p, size, index=1)   # index 1 = KR
    raise SystemExit('Noto Sans CJK 글꼴이 없습니다 (apt install fonts-noto-cjk)')


def clean(t):
    t = html.unescape(t or '')
    t = re.sub(r'\[[^\]]*\]|\([^)]*\)|【[^】]*】', '', t)
    t = re.split(r'\s[|>]\s|\s-\s', t)[0]
    t = re.sub(r'["“”‘’\']', '', t); t = re.sub(r'\s+', ' ', t).strip(' …·-')
    return t


def fetch_trends():
    req = urllib.request.Request(RSS, headers={'User-Agent': 'Mozilla/5.0'})
    root = ET.fromstring(urllib.request.urlopen(req, timeout=20).read())
    items = []
    for it in root.iter('item'):
        kw = (it.findtext('title') or '').strip()
        tr = (it.findtext('ht:approx_traffic', namespaces=NS) or '0').strip()
        news = [dict(title=clean(n.findtext('ht:news_item_title', namespaces=NS)), source=(n.findtext('ht:news_item_source', namespaces=NS) or '').strip(),
                     url=(n.findtext('ht:news_item_url', namespaces=NS) or '').strip()) for n in it.findall('ht:news_item', NS)]
        news = [n for n in news if len(n['title']) >= 12 and n['source'] and re.search(r'[가-힣]{3}', n['title'])]   # 한국어 기사만
        tv = int(re.sub(r'\D', '', tr) or 0)
        blob = kw + ' ' + ' '.join(n.findtext('ht:news_item_title', namespaces=NS) or '' for n in it.findall('ht:news_item', NS))
        if not news or SKIP.search(blob): continue
        items.append(dict(kw=kw, traffic=ktraffic(tr), tv=tv, news=news[:3]))
    items.sort(key=lambda x: -x['tv'])
    return items


async def _tts(text, path, rate='+6%'):
    try:
        import certifi
        ca = Path.home() / '.ccr/ca-bundle.crt'
        if ca.exists(): certifi.where = lambda: str(ca)
    except Exception: pass
    import edge_tts
    com = edge_tts.Communicate(text, VOICE, rate=rate, pitch='+0Hz')
    with open(path, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio': f.write(ch['data'])


def tts(text, path):
    asyncio.run(_tts(text, str(path)))
    a = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 's16le', '-ac', '1', '-ar', '44100', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(a, np.int16).astype(np.float32) / 32768


def bgm(n, seed=1):   # 긴장감 있는 뉴스 베드 (직접 합성)
    t = np.arange(n) / 44100; rg = np.random.default_rng(seed)
    pad = sum(np.sin(2 * np.pi * f * t + rg.uniform(0, 6)) * a for f, a in ((55, .5), (82.4, .3), (110, .25), (164.8, .12)))
    pad *= .6 + .4 * np.sin(2 * np.pi * .25 * t)
    beat = np.zeros(n); step = int(44100 * .5)
    for i in range(0, n, step):
        L_ = min(4000, n - i); env = np.exp(-np.arange(L_) / 600); beat[i:i + L_] += np.sin(2 * np.pi * 60 * np.arange(L_) / 44100) * env * (1 if (i // step) % 2 == 0 else .5)
    tick = np.zeros(n)
    for i in range(0, n, step // 2): L_ = min(300, n - i); tick[i:i + L_] += rg.standard_normal(L_) * np.exp(-np.arange(L_) / 60) * .15
    return (pad * .05 + beat * .09 + tick * .05)


def wrap(d, text, f, maxw):
    lines, cur = [], ''
    for ch in text:
        if d.textlength(cur + ch, font=f) > maxw and cur:
            sp = cur.rfind(' ')
            if sp > len(cur) * .5: lines.append(cur[:sp]); cur = cur[sp + 1:] + ch
            else: lines.append(cur); cur = ch
        else: cur += ch
    if cur: lines.append(cur)
    return lines


def otext(d, xy, s, f, fill, anchor='la', ow=0, oc=(0, 0, 0)):
    d.text(xy, s, font=f, fill=fill, anchor=anchor, stroke_width=ow, stroke_fill=oc)


FONTS = {}


def F(size, bold=True):
    k = (size, bold)
    if k not in FONTS: FONTS[k] = font(size, bold)
    return FONTS[k]


PALS = [((120, 10, 30), (20, 4, 30)), ((10, 40, 120), (4, 8, 30)), ((90, 20, 120), (10, 4, 30)), ((0, 90, 90), (2, 14, 24)),
        ((150, 70, 0), (24, 8, 4)), ((20, 20, 30), (0, 0, 0))]
GRAD = {}


def grad(i):
    if i not in GRAD:
        a, b = PALS[i % len(PALS)]; y = np.linspace(0, 1, H)[:, None, None]
        x = np.linspace(-1, 1, W)[None, :, None]; r = np.clip(np.sqrt(x ** 2 + ((y - .4) * 1.6) ** 2), 0, 1)
        g = np.array(a)[None, None] * (1 - r) + np.array(b)[None, None] * r
        GRAD[i] = Image.fromarray(g.astype(np.uint8), 'RGB')
    return GRAD[i].copy()


def ease(x): x = max(0, min(1, x)); return 1 - (1 - x) ** 3


def pop(p, d=.35): # 0→1 with overshoot
    if p <= 0: return 0
    if p >= d: return 1
    x = p / d; return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2 if x > .2 else x * 5 * .9


def ctext(d, cx, cy, s, f, fill, ow=8, scale=1.0, img=None):
    if abs(scale - 1) < .02 or img is None: otext(d, (cx, cy), s, f, fill, 'mm', ow); return
    fs = max(8, int(f.size * scale)); otext(d, (cx, cy), s, F(fs), fill, 'mm', max(1, int(ow * scale)))


def deco(d, t, kind, seed):
    rg = random.Random(seed)
    if kind == 'rays':
        for k in range(18):
            a = k / 18 * 2 * math.pi + t * .4; a2 = a + .09
            d.polygon([(W / 2, 760), (W / 2 + math.cos(a) * 1600, 760 + math.sin(a) * 1600), (W / 2 + math.cos(a2) * 1600, 760 + math.sin(a2) * 1600)], fill=(255, 255, 255, 14))
    elif kind == 'stripes':
        off = (t * 120) % 160
        for k in range(-4, 20): x = k * 160 + off; d.polygon([(x, 0), (x + 60, 0), (x + 60 - 700, H), (x - 700, H)], fill=(255, 255, 255, 10))
    elif kind == 'particles':
        for k in range(46):
            x = (rg.uniform(0, W) + t * rg.uniform(-30, 30)) % W; y = (rg.uniform(0, H) - t * rg.uniform(40, 160)) % H; r = rg.uniform(2, 7)
            d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rg.randint(30, 110)))
    elif kind == 'grid':
        off = (t * 60) % 80
        for x in range(0, W + 80, 80): d.line([(x - off, 0), (x - off, H)], fill=(255, 255, 255, 18))
        for y in range(0, H + 80, 80): d.line([(0, y + off), (W, y + off)], fill=(255, 255, 255, 18))


WMC = {}


def keywords(it):
    stop = set('있다 했다 것으로 이유 공개 결국 위해 대한 이번 오늘 지난 관련 지금 정말 진짜 모두 이후 통해 함께 하는 했던 되는 보도'.split())
    cnt = {}
    for n in it['news']:
        for w in re.split(r'[\s,.…·!?"\'“”‘’/~:;]+', n['title']):
            w = re.sub(r'(은|는|이|가|을|를|의|에|에서|와|과|도|로|으로|까지|만|께|에게|이다|했다|한다)$', '', w)
            if 2 <= len(w) <= 8 and w not in stop and w != it['kw'] and it['kw'] not in w and not re.fullmatch(r'[\d.,%]+', w) and not re.search(r'(니|다|고|서|며|던|까|요|죠|게|면|지|는데|어|아)$', w): cnt[w] = cnt.get(w, 0) + 1
    return [w for w, _ in sorted(cnt.items(), key=lambda x: (-x[1], -len(x[0])))][:5]


def draw_scene(sc, p, it, rank):
    """한 장면의 한 프레임 (p = 장면 안 경과 초)"""
    k = sc['kind']; img = grad(sc['pal']); d = ImageDraw.Draw(img, 'RGBA'); deco(d, p + sc['s'], sc['deco'], sc['pal'])
    key = it['kw']
    if WMC.get('k') != key:
        m = Image.new('L', (W + 1800, H), 0); dm = ImageDraw.Draw(m); wm = (key + '   ') * 12
        for r in range(9): dm.text((-(r % 2) * 450 - r * 60, 140 + r * 230), wm, font=F(150), fill=16, anchor='lm')
        WMC.update(k=key, m=m)
    off = int((p * 90) % 900); img.paste((255, 255, 255), (0, 0), WMC['m'].crop((900 - off, 0, 900 - off + W, H)))
    for r in range(3):   # 빛 번짐
        cx_ = (W * (.2 + .3 * r) + p * 40 * (1 if r % 2 else -1)) % W; cy_ = 500 + r * 420 + math.sin(p + r) * 60
        for rr, al in ((260, 10), (160, 16), (80, 24)): d.ellipse([cx_ - rr, cy_ - rr, cx_ + rr, cy_ + rr], fill=(255, 200, 150, al))
    if k == 'hook':
        bw_ = int(14 + 10 * (.5 + .5 * math.sin(p * 12))); d.rectangle([0, 0, W, H], outline=(230, 30, 45, 255), width=bw_)
        tp = Image.new('RGBA', (W * 2, 110), (255, 210, 0, 235)); dt = ImageDraw.Draw(tp); oo = (p * 300) % 700
        for q in range(-1, 6): otext(dt, (q * 700 - oo, 55), 'BREAKING · 검색 급상승 ·', F(56), (20, 20, 20), 'lm')
        tp = tp.rotate(-8, expand=True); img.paste(tp, (-W // 2, 1180), tp)
        if p < .25: d.rectangle([0, 0, W, H], fill=(255, 255, 255, int(255 * (1 - p / .25))))
        s1 = pop(p, .4); ctext(d, W / 2, 620, '지금 검색 급상승', F(int(96 * max(.05, s1))), (255, 220, 90), 8)
        s2 = pop(p - .35, .45); sh = (math.sin(p * 60) * 10 * max(0, 1 - (p - .35) / .5)) if p > .35 else 0
        lines = wrap(d, it['kw'], F(190), W - 100)[:2]
        for li, ln in enumerate(lines):
            if s2 > 0: ctext(d, W / 2 + sh, 870 + li * 210, ln, F(max(10, int(190 * s2))), (255, 255, 255), 14)
        rk = pop(p - .15, .35)
        if rk > 0:
            d.ellipse([W / 2 - 120 * rk, 300 - 120 * rk, W / 2 + 120 * rk, 300 + 120 * rk], fill=(230, 30, 45, 255)); ctext(d, W / 2, 300, f'{rank}위', F(max(10, int(96 * rk))), (255, 255, 255), 0)
    elif k == 'count':
        v = it['tv'] * ease(p / 1.6); s = f'{int(v):,}+'
        otext(d, (W / 2, 420), '검색량', F(70), (255, 220, 120), 'mm', 6); ctext(d, W / 2, 600, s, F(170), (255, 255, 255), 12)
        pts = []; n_ = 40; prog = ease(p / 2.0)
        for i in range(int(n_ * prog) + 1):
            x = 90 + (W - 180) * i / n_; y = 1180 - (i / n_) ** 2.2 * 360 + math.sin(i * 1.7) * 18; pts.append((x, y))
        if len(pts) > 1:
            d.line(pts, fill=(255, 80, 80, 90), width=28); d.line(pts, fill=(255, 120, 110, 255), width=10)
            x, y = pts[-1]; d.ellipse([x - 22, y - 22, x + 22, y + 22], fill=(255, 255, 255, 255))
        for i in range(6):
            yy = 1300 - ((p * 260 + i * 120) % 700); xx = 150 + i * 160
            d.polygon([(xx, yy - 30), (xx - 26, yy + 6), (xx + 26, yy + 6)], fill=(255, 90, 90, 200)); d.rectangle([xx - 9, yy + 6, xx + 9, yy + 40], fill=(255, 90, 90, 200))
        otext(d, (W / 2, 1300), '↑ 급상승', F(60), (255, 140, 120), 'mm', 6)
    elif k == 'news':
        n = it['news'][sc['ni']]
        otext(d, (80, 330), f'NEWS {sc["ni"] + 1}/{min(3, len(it["news"]))}', F(44), (255, 255, 255, 180), 'lm', 4)
        sb = ease(p / .35); bw = d.textlength(n['source'], font=F(64)) + 70
        d.rounded_rectangle([80 - (1 - sb) * 500, 380, 80 - (1 - sb) * 500 + bw, 480], 22, fill=(230, 30, 45, 255)); otext(d, (115 - (1 - sb) * 500, 430), n['source'], F(64), (255, 255, 255), 'lm')
        otext(d, (70, 640), '“', F(240), (255, 255, 255, 70), 'ls')
        words = n['title'].split(' '); lines, cur = [], []
        for w_ in words:
            if d.textlength(' '.join(cur + [w_]), font=F(82)) > W - 180 and cur: lines.append(cur); cur = [w_]
            else: cur.append(w_)
        if cur: lines.append(cur)
        dur_w = max(.6, sc['e'] - sc['s'] - 1.2); per = dur_w / max(1, len(words)); wi = 0
        for li, ln in enumerate(lines[:5]):
            x = 90
            for w_ in ln:
                q = pop(p - .3 - wi * per, .25); wi += 1
                if q > 0:
                    fs = max(10, int(82 * q)); otext(d, (x, 720 + li * 112), w_, F(fs), (255, 255, 255) if li % 2 == 0 else (255, 225, 120), 'lm', 6)
                x += d.textlength(w_ + ' ', font=F(82))
    elif k == 'words':
        ws = sc['words']; otext(d, (W / 2, 380), '핵심 키워드', F(76), (255, 220, 120), 'mm', 6)
        cols = [(255, 90, 90), (90, 200, 255), (255, 210, 80), (150, 255, 150), (230, 140, 255)]
        posl = [(300, 650), (760, 800), (360, 980), (740, 1150), (420, 1300)]
        for i, w_ in enumerate(ws):
            q = pop(p - .2 - i * .45, .35)
            if q <= 0: continue
            x, y = posl[i]; y += math.sin(p * 2 + i) * 14; fs = max(10, int((96 - i * 8) * q)); tw = d.textlength(w_, font=F(fs))
            d.rounded_rectangle([x - tw / 2 - 40, y - fs * .75, x + tw / 2 + 40, y + fs * .75], int(fs * .7), fill=cols[i % 5] + (230,))
            otext(d, (x, y), w_, F(fs), (20, 20, 30), 'mm')
    elif k == 'rank':
        otext(d, (W / 2, 360), '함께 뜨는 검색어', F(76), (255, 220, 120), 'mm', 6)
        for i, (kw2, tr2, rk2) in enumerate(sc['others']):
            q = ease((p - .2 - i * .3) / .35); y = 520 + i * 200; x0 = 70 + (1 - q) * W
            d.rounded_rectangle([x0, y, x0 + W - 140, y + 160], 30, fill=(255, 255, 255, 30), outline=(255, 255, 255, 80), width=3)
            d.ellipse([x0 + 30, y + 30, x0 + 130, y + 130], fill=(230, 30, 45, 255)); otext(d, (x0 + 80, y + 80), str(rk2), F(56), (255, 255, 255), 'mm')
            otext(d, (x0 + 170, y + 80), kw2[:12], F(64), (255, 255, 255), 'lm', 5); otext(d, (x0 + W - 180, y + 80), tr2, F(46), (255, 220, 120), 'rm', 4)
    elif k == 'cta':
        b = 1 + .08 * math.sin(p * 6); cx, cy = W / 2, 620
        d.ellipse([cx - 170 * b, cy - 170 * b, cx + 170 * b, cy + 170 * b], fill=(230, 30, 45, 255))
        d.pieslice([cx - 80, cy - 100, cx + 80, cy + 70], 180, 360, fill=(255, 255, 255)); d.rectangle([cx - 80, cy - 15, cx + 80, cy + 50], fill=(255, 255, 255))
        d.rectangle([cx - 105, cy + 40, cx + 105, cy + 62], fill=(255, 255, 255)); d.ellipse([cx - 24, cy + 58, cx + 24, cy + 98], fill=(255, 255, 255))
        ctext(d, W / 2, 920, '매일 아침 7시', F(92), (255, 255, 255), 8); ctext(d, W / 2, 1040, '핫한 검색어 배달', F(92), (255, 220, 90), 8)
        bp = pop(p - .5, .35)
        if bp > 0:
            d.rounded_rectangle([W / 2 - 260 * bp, 1150, W / 2 + 260 * bp, 1270], 60, fill=(255, 255, 255, 255)); otext(d, (W / 2, 1210), '팔로우', F(max(10, int(68 * bp))), (230, 30, 45), 'mm')
        srcs = ' · '.join(dict.fromkeys(n['source'] for n in it['news']))
        otext(d, (W / 2, 1340), f'출처: {srcs}', F(36, False), (220, 220, 230), 'mm')
    z = 1 + .05 * min(1, p / max(1, sc['e'] - sc['s']))
    if z > 1.003:
        img = img.resize((int(W * z), int(H * z)), Image.BILINEAR).crop((int(W * (z - 1) / 2), int(H * (z - 1) / 2), int(W * (z - 1) / 2) + W, int(H * (z - 1) / 2) + H))
    return img


def transition(a, b, x, kind):
    """a=나가는 장면, b=들어오는 장면, x=0→1"""
    x = ease(x)
    if kind == 'slide':
        o = int(W * x); out = Image.new('RGB', (W, H)); out.paste(a, (-o, 0)); out.paste(b, (W - o, 0)); return out
    if kind == 'up':
        o = int(H * x); out = Image.new('RGB', (W, H)); out.paste(a, (0, -o)); out.paste(b, (0, H - o)); return out
    if kind == 'zoom':
        z = 1 + x * .6; az = a.resize((int(W * z), int(H * z))).crop((int(W * (z - 1) / 2), int(H * (z - 1) / 2), int(W * (z - 1) / 2) + W, int(H * (z - 1) / 2) + H))
        return Image.blend(az, b, x)
    if kind == 'wipe':
        m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse([W / 2 - 1300 * x, H / 2 - 1300 * x, W / 2 + 1300 * x, H / 2 + 1300 * x], fill=255); return Image.composite(b, a, m)
    if kind == 'glitch':
        src = a if x < .5 else b; arr = np.array(src); rg = np.random.default_rng(int(x * 1000))
        for _ in range(14):
            y0 = rg.integers(0, H - 60); h_ = rg.integers(10, 80); arr[y0:y0 + h_] = np.roll(arr[y0:y0 + h_], rg.integers(-120, 120), axis=1)
        arr[:, :, 0] = np.roll(arr[:, :, 0], 14, axis=1); arr[:, :, 2] = np.roll(arr[:, :, 2], -14, axis=1); return Image.fromarray(arr)
    if kind == 'flash':
        base = a if x < .5 else b; f = 1 - abs(x - .5) * 2; return Image.blend(base, Image.new('RGB', (W, H), (255, 255, 255)), f * .9)
    return b


def sfx_whoosh(n=17000, seed=0):
    rg = np.random.default_rng(seed); x = rg.standard_normal(n); t = np.linspace(0, 1, n)
    from numpy.fft import rfft, irfft
    X = rfft(x); f = np.linspace(0, 1, len(X)); X *= np.exp(-((f - .08) / .1) ** 2); y = irfft(X, n); y /= np.abs(y).max() + 1e-9
    return y * np.sin(np.pi * t) ** 2 * .35


def sfx_boom(n=40000):
    t = np.arange(n) / 44100; f = 120 * np.exp(-t * 6) + 40
    return np.sin(2 * np.pi * np.cumsum(f) / 44100) * np.exp(-t * 4) * .7


def sfx_pop(n=4000):
    t = np.arange(n) / 44100; f = 900 * np.exp(-t * 40) + 300
    return np.sin(2 * np.pi * np.cumsum(f) / 44100) * np.exp(-t * 60) * .25


def render_clip(rank, it, path_mp4, poster):
    tmp = path_mp4.with_suffix('.tmp'); tmp.mkdir(exist_ok=True)
    news = it['news'][:3]; ws = keywords(it)
    oth = [(x['kw'], x['traffic'], j + 1) for j, x in enumerate(TRENDS) if x['kw'] != it['kw']][:4]
    plan = [('hook', f'지금 검색 급상승 {rank}위! {it["kw"]}.', {}), ('count', f'검색량이 {it["traffic"]} 넘게 치솟았어요.', {})]
    for i, n in enumerate(news): plan.append(('news', (f'{n["source"]} 보도예요. ' if i == 0 else f'{n["source"]}는요, ') + f'{n["title"]}.', {'ni': i}))
    if len(ws) >= 3: plan.append(('words', '핵심 키워드는 ' + ', '.join(ws[:3]) + '.', {'words': ws}))
    if len(oth) >= 3: plan.append(('rank', '지금 함께 뜨는 검색어는 ' + ', '.join(o[0] for o in oth[:3]) + '.', {'others': oth}))
    plan.append(('cta', '매일 아침 핫한 검색어, 팔로우하고 받아 보세요. 자세한 내용은 원문 기사에서!', {}))
    decos = ['rays', 'grid', 'stripes', 'particles', 'stripes', 'particles', 'grid', 'rays']
    trans = ['glitch', 'slide', 'zoom', 'wipe', 'up', 'flash', 'slide', 'glitch']
    scenes, voice, t = [], [], 0.25
    for i, (kind, txt, extra) in enumerate(plan):
        a = tts(txt, tmp / f's{i}.mp3'); d_ = len(a) / 44100
        pad = {'hook': .5, 'count': .9, 'news': .6, 'words': 1.0, 'rank': .9, 'cta': 1.4}[kind]
        sc = dict(kind=kind, s=t - (.25 if i == 0 else 0), e=t + d_ + pad, txt=txt, pal=(rank + i * 3) % len(PALS) if kind != 'hook' else 5, deco=decos[i % len(decos)], tr=trans[i % len(trans)], **extra)
        scenes.append(sc); voice.append((t + (.25 if i == 0 else .1), a)); t = sc['e']
    dur = t; n = int(dur * 44100)
    mix = bgm(n, rank) * 1.2
    for t0, a in voice: i0 = int(t0 * 44100); mix[i0:i0 + len(a)] += a[:max(0, n - i0)] * .95
    def addfx(t0, a):
        i0 = int(t0 * 44100); L_ = min(len(a), n - i0)
        if L_ > 0: mix[i0:i0 + L_] += a[:L_]
    addfx(0, sfx_boom()); addfx(.6, sfx_boom() * .6)
    for i, sc in enumerate(scenes[1:], 1): addfx(sc['s'] - .3, sfx_whoosh(seed=i))
    for sc in scenes:
        if sc['kind'] == 'words':
            for i in range(len(sc['words'])): addfx(sc['s'] + .2 + i * .45, sfx_pop())
        if sc['kind'] == 'rank':
            for i in range(len(sc['others'])): addfx(sc['s'] + .25 + i * .3, sfx_pop() * .7)
        if sc['kind'] == 'count':
            for i in range(16): addfx(sc['s'] + i * .1, sfx_pop(1500) * .4)
    mix = mix / max(1e-6, np.abs(mix).max()) * .89
    (tmp / 'a.raw').write_bytes((mix * 32767).astype(np.int16).tobytes())
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', str(tmp / 'a.raw'),
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', str(path_mp4)], stdin=subprocess.PIPE)
    TD = .35
    for fi in range(int(dur * FPS)):
        tt = fi / FPS; si = max(i for i, sc in enumerate(scenes) if sc['s'] <= tt or i == 0); sc = scenes[si]
        fr = draw_scene(sc, tt - sc['s'], it, rank)
        if si + 1 < len(scenes) and tt > sc['e'] - TD:
            nx = scenes[si + 1]; fr = transition(fr, draw_scene(nx, 0, it, rank), (tt - (sc['e'] - TD)) / TD, nx['tr'])
        if fi < 8 and fi % 2 == 0: fr = transition(fr, fr, .3, 'glitch')
        d = ImageDraw.Draw(fr, 'RGBA')
        d.rectangle([0, 0, W, 10], fill=(255, 255, 255, 50)); d.rectangle([0, 0, W * tt / dur, 10], fill=(255, 60, 70, 255))   # 진행 막대
        a = .55 + .45 * math.sin(tt * 5)
        d.rounded_rectangle([40, 60, 250, 122], 14, fill=(220, 30, 40, 255)); d.ellipse([60, 80, 84, 104], fill=(255, 255, 255, int(255 * a))); otext(d, (96, 92), 'TREND', F(40), (255, 255, 255), 'lm')
        otext(d, (270, 92), 'AI 현장 리포트', F(40), (255, 255, 255), 'lm', 3)
        otext(d, (W - 40, 92), (NOW + timedelta(seconds=tt)).strftime('%H:%M:%S'), F(40), (255, 220, 120), 'rm', 3)
        if sc['kind'] != 'hook': otext(d, (40, 165), f'#{rank} {it["kw"]}'[:22], F(40), (255, 255, 255, 200), 'lm', 3)
        cur = [sc_ for sc_ in scenes if sc_['s'] <= tt < sc_['e']]
        if cur and sc['kind'] not in ('hook',):
            ls = wrap(d, cur[-1]['txt'], F(50), W - 160)
            seg = int((tt - cur[-1]['s']) / max(.1, (cur[-1]['e'] - cur[-1]['s'])) * ((len(ls) + 1) // 2)) * 2
            ls = ls[seg:seg + 2] or ls[-2:]
            bh = len(ls) * 66 + 40; d.rounded_rectangle([60, 1520, W - 60, 1520 + bh], 24, fill=(0, 0, 0, 170))
            for li, ln in enumerate(ls): otext(d, (W / 2, 1520 + 53 + li * 66), ln, F(50), (255, 255, 255), 'mm', 3)
        d.rectangle([0, H - 140, W, H], fill=(0, 0, 0, 200))
        otext(d, (W / 2, H - 98), 'AI 음성·자동 생성 요약 · 출처: 각 언론사 보도, Google Trends', F(30, False), (180, 185, 200), 'mm')
        otext(d, (W / 2, H - 55), '화면은 실제 현장이 아닌 그래픽입니다', F(30, False), (180, 185, 200), 'mm')
        if fi == int(FPS * 1.4): fr.save(poster, quality=86)
        p.stdin.write(fr.tobytes())
    p.stdin.close(); p.wait()
    for f in tmp.iterdir(): f.unlink()
    tmp.rmdir()
    return dur


def ktraffic(tr):
    v = int(re.sub(r'\D', '', tr) or 0)
    return (f'{v // 10000}만+' if v >= 10000 else f'{v // 1000}천+' if v >= 1000 else tr)


def caption(rank, it):
    tags = ['#' + re.sub(r'\s+', '', it['kw'])[:20], '#오늘의이슈', '#실시간검색어', '#트렌드', '#핫이슈']
    lines = [f'🔥 오늘의 검색 급상승 {rank}위: {it["kw"]} (검색량 {it["traffic"]})', '']
    for n in it['news']: lines.append(f'· {n["title"]} — {n["source"]}')
    lines += ['', '※ AI 음성·자동 생성 요약이에요. 자세한 내용은 각 언론사 원문 기사에서 확인하세요.', '', ' '.join(tags[:5])]
    return '\n'.join(lines)


if __name__ == '__main__':
    trends = fetch_trends(); TRENDS = trends
    pick = trends[:N]
    od = OUT / DAY; od.mkdir(parents=True, exist_ok=True); clips = []
    for i, it in enumerate(pick, 1):
        mp4 = od / f'clip{i:02d}.mp4'; poster = od / f'clip{i:02d}.jpg'
        dur = render_clip(i, it, mp4, poster)
        clips.append(dict(rank=i, keyword=it['kw'], traffic=it['traffic'], file=mp4.name, poster=poster.name, sec=round(dur, 1),
                          title=f'오늘의 검색 급상승 {i}위 · {it["kw"]}', caption=caption(i, it), news=it['news']))
        print(f'{i}. {it["kw"]} ({it["traffic"]}) → {mp4.name} {dur:.1f}s', flush=True)
    cards = []
    try:   # 📰 카드뉴스 (사진 8장 + 영상) — 실패해도 클립은 그대로 올라가게
        sys.path.insert(0, str(Path(__file__).resolve().parent)); import make_card_news
        cards = make_card_news.make_cards(sys.modules[__name__], trends, od, DAY)
    except Exception as e: print('카드뉴스 건너뜀:', e, flush=True)
    (od / 'clips.json').write_text(json.dumps(dict(date=DAY, made=NOW.strftime('%Y-%m-%d %H:%M'), clips=clips, cards=cards), ensure_ascii=False, indent=1), encoding='utf-8')
    print('완료', od, len(clips), '편')
