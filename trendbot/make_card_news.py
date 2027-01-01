# -*- coding: utf-8 -*-
"""오늘의 카드뉴스 — 트렌드 1~3위를 사진 8장짜리 카드뉴스(사진 + 세로 영상)로 매일 자동 제작
- make_trend_clips.py 가 클립을 다 만든 뒤 make_cards() 를 부름. 여기서 오류가 나도 기존 클립에는 영향 없음
- 내용: 관련 기사를 읽어 '그대로 이해되는 짧은 문장'만 골라 존댓말로 바꿔 한 장에 하나씩. 문장마다 언론사 표기. 중간에 자르거나 지어내지 않음
- 사진: trendbot/photos 의 CC0(자유 이용) 사진만 사용. 언론사 사진·실존 인물 사진은 쓰지 않음 → 화면에 '자료사진' 표시
- 결과: card01.mp4, card01_1.jpg … card01_8.jpg (1080×1350), 제목·설명·태그는 clips.json 의 cards
시험: python trendbot/make_card_news.py [개수] [출력폴더]
"""
import html, json, math, random, re, subprocess, sys, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent; PH = HERE / 'photos'
W, H, FPS = 1080, 1920, 30
Y0, Y1 = 285, 1635                       # 사진(4:5)으로 저장할 때 잘라 내는 구간
ACC = [(255, 214, 64), (92, 232, 190), (255, 138, 112), (150, 190, 255), (230, 170, 255)]
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36', 'Accept-Language': 'ko-KR,ko;q=0.9'}
T = None                                 # make_trend_clips 모듈 (글꼴·음성·건너뛰기 규칙을 같이 씀)

# ---------- 주제 → 사진 묶음 ----------
TOPICS = [
    ('baseball', r'야구|KBO|MLB|이글스|베어스|트윈스|타이거즈|라이온즈|자이언츠|위즈|랜더스|다이노스|히어로즈|홈런|투수|타자|불펜|외인'),
    ('soccer', r'축구|K리그|프리미어리그|EPL|손흥민|이강인|월드컵|아시안컵|미드필더|골키퍼|프로축구|챔피언스리그|벤투'),
    ('basketball', r'농구|KBL|WKBL|NBA|덩크'), ('volleyball', r'배구|V리그|현대건설|흥국생명|도로공사|세터|서브'),
    ('golf', r'골프|PGA|LPGA'), ('swim', r'수영'), ('running', r'마라톤|육상|러닝'), ('stadium', r'경기장|감독|재계약|구단|선수|올림픽|리그'),
    ('gaming', r'게임|e스포츠|이스포츠|LCK|롤드컵|리그 오브 레전드|스팀|닌텐도|플레이스테이션'),
    ('concert', r'공연|콘서트|아이돌|가수|컴백|앨범|투어|BTS|K팝|뮤지컬'), ('mic', r'노래|음원|라디오|인터뷰|MC|사회자|예능|개그'),
    ('filming', r'드라마|촬영|배우|방송|시청률|연기대상|굿파트너|회차|시즌'), ('cinema', r'영화|극장|관객|개봉|박스오피스|넷플릭스|OTT'),
    ('stage', r'시상식|대상|수상|무대|최우수상|연기상'), ('press', r'기자회견|포토|레드카펫|취재'),
    ('stock', r'주식|코스피|코스닥|증시|상한가|급등|급락|주가|투자|ETF|나스닥|상승률'), ('money', r'만원|만 원|억원|억 원|억원|지원금|환급|연말정산|세금|금리|대출|예금|적금|환율|달러|기부|연봉|보너스|월급'),
    ('office', r'기업|대표|직원|채용|취업|노조|계약'), ('shopping', r'쇼핑|할인|세일|백화점|다이소|올리브영|쿠팡|편의점|출시|입점'),
    ('market', r'시장|물가|마트|장보기|농산물'), ('construction', r'건설|공사|착공|재개발|재건축|개통'), ('apartment', r'아파트|부동산|청약|분양|전세|월세|집값'),
    ('factory', r'공장|생산|반도체|배터리|조선소|수출'), ('gas', r'휘발유|경유|기름값|주유|유가|석유'),
    ('car', r'자동차|전기차|현대차|기아차|테슬라|운전|면허'), ('traffic', r'교통|고속도로|정체|귀성|귀경|통행'), ('bus', r'버스'),
    ('train', r'철도|기차|KTX|SRT|코레일|전철|열차|기차역'), ('subway', r'지하철|호선'), ('airplane', r'항공|비행기|공항|여권|출국|입국'), ('ship', r'선박|항구|여객선|해운'),
    ('rain', r'비 소식|장마|호우|강수|우산'), ('snow', r'눈 소식|대설|폭설|첫눈|한파|추위|영하|스키|빙판'), ('sun', r'폭염|더위|무더위'),
    ('sky', r'날씨|기온|미세먼지|기상'), ('storm', r'태풍|강풍|천둥|번개'), ('sunrise', r'새해|해돋이|해맞이|일출|신년|정미년|첫날'),
    ('mountain', r'등산|설악|한라산|지리산|단풍'), ('sea', r'바다|해수욕|제주|부산|해변|섬마을|여름 휴가'),
    ('restaurant', r'맛집|식당|음식점|셰프|미슐랭|요리'), ('coffee', r'커피|카페|스타벅스|메가'), ('burger', r'맥도날드|버거|롯데리아|치킨|피자'), ('cooking', r'레시피|반찬|김치|떡국|라면'),
    ('pills', r'병원|의사|수술|입원|간호|응급|독감|백신'), ('pills', r'약국|신약|의약|복용|제약|건강식품|비타민|치료제'), ('gym', r'다이어트|운동|헬스'),
    ('study', r'학교|교육|교사|학생|개학|방학'), ('study', r'수능|시험|입시|대학|합격|등급컷|자격증'), ('books', r'책방|신간|독서|작가|소설|도서|노벨문학'),
    ('code', r'AI|인공지능|챗GPT|클로드|해킹|개인정보|소프트웨어|서버'), ('phone', r'스마트폰|갤럭시|아이폰|카카오|카톡|통신사|SKT|유심'), ('robot', r'로봇'),
    ('building', r'정부|부처|장관|정책|국가계획|고시|시행|제도|법안|지자체|시청|도청'), ('books', r'법원|판결|소송|변호사'),
    ('family', r'출산|육아|어린이|아기|가족|부부'), ('dog', r'강아지|반려견|유기견|애견'), ('cat', r'고양이'), ('fashion', r'패션|의류|패딩|명품'), ('makeup', r'화장품|뷰티|메이크업'),
    ('fireworks', r'불꽃|축제|카운트다운|타종'), ('seoul', r'서울|한강|강남|광화문'), ('hands', r'기부|봉사|나눔|후원|위기가정'), ('globe', r'미국|중국|일본|유엔|세계|해외|국제|러시아|대만|미얀마'),
    ('volcano', r'화산|용암|분화'), ('space', r'우주|로켓|위성|별똥별|유성우|달 탐사|누리호'), ('wedding', r'결혼|웨딩'), ('police', r'경찰|검거|단속'), ('farm', r'농가|농업|쌀|과일'), ('office', r'한경|경제'),
]
NEAR = dict(volcano=['mountain', 'sunrise', 'sky', 'storm'], space=['sky', 'citynight'], train=['subway', 'construction', 'traffic'], subway=['train', 'crosswalk'], bus=['traffic', 'crosswalk'], baseball=['stadium', 'running'], soccer=['stadium', 'running'],
            basketball=['stadium', 'gym'], volleyball=['stadium', 'gym'], golf=['sky'], swim=['sea', 'stadium'], gaming=['code', 'desk', 'citynight'], concert=['stage', 'mic', 'crowd'], stage=['concert', 'mic'], filming=['cinema', 'press', 'stage'], cinema=['filming', 'stage'],
            mic=['stage', 'concert'], stock=['money', 'citynight', 'newspaper', 'desk'], money=['stock', 'newspaper', 'desk', 'citynight'], office=['desk', 'newspaper', 'building'], shopping=['market', 'crosswalk', 'fashion'], market=['shopping', 'cooking', 'restaurant'],
            construction=['apartment', 'building'], apartment=['seoul', 'construction', 'building'], factory=['construction', 'office'], gas=['car', 'traffic'], car=['traffic', 'gas'], traffic=['car', 'citynight'], airplane=['sky', 'globe', 'sea'], ship=['sea', 'factory'],
            rain=['storm', 'sky', 'crosswalk'], snow=['mountain', 'sky'], sun=['sky', 'sea'], sky=['sun', 'mountain'], storm=['rain', 'sea', 'sky'], sunrise=['sun', 'sea', 'fireworks'], mountain=['sky', 'sunrise'], sea=['sky', 'ship'], restaurant=['cooking', 'coffee'], coffee=['restaurant', 'desk'],
            burger=['restaurant', 'cooking', 'coffee'], cooking=['restaurant', 'market'], pills=['desk', 'gym', 'newspaper'], gym=['running', 'stadium'], study=['books', 'desk', 'office'], books=['study', 'newspaper'], code=['desk', 'phone', 'office'], phone=['code', 'desk'], robot=['code', 'factory'],
            building=['seoul', 'office', 'newspaper'], family=['hands', 'wedding'], dog=['family', 'mountain'], cat=['family', 'desk'], fashion=['makeup', 'shopping'], makeup=['fashion', 'shopping'], fireworks=['seoul', 'citynight', 'crowd'], seoul=['citynight', 'crosswalk'], hands=['family', 'crowd'],
            globe=['airplane', 'newspaper', 'citynight'], farm=['market', 'sky'], wedding=['family', 'hands'], police=['traffic', 'citynight', 'building'])
GENERAL = ['citynight', 'crosswalk', 'newspaper', 'phone', 'crowd', 'desk', 'seoul', 'sky']

# ---------- 기사 읽기 ----------
JUNK = re.compile(r'기자\s*=|기자$|특파원|@|ⓒ|©|무단|재배포|저작권|구독|제보|사진|그래픽|영상|캡처|제공|클릭|바로가기|좋아요|로그인|댓글|앱 |홈페이지|뉴스레터|광고|이메일|\d{2,3}-\d{3,4}-\d{4}|모습이다|모습\.|포즈|촬영하고')
ANAPH = re.compile(r'^(그는|그녀는|그가|그의|이는|이에|이를|이로|이후|이들|이날|이번|이 |그러나|하지만|그런데|그리고|또한|또 |한편|다만|따라서|특히|앞서|당시|해당|같은|반면|여기에|그래서|즉|실제로|물론|결국|오는 데|것으로|나는|저는|제가|우리는|우리 |이듬해|그해|이번에는|이어 |이와 |이같은|이처럼|이곳|그 |두 사람|양측|다음 달|분출 당시|이때|첫 번째|두 번째|세 번째|첫째|둘째|올해는|올해 |지난해는|최근에는|지금은|현재는|오늘은|이제는)')
RISKY = re.compile(r'논란|의혹|혐의|고소|고발|갑질|폭로|비난|체포|소환|횡령|사기|불법|군부|강행|파문|막말|이혼|열애|피해')


def get(url, t=12):
    r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=t); b = r.read(3_000_000)
    m = re.search(rb'charset=["\']?([\w-]+)', b[:4000]); cs = (r.headers.get_content_charset() or (m.group(1).decode() if m else '') or 'utf-8').lower()
    return b.decode('cp949' if cs in ('euc-kr', 'ks_c_5601-1987', 'cp949') else cs, 'replace')


def norm(s):
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s or '')); s = re.sub(r'[\u200b\ufeff\xa0]', ' ', s).replace('∼', '~').replace('〜', '~').replace('～', '~').replace('㎞', 'km').replace('㎏', 'kg').replace('㎡', '제곱미터'); return re.sub(r'\s+', ' ', s).strip()


def polite(s):
    """'…했다' → '…했습니다' (기사체를 존댓말로). 바꿀 수 없는 끝맺음이면 None"""
    s = s.rstrip('. '); 
    if not s.endswith('다') or len(s) < 3: return None
    if s.endswith('니다'):
        if re.search(r'(습|입|합|됩|갑|옵|납|줍|칩|깁|립|십|칩|킵|봅|쉽|씁|큽)니다$', s): return s + '.'
    if re.search(r'(하나|최고|최대|최초|최소|최다|이유|추세|규모|상태|단계|결과|효과|사례|무대|경우|시기|분위기|이야기|\d(위|개|회|배|대|채|세|차|호))다$', s): return s[:-1] + '입니다.'      # …중 하나다
    a = s[-2]; c = ord(a) - 0xAC00
    if not 0 <= c < 11172: return None
    j = c % 28; stem = s[:-2]
    if a == '는' and stem and 0 <= ord(stem[-1]) - 0xAC00 < 11172 and (ord(stem[-1]) - 0xAC00) % 28: return stem + '습니다.'      # 받는다
    if j in (0, 4, 8): return stem + chr(0xAC00 + c - j + 17) + '니다.'                                                             # 이다·한다·길다
    return s[:-1] + '습니다.'


def clean_sent(s):
    s = norm(s); s = re.sub(r'\([^)]{0,40}\)|\[[^\]]{0,40}\]|【[^】]*】', '', s); s = re.sub(r'^[▲△■□◆◇●○※▶►·\-–—\s]+', '', s)
    return re.sub(r'\s+([,.])', r'\1', re.sub(r'\s+', ' ', s)).strip()


def words(s): return {re.sub(r'(은|는|이|가|을|를|의|에|에서|와|과|도|로|으로|까지|만)$', '', w) for w in re.findall(r'[가-힣A-Za-z0-9]{2,}', s)}


def read_article(n, kw):
    """기사에서 혼자 읽어도 이해되는 문장만: [(점수, 문장, 언론사, url)]"""
    try: h = get(n['url'])
    except Exception as e: print('   기사 못 읽음', n['source'], str(e)[:60], flush=True); return []
    h = re.sub(r'(?is)<(script|style|noscript|figcaption|table|header|footer|nav|aside|button|form)\b.*?</\1>', ' ', h)
    m = re.search(r'(?is)<(div|article|section)[^>]*(?:id|class|itemprop)=["\'][^"\']*(?:dic_area|articleBody|article-view-content|article_view|articletxt|news_body|article_body|article-body|story-news|news_view|view_con|text_area|newsct_article)[^"\']*["\'][^>]*>(.*)', h)
    body = m.group(2)[:60000] if m else h
    body = re.sub(r'(?i)</(p|div|li|h\d)>|<br\s*/?>', '\n', body); ref = words(n['title']) | words(kw); out = []; pos = 0; seen = 0
    for blk in body.split('\n'):
        blk = norm(blk)
        if len(blk) < 20: continue
        for s in re.split(r'(?<=다\.)\s*', blk):
            s = clean_sent(s); pos += 1
            if not s.endswith('다.') or not 20 <= len(s) <= 74 or JUNK.search(s) or ANAPH.search(s) or T.SKIP.search(s): continue
            if re.search(r'["“”‘’\'「」]', s) or re.match(r'^[a-z(]', s): continue                  # 따온 말은 앞뒤가 잘리면 뜻이 달라질 수 있어 제외
            if not re.search(r'[가-힣A-Za-z0-9](은|는|이|가|도|께서|에선|에서는|에는) ', s[:38]): continue   # 누가·무엇이 빠진 문장 제외
            ov = len(words(s) & ref)
            if ov < 1: continue
            p = polite(s)
            if not p: continue
            seen += 1; out.append((ov * 2 + (3 if kw.replace(' ', '') in s.replace(' ', '') else 0) + (1.5 if re.search(r'\d', s) else 0) - pos * .06, p, n['source'], n['url']))
    return sorted(out, key=lambda x: -x[0])[:6]


def more_headlines(kw, have):
    """구글 뉴스에서 같은 일을 다룬 다른 언론사 제목"""
    try: root = ET.fromstring(get('https://news.google.com/rss/search?' + urllib.parse.urlencode(dict(q=kw + ' when:1d', hl='ko', gl='KR', ceid='KR:ko'))).encode())
    except Exception as e: print('   구글 뉴스 못 읽음', str(e)[:60], flush=True); return []
    ref = set().union(*[words(n['title']) for n in have]) - words(kw); out = []
    for it in list(root.iter('item'))[:60]:
        full = it.findtext('title') or ''; t, _, src = full.rpartition(' - ')
        t = head(t)
        if not t or '.' in src or T.SKIP.search(t) or not re.search(r'[가-힣]{4}', t) or not 14 <= len(t) <= 52: continue
        if kw.replace(' ', '') not in t.replace(' ', '') or len(words(t) & ref) < 1: continue
        out.append((t, src.strip()))
    return out


def head(t):
    t = norm(t); t = re.sub(r'\[[^\]]*\]|\([^)]*\)|【[^】]*】|<[^>]*>', '', t); t = re.split(r'\s[|>ㅣ]\s?|\s-\s', t)[0]
    return re.sub(r'\s+', ' ', t).strip(' .·-,')


def near(a, b):
    x, y = words(a), words(b); return len(x & y) >= max(3, .55 * min(len(x), len(y)))


def josa(w, a, b):
    c = ord(w[-1]) - 0xAC00; return w + ((a if c % 28 else b) if 0 <= c < 11172 else b)


def plan(rank, it):
    """8장 구성 → [{kick, text, src, say, kind}]"""
    kw = it['kw']; news = [n for n in it['news'] if re.search(r'[가-힣]{3}', n['title'])]
    hit = lambda t: any(k in t.replace(' ', '') for k in [kw.replace(' ', '')] + [w for w in kw.split() if len(w) >= 2])
    news.sort(key=lambda n: not hit(n['title'])); rel = any(hit(n['title']) for n in news)
    heads = [(head(n['title']), n['source']) for n in news]; heads = [h for h in heads if h[0] and (not rel or hit(h[0]))]
    facts = []
    per = [[a for a in read_article(n, kw) if not rel or hit(n['title']) or hit(a[1])] for n in news]
    lead = [(i, a) for i, a in enumerate(per) if a]
    if lead:                                                              # 첫 문장은 대표 기사에서 가장 앞쪽·핵심 문장
        sc, s, src, u = lead[0][1][0]; facts.append((s, src))
    for r in range(3):                                                    # 기사마다 번갈아, 한 기사에서 많아야 2~3문장
        for a in per:
            for sc, s, src, u in a:
                if len(facts) < 5 and sum(f[1] == src for f in facts) <= r and not any(near(s, f[0]) for f in facts): facts.append((s, src)); break
    used = [heads[0][0]] if heads else []
    if len(facts) < 5:
        pool = heads[1:] + more_headlines(kw, news)
        rest = [h for h in pool]
    else: rest = heads[1:]
    extra = []
    for h, s in rest:
        if len(facts) + len(extra) >= 5: break
        if any(near(h, x) for x in used + [f[0] for f in facts] + [e[0] for e in extra]): continue
        extra.append((h, s))
    L = [dict(kind='cover', kick='오늘의 이슈', text=heads[0][0] if heads else kw, src=heads[0][1] if heads else '', say=f'{kw}, 오늘 왜 화제일까요? 사진 여덟 장으로 정리해 드릴게요.')]
    L.append(dict(kind='num', kick='지금 얼마나 뜨거워?', text='', src='Google Trends', say=f'구글 트렌드에서 검색량이 {it["traffic"].replace("+", "")} 회를 넘으며 급상승했습니다.' ))
    K = ['무슨 일이야?', '자세히 보면', '조금 더 알아보면', '이것도 알아 두세요', '한 걸음 더']; i = 0
    for s, src in facts: L.append(dict(kind='fact', kick=K[i], text=s, src=src, say=s)); i += 1
    for h, src in extra: L.append(dict(kind='head', kick='다른 보도는?' if i else '무슨 일이야?', text=h, src=src, say=f'{src} 보도입니다. {h}.')); i += 1
    oth = [x['kw'] for x in T.TRENDS if x['kw'] != kw][:4]
    while len(L) < 7 and oth and not any(c['kind'] == 'with' for c in L): L.append(dict(kind='with', kick='함께 뜨는 검색어', text='\n'.join('#' + o for o in oth), src='Google Trends', say='지금 함께 뜨는 검색어는 ' + ', '.join(oth[:3]) + '입니다.'))
    srcs = list(dict.fromkeys([c['src'] for c in L if c['src'] and c['src'] != 'Google Trends']))
    if len(L) < 7: L.append(dict(kind='fact', kick='꼭 확인하세요', text='계속 바뀌는 소식이에요. 자세한 내용은 원문 기사에서 확인하세요.', src='', say='계속 바뀌는 소식이니, 자세한 내용은 원문 기사에서 확인하세요.'))
    L = L[:7]
    L.append(dict(kind='end', kick='여러분의 생각은?', text=f'{kw}\n어떻게 보셨나요?', src='', say='여러분은 어떻게 보셨나요? 댓글로 남겨 주시고, 내일 이슈도 구독하고 받아 보세요.'))
    return L, srcs, facts, extra


# ---------- 사진 고르기 ----------
def photos():
    d = {}
    for p in sorted(PH.glob('*.jpg')): d.setdefault(p.stem.rsplit('_', 1)[0], []).append(p)
    return d


def pick_photos(L, it, seed, used):
    lib = photos(); rg = random.Random(seed); blob = it['kw'] + ' ' + it['kw'] + ' ' + ' '.join(n['title'] for n in it['news'])
    def score(txt):
        s = {}
        for k, rx in TOPICS:
            c = len(re.findall(rx, txt))
            if c and k in lib: s[k] = s.get(k, 0) + c
        return sorted(s, key=lambda k: -s[k])
    main = score(blob)[:3]; out = []; loc = set()
    def take(ks):
        for k in ks:
            c = [p for p in lib.get(k, []) if p.name not in loc]
            f = [p for p in c if p.name not in used] or c
            if f: p = rg.choice(f); loc.add(p.name); used.add(p.name); return p
    for i, c in enumerate(L):
        own = [k for k in score(c['text']) if k in main] or score(c['text']) if c['kind'] in ('fact', 'head') else []
        order = main if i == 0 else own[:2] + main[i % max(1, len(main)):] + main
        order = list(order) + [y for k in (main[:1] + main[1:]) for y in NEAR.get(k, [])]
        g = [k for k in GENERAL if k in lib]; rg.shuffle(g)
        out.append(take(list(order) + g + list(lib)))
    return out


# ---------- 그리기 ----------
def cover_fit(p, w, h, z=1.0):
    im = Image.open(p).convert('RGB'); s = max(w * z / im.width, h * z / im.height); im = im.resize((math.ceil(im.width * s), math.ceil(im.height * s)), Image.LANCZOS)
    x, y = (im.width - int(w * z)) // 2, (im.height - int(h * z)) // 2; return im.crop((x, y, x + int(w * z), y + int(h * z)))


def shade():
    y = np.arange(H) / H; a = 46 + 196 * np.clip((y - .33) / .33, 0, 1) ** .9 + 70 * np.clip((.2 - y) / .2, 0, 1); a = np.clip(a, 0, 238)
    im = np.zeros((H, W, 4), np.uint8); im[..., 0], im[..., 1], im[..., 2] = 6, 8, 16; im[..., 3] = a[:, None]; return Image.fromarray(im)


def wrap(d, text, f, maxw):
    out = []
    for para in text.replace('…', '… ').split('\n'):
        cur = ''
        for w in para.split(' '):
            t = (cur + ' ' + w).strip()
            if d.textlength(t, font=f) <= maxw: cur = t; continue
            if cur: out.append(cur)
            while d.textlength(w, font=f) > maxw:
                k = next(k for k in range(len(w), 0, -1) if d.textlength(w[:k], font=f) <= maxw); out.append(w[:k]); w = w[k:]
            cur = w
        out.append(cur)
    return [x for x in out if x]


def fit(d, text, sizes, maxw, maxl):
    for s in sizes:
        ls = wrap(d, text, T.F(s), maxw)
        if len(ls) <= maxl: break
    if len(ls) > 1 and len(ls[-1]) <= 3 and '\n' not in text:                   # 마지막 줄에 한두 글자만 남지 않게
        for w in range(maxw - 40, maxw - 320, -40):
            l2 = wrap(d, text, T.F(s), w)
            if len(l2) > len(ls): break
            if len(l2[-1]) > 4: ls = l2; break
    return s, ls


def line(d, x, y, s, size, fill, key=(), acc=None, sw=0):
    """강조할 낱말만 포인트 색으로"""
    f = T.F(size); parts = [(s, False)]
    for k in key:
        nx = []
        for t, h in parts:
            if h or k not in t: nx.append((t, h)); continue
            a, b = t.split(k, 1); nx += [(a, False), (k, True), (b, False)]
        parts = nx
    for t, h in parts:
        if t: d.text((x, y), t, font=f, fill=acc if h else fill, anchor='ls', stroke_width=sw, stroke_fill=(0, 0, 0, 120)); x += d.textlength(t, font=f)


def overlay(i, c, rank, it, acc, n):
    """사진 위에 올라가는 글자층 (투명)"""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); M = 76; B = Y1 - 92; kw = it['kw']; key = (kw,)
    chip = f'TREND {rank}'; f = T.F(36); w = d.textlength(chip, font=f)
    d.rounded_rectangle([M, Y0 + 54, M + w + 48, Y0 + 114], 30, fill=acc); d.text((M + 24, Y0 + 84), chip, font=f, fill=(16, 18, 26), anchor='lm')
    if c['kind'] != 'cover': d.text((M + w + 68, Y0 + 84), kw[:16], font=T.F(36), fill=(255, 255, 255), anchor='lm')
    d.text((W - M, Y0 + 84), f'{i + 1} / {n}', font=T.F(34), fill=(255, 255, 255, 220), anchor='rm')
    foot = ('출처 ' + c['src'] + ' · ' if c['src'] else '') + '사진은 자료사진'
    d.text((M, B + 34), foot, font=T.F(28, False), fill=(215, 220, 232), anchor='ls')
    if c['kind'] == 'cover':
        s, ls = fit(d, kw, [168, 144, 120, 100, 84], W - 2 * M, 2); hs, hl = fit(d, c['text'], [56, 50, 44], W - 2 * M, 3)
        y = B - 50 - (len(hl) - 1) * hs * 1.34
        for k, l in enumerate(hl): line(d, M, y + k * hs * 1.34, l, hs, (238, 241, 250))
        y -= hs * 1.0 + 46; d.rounded_rectangle([M, y, M + 110, y + 12], 6, fill=acc); y -= 44
        for k, l in enumerate(reversed(ls)): line(d, M - 4, y - k * s * 1.14, l, s, acc, sw=0)
        y -= (len(ls) - 1) * s * 1.14 + s + 30; line(d, M, y, '오늘 왜 화제일까?', 62, (255, 255, 255))
        return im
    if c['kind'] == 'num':
        line(d, M, B - 40, '구글 트렌드 급상승 검색어 (한국)', 42, (225, 230, 242)); v = f'{it["tv"]:,}' if it['tv'] else it['traffic']
        line(d, M, B - 122, '회 넘게 검색', 74, (255, 255, 255)); s = 220 if len(v) <= 6 else 180; line(d, M - 8, B - 262, v, s, acc); y = B - 262 - s - 10
        for k, hh in enumerate((40, 62, 54, 88, 120, 176, 250)):                # 오르는 막대 (꾸밈용, 수치 아님)
            x = W - M - 7 * 44 + k * 44; d.rounded_rectangle([x, B - 420 - hh, x + 28, B - 420], 8, fill=acc + (255 if k == 6 else 105,))
    elif c['kind'] == 'with':
        ls = c['text'].split('\n'); y = B - 60
        for l in reversed(ls): s, _ = fit(d, l, [76, 64, 52, 44], W - 2 * M, 1); line(d, M, y, l, s, (255, 255, 255)); y -= 112
        y -= 0
    elif c['kind'] == 'end':
        s, ls = fit(d, c['text'], [92, 80, 68, 58], W - 2 * M, 4); b = B - 190
        for k, l in enumerate(reversed(ls)): line(d, M, b - k * s * 1.3, l, s, (255, 255, 255), key, acc)
        d.rounded_rectangle([M, B - 128, M + 560, B - 24], 52, fill=acc); d.text((M + 280, B - 76), '구독하고 내일도 받아보기', font=T.F(42), fill=(16, 18, 26), anchor='mm'); y = b - len(ls) * s * 1.3 - 6
    else:
        txt = c['text'] if c['kind'] == 'fact' else '“' + c['text'] + '”'
        s, ls = fit(d, txt, [84, 76, 68, 62, 56], W - 2 * M, 5); b = B - 60
        for k, l in enumerate(reversed(ls)): line(d, M, b - k * s * 1.36, l, s, (255, 255, 255), key, acc)
        y = b - len(ls) * s * 1.36 - 10
    f = T.F(44); w = d.textlength(c['kick'], font=f); d.rounded_rectangle([M, y - 66, M + w + 52, y + 14], 18, fill=(255, 255, 255)); d.text((M + 26, y - 26), c['kick'], font=f, fill=(16, 18, 26), anchor='lm')
    return im


def music(n, seed):
    """잔잔한 배경음악 (직접 합성)"""
    sr = 44100; t = np.arange(n) / sr; out = np.zeros(n); ch = [(220, 261.63, 329.63, 392), (174.61, 220, 261.63, 329.63), (130.81, 196, 261.63, 329.63), (196, 246.94, 293.66, 392)]; L = int(sr * 2.4); k = 2 ** ((seed % 5 - 2) / 12)
    for i in range(0, n, L):
        c = ch[(i // L) % 4]; m = min(L + 9000, n - i); tt = np.arange(m) / sr; env = np.minimum(1, tt / .25) * np.minimum(1, np.maximum(0, (m / sr - tt) / .25))
        for f in c: out[i:i + m] += np.sin(2 * np.pi * f * k * tt + .3 * np.sin(2 * np.pi * 4.5 * tt)) * env * .05
        for j in range(8):
            a = i + int(j * L / 8); f = c[(j * 3 + i // L) % 4] * 2 * k; q = min(18000, n - a)
            if q > 0: u = np.arange(q) / sr; out[a:a + q] += (np.sin(2 * np.pi * f * u) + .3 * np.sin(4 * np.pi * f * u)) * np.exp(-u * 7) * np.minimum(1, u * 400) * .05
        for j in range(4):
            a = i + int(j * L / 4); q = min(7000, n - a)
            if q > 0: u = np.arange(q) / sr; out[a:a + q] += np.sin(2 * np.pi * (48 * u + 9 * (1 - np.exp(-u * 30)))) * np.exp(-u * 16) * .10
    f = np.minimum(1, np.minimum(t / .4, (n / sr - t) / 1.2)).clip(0); return out * f


def ease(x): x = max(0., min(1., x)); return 1 - (1 - x) ** 3


def render(rank, it, L, ph, od, name):
    acc = ACC[(rank - 1) % len(ACC)]; n = len(L); sh = shade(); base, over = [], []
    for i, c in enumerate(L):
        over.append(overlay(i, c, rank, it, acc, n)); b = cover_fit(ph[i], W, H, 1.12); base.append(b)
        still = Image.alpha_composite(cover_fit(ph[i], W, H).convert('RGBA'), sh); still.alpha_composite(over[-1]); still.convert('RGB').crop((0, Y0, W, Y1)).save(od / f'{name}_{i + 1}.jpg', quality=90)
    tmp = od / (name + '.tmp'); tmp.mkdir(exist_ok=True); sc = []; voice = []; t = .1
    for i, c in enumerate(L):
        a = T.tts(c['say'], tmp / f'{i}.mp3'); d_ = max(2.6, len(a) / 44100 + (.55 if i < n - 1 else 1.1)); voice.append((t + .18, a)); sc.append((t if i else 0, t + d_)); t += d_
    dur = t; N = int(dur * 44100); mix = music(N, rank) * .55
    for t0, a in voice: k = int(t0 * 44100); a = a[:max(0, N - k)]; mix[k:k + len(a)] += a * .95
    mix *= .89 / max(1e-6, np.abs(mix).max()); (tmp / 'a.raw').write_bytes((mix * 32767).astype(np.int16).tobytes())
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', str(tmp / 'a.raw'),
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', str(od / f'{name}.mp4')], stdin=subprocess.PIPE)
    def frame(i, tt):
        s, e = sc[i]; x = max(0, min(1, (tt - s) / (e - s))); b = base[i]; mx, my = b.width - W, b.height - H; z = x if i % 2 == 0 else 1 - x
        fx, fy = mx * z, my * (.5 + .3 * (z - .5)); im = b.transform((W, H), Image.AFFINE, (1, 0, fx, 0, 1, fy), Image.BILINEAR).convert('RGBA'); im.alpha_composite(sh)
        q = ease((tt - s - .08) / .45) if i else 1; o = over[i]
        if q < 1:
            o = o.copy(); o.putalpha(o.getchannel('A').point(lambda v: int(v * q))); im.alpha_composite(o.transform((W, H), Image.AFFINE, (1, 0, 0, 0, 1, -int(46 * (1 - q))), Image.NEAREST))
        else: im.alpha_composite(o)
        return im.convert('RGB')
    TD = .32
    for fi in range(int(dur * FPS)):
        tt = fi / FPS; i = max(k for k in range(n) if sc[k][0] <= tt or k == 0); im = frame(i, tt)
        if i and tt - sc[i][0] < TD:                                                # 카드 넘기기
            x = int(W * ease((tt - sc[i][0]) / TD)); pv = frame(i - 1, sc[i - 1][1]); o = Image.new('RGB', (W, H)); o.paste(pv, (-x, 0)); o.paste(im, (W - x, 0)); im = o
        d = ImageDraw.Draw(im, 'RGBA'); g = 10; bw = (W - 2 * 48 - g * (n - 1)) / n
        for k in range(n):
            x = 48 + k * (bw + g); d.rounded_rectangle([x, 150, x + bw, 158], 4, fill=(255, 255, 255, 80)); q = max(0, min(1, (tt - sc[k][0]) / (sc[k][1] - sc[k][0])))
            if q > .02: d.rounded_rectangle([x, 150, x + bw * q, 158], 4, fill=(255, 255, 255, 255))
        d.text((W / 2, 1700), 'AI 음성 · 기사 요약 자동 제작', font=T.F(28, False), fill=(200, 206, 220, 255), anchor='mm')
        p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait()
    for f in tmp.iterdir(): f.unlink()
    tmp.rmdir(); return dur


# ---------- 유튜브 글 ----------
def texts(rank, it, L, srcs, day):
    kw = it['kw']; hl = L[0]['text']; m, d = int(day[5:7]), int(day[8:10])
    title = f'{kw} 왜 화제일까? | {hl}'
    if len(title) > 88: title = title[:87].rsplit(' ', 1)[0] + '…'
    title += ' #shorts'
    body = [f'📌 {m}월 {d}일 오늘의 이슈: {kw}', hl, '']
    for c in L[2:7]:
        if c['kind'] in ('fact', 'head') and c['src']: body.append(f'✔️ {c["text"]} ({c["src"]})')
    body += ['', '📰 기사 원문'] + [f'· {n["source"]}: {n["url"]}' for n in it['news'] if n.get('url')]
    tag = re.sub(r'[^가-힣A-Za-z0-9]', '', kw)
    body += ['', '💬 여러분은 어떻게 보셨나요? 댓글로 남겨 주세요.', '🔔 구독하면 매일 아침 오늘의 이슈를 카드뉴스로 받아 볼 수 있어요.', '',
             '※ 기사 내용을 자동으로 정리하고 AI 음성으로 읽은 영상입니다. 사진은 내용 이해를 돕는 자료사진(CC0)이며 실제 인물·현장이 아닙니다.', '', f'#{tag} #오늘의이슈 #카드뉴스 #shorts']
    ks = [w for w in T.keywords(it) if not re.search(r'\d|[한한는된던할운은]$|다시$|이번', w)][:4]; tags = list(dict.fromkeys([kw, tag] + ks + ['오늘의이슈', '카드뉴스', '실시간검색어', '급상승검색어', '트렌드', '오늘뉴스', '1분뉴스', '이슈정리', 'shorts']))
    return title, '\n'.join(body).strip(), ', '.join(t for t in tags if t)


def make_cards(mod, pick, od, day):
    global T; T = mod; res = []; used = set()
    for rank, it in enumerate(pick, 1):
        try:
            L, srcs, facts, extra = plan(rank, it); ph = pick_photos(L, it, f'{day}-{rank}', used); name = f'card{rank:02d}'; dur = render(rank, it, L, ph, od, name)
            title, desc, tags = texts(rank, it, L, srcs, day)
            res.append(dict(rank=rank, keyword=it['kw'], traffic=it['traffic'], file=f'{name}.mp4', images=[f'{name}_{i + 1}.jpg' for i in range(len(L))], sec=round(dur, 1), title=title, desc=desc, tags=tags,
                            facts=len(facts), warn=bool(RISKY.search(' '.join([it['kw']] + [n['title'] for n in it['news']]))), slides=[dict(kick=c['kick'], text=c['text'], src=c['src']) for c in L]))
            print(f'카드 {rank}. {it["kw"]} 문장 {len(facts)} 제목 {len(extra)} → {name}.mp4 {dur:.1f}s', flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); print('카드뉴스 실패 (클립은 그대로 진행):', it['kw'], e, flush=True)
            for f in od.glob(f'card{rank:02d}*'):
                if f.is_file(): f.unlink()
                else:
                    for g in f.iterdir(): g.unlink()
                    f.rmdir()
    return res


if __name__ == '__main__':
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 3; out = Path(sys.argv[2] if len(sys.argv) > 2 else 'out'); sys.argv = sys.argv[:1]
    sys.path.insert(0, str(HERE)); import make_trend_clips as M
    M.TRENDS = M.fetch_trends(); od = out / M.DAY; od.mkdir(parents=True, exist_ok=True); r = make_cards(M, M.TRENDS[:n], od, M.DAY)
    (od / 'cards.json').write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding='utf-8')
