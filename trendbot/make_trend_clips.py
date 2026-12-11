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
                  r'대통령|국회|선거|탄핵|여당|야당|국민의힘|민주당|정당|의원|검찰|구속|기소|재판')


def font(size, bold=True):
    for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc' if bold else '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
              '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc']:
        if os.path.exists(p): return ImageFont.truetype(p, size, index=1)   # index 1 = KR
    raise SystemExit('Noto Sans CJK 글꼴이 없습니다 (apt install fonts-noto-cjk)')


def clean(t):
    t = html.unescape(t or '')
    t = re.sub(r'\[[^\]]*\]|\([^)]*\)|【[^】]*】', '', t)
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
        news = [n for n in news if n['title'] and n['source']]
        tv = int(re.sub(r'\D', '', tr) or 0)
        blob = kw + ' ' + ' '.join(n['title'] for n in news)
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


def make_bg(seed):
    rg = random.Random(seed); hue = rg.choice([(10, 20, 48), (30, 10, 40), (8, 30, 40)])
    im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
    for y in range(H):
        k = y / H; d.line([(0, y), (W, y)], fill=tuple(int(c * (1.3 - .7 * k) + 6) for c in hue))
    for x in range(0, W, 60): d.line([(x, 0), (x, H)], fill=(255, 255, 255, 0) and (40, 50, 80), width=1)
    for y in range(0, H, 60): d.line([(0, y), (W, y)], fill=(40, 50, 80), width=1)
    sk = Image.new('L', (W, H), 0); ds = ImageDraw.Draw(sk); x = 0
    while x < W:   # 도시 실루엣 (가상)
        bw = rg.randint(50, 140); bh = rg.randint(180, 520); ds.rectangle([x, H - 300 - bh, x + bw, H], fill=255)
        for wy in range(H - 290 - bh, H - 310, 34):
            for wx in range(x + 10, x + bw - 12, 26):
                if rg.random() < .35: ds.rectangle([wx, wy, wx + 10, wy + 14], fill=120)
        x += bw + rg.randint(4, 20)
    city = Image.new('RGB', (W, H), (14, 16, 26)); im.paste(city, (0, 0), sk.point(lambda v: 255 if v == 255 else 0))
    win = Image.new('RGB', (W, H), (255, 200, 110)); im.paste(win, (0, 0), sk.point(lambda v: 170 if v == 120 else 0))
    glow = Image.new('RGB', (W, H), (0, 0, 0)); dg = ImageDraw.Draw(glow); dg.ellipse([W / 2 - 500, 500, W / 2 + 500, 1300], fill=(70, 30, 30))
    im = Image.blend(im, Image.composite(glow, im, Image.new('L', (W, H), 0)), 0)
    return Image.composite(im, im.filter(ImageFilter.GaussianBlur(3)), Image.new('L', (W, H), 255)).convert('RGBA')


def render_clip(rank, it, path_mp4, poster):
    tmp = path_mp4.with_suffix('.tmp'); tmp.mkdir(exist_ok=True)
    n1 = it['news'][0]; segs = [f'지금 검색 급상승 {rank}위, {it["kw"]}.', f'검색량 {it["traffic"]}을 넘었어요.']
    for n in it['news'][:2]: segs.append(f'{n["source"]} 보도, {n["title"]}.')
    segs += ['자세한 내용은 각 언론사 기사에서 확인하세요.', '매일 아침 핫한 검색어, 팔로우하고 받아 보세요.']
    voice, subs, t = [], [], 0.6
    for i, sgt in enumerate(segs):
        a = tts(sgt, tmp / f's{i}.mp3'); voice.append((t, a)); subs.append((t, t + len(a) / 44100, sgt)); t += len(a) / 44100 + .35
    dur = t + 1.2; n = int(dur * 44100)
    mix = bgm(n, rank)
    for t0, a in voice: i0 = int(t0 * 44100); mix[i0:i0 + len(a)] += a[:n - i0] * .9
    for t0 in [0.05] + [s for s, _, _ in subs[2:4]]:   # 뉴스 '띵' 효과음
        i0 = int(t0 * 44100); L_ = min(20000, n - i0); tt = np.arange(L_) / 44100
        mix[i0:i0 + L_] += (np.sin(2 * np.pi * 1046 * tt) + .5 * np.sin(2 * np.pi * 1568 * tt)) * np.exp(-tt * 6) * .12
    mix = mix / max(1e-6, np.abs(mix).max()) * .89
    (tmp / 'a.raw').write_bytes((mix * 32767).astype(np.int16).tobytes())

    bg = make_bg(rank * 7 + len(it['kw']))
    F_kw = font(118); F_rank = font(220); F_mid = font(46); F_small = font(32, False); F_sub = font(52); F_tag = font(36); F_card = font(44)
    titles = [(s, e) for s, e, _ in subs[2:2 + len(it['news'][:2])]]
    others = ' · '.join(['오늘의 검색어'] + [x for x in OTHERS if x != it['kw']][:8])
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', str(tmp / 'a.raw'),
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', str(path_mp4)], stdin=subprocess.PIPE)
    total = int(dur * FPS)
    for fi in range(total):
        tt = fi / FPS; z = 1.0 + .04 * tt / dur
        fr = bg.resize((int(W * z), int(H * z))).crop((int(W * (z - 1) / 2), int(H * (z - 1) / 2), int(W * (z - 1) / 2) + W, int(H * (z - 1) / 2) + H))
        d = ImageDraw.Draw(fr, 'RGBA')
        # 상단: TREND 배지 + AI 현장 리포트 + 시계
        a = .55 + .45 * math.sin(tt * 5)
        d.rounded_rectangle([50, 70, 300, 140], 16, fill=(220, 30, 40, 255)); d.ellipse([72, 92, 98, 118], fill=(255, 255, 255, int(255 * a))); otext(d, (112, 105), 'TREND', font(44), (255, 255, 255), 'lm')
        otext(d, (320, 105), 'AI 현장 리포트', F_mid, (255, 255, 255), 'lm', 3)
        clock = (NOW + timedelta(seconds=tt)).strftime('%H:%M:%S'); otext(d, (W - 50, 105), clock, F_mid, (255, 220, 120), 'rm', 3)
        d.ellipse([52, 162, 76, 186], fill=(255, 70, 80)); d.ellipse([59, 169, 69, 179], fill=(20, 20, 30)); otext(d, (88, 175), f'대한민국 · {NOW.month}월 {NOW.day}일 실시간 검색', F_small, (200, 210, 230), 'lm')
        # 순위 + 키워드 (튀어나오기)
        k = min(1, tt / .5); sc = 1 + .25 * math.exp(-tt * 6) * math.cos(tt * 18)
        otext(d, (70, 420), f'#{rank}', F_rank, (255, 70, 80, int(255 * k)), 'ls', 6)
        lines = wrap(d, it['kw'], F_kw, W - 140)[:2]
        for li, ln in enumerate(lines):
            fk = font(int(118 * min(1.2, sc))) if tt < .8 else F_kw
            otext(d, (70, 570 + li * 135), ln, fk, (255, 255, 255, int(255 * k)), 'ls', 8)
        # 검색량 게이지
        gy = 570 + len(lines) * 135 + 10; bar = min(1, tt / 2.0) * min(1, .25 + math.log10(max(10, it['tv'])) / 6)
        otext(d, (70, gy), f'검색량 {it["traffic"]}', F_mid, (255, 220, 120), 'lm', 3)
        d.rounded_rectangle([70, gy + 40, W - 70, gy + 70], 14, fill=(255, 255, 255, 50)); d.rounded_rectangle([70, gy + 40, 70 + (W - 140) * bar, gy + 70], 14, fill=(255, 90, 60, 255))
        # 보도 카드
        cy = gy + 140
        for ci, (s0, e0) in enumerate(titles):
            if tt < s0 - .2: continue
            slide = min(1, (tt - s0 + .2) / .35); x0 = 50 + (1 - slide) * 400; nn = it['news'][ci]
            ls = wrap(d, nn['title'], F_card, W - 200)[:3]; hh = 90 + len(ls) * 58
            d.rounded_rectangle([x0, cy, x0 + W - 100, cy + hh], 24, fill=(10, 14, 28, 215), outline=(255, 255, 255, 60), width=2)
            d.rounded_rectangle([x0 + 30, cy + 26, x0 + 30 + d.textlength(nn['source'], font=F_tag) + 30, cy + 72], 12, fill=(255, 70, 80, 255))
            otext(d, (x0 + 45, cy + 49), nn['source'], F_tag, (255, 255, 255), 'lm')
            for li, ln in enumerate(ls): otext(d, (x0 + 30, cy + 100 + li * 58), ln, F_card, (240, 240, 245), 'lm')
            cy += hh + 30
        # 하단 티커
        d.rectangle([0, H - 250, W, H - 180], fill=(220, 30, 40, 235)); tw = d.textlength(others + '   ', font=F_tag)
        off = (tt * 140) % tw
        x_ = -off
        while x_ < W: otext(d, (x_, H - 215), others + '   ', F_tag, (255, 255, 255), 'lm'); x_ += tw
        d.rectangle([0, H - 180, W, H], fill=(8, 10, 18, 240))
        otext(d, (W / 2, H - 120), 'AI 음성·자동 생성 요약 · 출처: 각 언론사 보도 제목, Google Trends', F_small, (170, 175, 190), 'mm')
        otext(d, (W / 2, H - 70), '사진·영상은 실제 현장이 아닌 그래픽입니다', F_small, (170, 175, 190), 'mm')
        # 자막
        for s0, e0, sgt in subs:
            if s0 <= tt < e0 + .2:
                ls = wrap(d, sgt, F_sub, W - 140)[-2:]
                for li, ln in enumerate(ls): otext(d, (W / 2, H - 420 + li * 70 - (len(ls) - 1) * 35), ln, F_sub, (255, 255, 255), 'mm', 7, (0, 0, 0))
        if fi == int(FPS * 2.8): fr.convert('RGB').save(poster, quality=86)
        p.stdin.write(fr.convert('RGB').tobytes())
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
    trends = fetch_trends(); OTHERS = [x['kw'] for x in trends]
    pick = trends[:N]
    od = OUT / DAY; od.mkdir(parents=True, exist_ok=True); clips = []
    for i, it in enumerate(pick, 1):
        mp4 = od / f'clip{i:02d}.mp4'; poster = od / f'clip{i:02d}.jpg'
        dur = render_clip(i, it, mp4, poster)
        clips.append(dict(rank=i, keyword=it['kw'], traffic=it['traffic'], file=mp4.name, poster=poster.name, sec=round(dur, 1),
                          title=f'오늘의 검색 급상승 {i}위 · {it["kw"]}', caption=caption(i, it), news=it['news']))
        print(f'{i}. {it["kw"]} ({it["traffic"]}) → {mp4.name} {dur:.1f}s', flush=True)
    (od / 'clips.json').write_text(json.dumps(dict(date=DAY, made=NOW.strftime('%Y-%m-%d %H:%M'), clips=clips), ensure_ascii=False, indent=1), encoding='utf-8')
    print('완료', od, len(clips), '편')
