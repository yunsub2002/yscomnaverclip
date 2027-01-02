# -*- coding: utf-8 -*-
"""오늘의 카드뉴스 — 트렌드 1~5위를 사진 8장짜리 카드뉴스(사진 + 세로 영상)로 매일 자동 제작
- make_trend_clips.py 가 클립을 다 만든 뒤 make_cards() 를 부름. 여기서 오류가 나도 기존 클립에는 영향 없음
- 내용: 관련 기사를 읽어 '그대로 이해되는 짧은 문장'만 골라 존댓말로 바꿔 한 장에 하나씩. 문장마다 언론사 표기. 중간에 자르거나 지어내지 않음
- 사진: trendbot/photos 의 CC0(자유 이용) 사진만 사용. 언론사 사진·실존 인물 사진은 쓰지 않음 → 화면에 '자료사진' 표시
- 결과: card01.mp4, card01_1.jpg … card01_8.jpg (1080×1350), 제목·설명·태그는 clips.json 의 cards
시험: python trendbot/make_card_news.py [출력폴더]
"""
import html, json, math, random, re, subprocess, sys, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent; PH = HERE / 'photos'
W, H, FPS = 1080, 1920, 30
CARDS = 5                                # 하루에 만드는 카드뉴스 편수 (그날 쓸 만한 트렌드가 적으면 그만큼만)
Y0, Y1 = 285, 1635                       # 사진(4:5)으로 저장할 때 잘라 내는 구간
ACC = [(255, 214, 64), (92, 232, 190), (255, 138, 112), (150, 190, 255), (230, 170, 255)]
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36', 'Accept-Language': 'ko-KR,ko;q=0.9'}
T = None                                 # make_trend_clips 모듈 (글꼴·음성·건너뛰기 규칙을 같이 씀)

# ---------- 주제 → 사진 묶음 ----------
TOPICS = [
    ('marines', r'해병'), ('fighter', r'전투기|공군|KF-?21|FA-?50|F-?35|보라매'), ('warship', r'해군|군함|구축함|함정|잠수함|항공모함'), ('artillery', r'자주포|포병|포탄|전차|육군'), ('military', r'군 |국방|합참|장병|부대|사관학교|사단|훈련'), ('badminton', r'배드민턴|안세영|셔틀콕'),
    ('cash', r'환율|달러|유로|원화|위안화|엔화|지폐|현금'), ('bank', r'은행|금융|금리|연준|대출'), ('gold', r'금값|금 시세|골드바'), ('china', r'중국|베이징|상하이|시진핑|위안화'), ('usa', r'미국|워싱턴|트럼프|백악관|美|미 의회'),
    ('ev', r'테슬라|전기차|자율주행|FSD|로보택시'), ('evcharge', r'충전소|충전기|배터리'), ('steering', r'운전|음주|면허'), ('chip', r'반도체|하이닉스|HBM|메모리|엔비디아|파운드리|D램'), ('port', r'수출|무역|항만|관세|컨테이너'), ('delivery', r'택배|배송|물류|쿠팡'),
    ('passport', r'여권|비자|출입국|해외여행'), ('hospital', r'병원|의사|간호|응급실|의료|환자'), ('vaccine', r'백신|접종|독감|코로나|예방주사'), ('koreanfood', r'한식|비빔밥|떡국|설 음식'), ('kimchi', r'김치|김장|배추'), ('ktx', r'KTX|SRT|코레일'), ('jeju', r'제주|한라산'), ('busan', r'부산'),
    ('assembly', r'국회|여의도'), ('court', r'법원|판결|재판|소송|헌재|변호사'), ('rocket', r'로켓|발사체|누리호|발사'), ('earth', r'지구|기후|위성|우주'), ('moon', r'보름달|월식|달 탐사'), ('solar', r'태양광|신재생'), ('windmill', r'풍력'), ('nuclear', r'원전|원자력'),
    ('dessert', r'디저트|케이크|두바이|아이스크림'), ('chicken', r'치킨'), ('pizza', r'피자'), ('bread', r'빵|베이커리|제과'), ('wine', r'와인|소주|맥주|막걸리|술 '), ('newsroom', r'뉴스|앵커|방송사|아나운서'), ('scoreboard', r'점수|스코어|승점'), ('referee', r'심판|판정|퇴장'),
    ('gymfloor', r'체육관|실내'), ('ice', r'한파|빙판|영하|얼음'), ('ski', r'스키|스노보드|설원'), ('piano', r'피아노|클래식'), ('guitar', r'기타리스트|밴드|버스킹'), ('lock', r'해킹|개인정보|보안|유출'), ('koreaflag', r'태극기|국가대표|대한민국'),
    ('baseball', r'야구|KBO|MLB|이글스|베어스|트윈스|타이거즈|라이온즈|자이언츠|위즈|랜더스|다이노스|히어로즈|홈런|투수|타자|불펜|외인'),
    ('soccer', r'축구|K리그|프리미어리그|EPL|손흥민|이강인|월드컵|아시안컵|미드필더|골키퍼|프로축구|챔피언스리그|벤투'),
    ('basketball', r'농구|KBL|WKBL|NBA|덩크'), ('volleyball', r'배구|V리그|현대건설|흥국생명|도로공사|세터|서브'),
    ('golf', r'골프|PGA|LPGA'), ('swim', r'수영'), ('running', r'마라톤|육상|러닝'), ('stadium', r'치어리더|응원|관중|경기장|감독|재계약|구단|선수|올림픽|리그'),
    ('gaming', r'게임|e스포츠|이스포츠|LCK|롤드컵|리그 오브 레전드|스팀|닌텐도|플레이스테이션'),
    ('concert', r'공연|콘서트|아이돌|가수|컴백|앨범|투어|BTS|K팝|뮤지컬'), ('mic', r'노래|음원|라디오|인터뷰|MC|사회자|예능|개그'),
    ('filming', r'드라마|촬영|배우|방송|시청률|연기대상|굿파트너|회차'), ('cinema', r'영화|극장|관객|개봉|박스오피스|넷플릭스|OTT'),
    ('stage', r'시상식|연기대상|가요대상|무대|최우수상|연기상'), ('press', r'기자회견|포토|레드카펫|취재'),
    ('stock', r'주식|코스피|코스닥|증시|상한가|급등|급락|주가|투자|ETF|나스닥|상승률'), ('money', r'만원|만 원|억원|억 원|억원|지원금|환급|연말정산|세금|금리|대출|예금|적금|환율|달러|기부|연봉|보너스|월급'),
    ('office', r'기업|대표|직원|채용|취업|노조|계약'), ('shopping', r'쇼핑|할인|세일|백화점|다이소|올리브영|쿠팡|편의점|출시|입점'),
    ('market', r'전통시장|재래시장|수산시장|물가|마트|장보기|농산물'), ('construction', r'건설|공사|착공|재개발|재건축|개통'), ('apartment', r'아파트|부동산|청약|분양|전세|월세|집값'),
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
NEAR = dict(volcano=['mountain', 'sunrise', 'sky', 'storm'], space=['sky', 'citynight'], train=['subway', 'construction', 'traffic'], subway=['train', 'crosswalk'], bus=['traffic', 'crosswalk'], baseball=['stadium', 'scoreboard', 'running'], badminton=['gymfloor', 'scoreboard', 'stadium', 'gym'], soccer=['stadium', 'running'],
            basketball=['stadium', 'gym'], volleyball=['stadium', 'gym'], golf=['sky'], swim=['sea', 'stadium'], gaming=['code', 'desk', 'citynight'], concert=['stage', 'mic', 'crowd'], stage=['concert', 'mic'], filming=['cinema', 'press', 'stage'], cinema=['filming', 'stage'],
            mic=['stage', 'concert'], stock=['money', 'citynight', 'newspaper', 'desk'], money=['stock', 'newspaper', 'desk', 'citynight'], office=['desk', 'newspaper', 'building'], shopping=['market', 'crosswalk', 'fashion'], market=['shopping', 'cooking', 'restaurant'],
            construction=['apartment', 'building'], apartment=['seoul', 'construction', 'building'], factory=['construction', 'office'], gas=['car', 'traffic'], car=['traffic', 'gas'], traffic=['car', 'citynight'], airplane=['sky', 'globe', 'sea'], ship=['sea', 'factory'],
            rain=['storm', 'sky', 'crosswalk'], snow=['mountain', 'sky'], sun=['sky', 'sea'], sky=['sun', 'mountain'], storm=['rain', 'sea', 'sky'], sunrise=['sun', 'sea', 'fireworks'], mountain=['sky', 'sunrise'], sea=['sky', 'ship'], restaurant=['cooking', 'coffee'], coffee=['restaurant', 'desk'],
            burger=['restaurant', 'cooking', 'coffee'], cooking=['restaurant', 'market'], pills=['desk', 'gym', 'newspaper'], gym=['running', 'stadium'], study=['books', 'desk', 'office'], books=['study', 'newspaper'], code=['desk', 'phone', 'office'], phone=['code', 'desk'], robot=['code', 'factory'],
            building=['seoul', 'office', 'newspaper'], family=['hands', 'wedding'], dog=['family', 'mountain'], cat=['family', 'desk'], fashion=['makeup', 'shopping'], makeup=['fashion', 'shopping'], fireworks=['seoul', 'citynight', 'crowd'], seoul=['citynight', 'crosswalk'], hands=['family', 'crowd'],
            globe=['airplane', 'newspaper', 'citynight'], farm=['market', 'sky'], wedding=['family', 'hands'], police=['traffic', 'citynight', 'building'])
SPORT = {'baseball', 'soccer', 'basketball', 'volleyball', 'golf', 'swim', 'running', 'stadium', 'gym', 'badminton', 'scoreboard', 'referee', 'gymfloor', 'ski', 'ice', 'stage', 'koreaflag'}
GENERAL = ['citynight', 'crosswalk', 'newspaper', 'phone', 'crowd', 'desk', 'seoul', 'sky']

# ---------- 기사 읽기 ----------
LEWD = re.compile(r'초미니|노출|몸매|아찔|섹시|비키니|각선미|볼륨|관능|야릇|속옷|시스루|글래머')      # 선정적인 제목·문장은 쓰지 않음
OPIN = re.compile(r'사설|칼럼|기고|시론|논설|오피니언|기자수첩|데스크|의 눈|만평|광장')                     # 의견 글은 사실처럼 보일 수 있어 본문을 쓰지 않음
JUNK = re.compile(r'[▷▶◁◀☞♥★☆]|^\S{2,4} ?:|이번 시간|나눠보겠|보겠습니다|말씀|안녕하|여러분|(않|마땅하|필요하|해야 한|야 한|것이|셈이|뿐이|때문이|아닐까)다\.$|기자\s*=|기자$|특파원|@|ⓒ|©|무단|재배포|저작권|구독|제보|사진|그래픽|영상|캡처|제공|클릭|바로가기|좋아요|로그인|댓글|앱 |홈페이지|뉴스레터|광고|이메일|\d{2,3}-\d{3,4}-\d{4}|모습이다|모습\.|포즈|촬영하고')
ANAPH = re.compile(r'^(그는|그녀는|그가|그의|이는|이에|이를|이로|이후|이들|이날|이번|이 |그러나|하지만|그런데|그리고|또한|또 |한편|다만|따라서|특히|앞서|당시|해당|같은|반면|여기에|그래서|즉|실제로|물론|결국|오는 데|것으로|나는|저는|제가|우리는|우리 |이듬해|그해|이번에는|이어 |이와 |이같은|이처럼|이곳|그 |두 사람|양측|다음 달|분출 당시|이때|첫 번째|두 번째|세 번째|첫째|둘째|올해는|올해 |지난해는|최근에는|지금은|현재는|오늘은|이제는)')
RISKY = re.compile(r'논란|의혹|혐의|고소|고발|갑질|폭로|비난|체포|소환|횡령|사기|불법|군부|강행|파문|막말|이혼|열애|피해|발언|보복|규제|정치|위원장|의원|장관|대표팀 감독')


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
    if OPIN.search(n['title']): return []
    try: h = get(n['url'])
    except Exception as e: print('   기사 못 읽음', n['source'], str(e)[:60], flush=True); return []
    if re.search(r'(?is)<title>[^<]*(사설|칼럼|기고|시론|오피니언)', h[:20000]) or re.search(r'/(opinion|column|editorial)/', n['url']): return []
    h = re.sub(r'(?is)<(script|style|noscript|figcaption|table|header|footer|nav|aside|button|form)\b.*?</\1>', ' ', h)
    m = re.search(r'(?is)<(div|article|section)[^>]*(?:id|class|itemprop)=["\'][^"\']*(?:dic_area|articleBody|article-view-content|article_view|articletxt|news_body|article_body|article-body|story-news|news_view|view_con|text_area|newsct_article)[^"\']*["\'][^>]*>(.*)', h)
    body = m.group(2)[:60000] if m else h
    body = re.sub(r'(?i)</(p|div|li|h\d)>|<br\s*/?>', '\n', body); ref = words(n['title']) | words(kw); out = []; pos = 0; seen = 0
    for blk in body.split('\n'):
        blk = norm(blk)
        if len(blk) < 20: continue
        for s in re.split(r'(?<=다\.)\s*', blk):
            s = clean_sent(s); pos += 1
            if not s.endswith('다.') or not 20 <= len(s) <= 112 or JUNK.search(s) or LEWD.search(s) or ANAPH.search(s) or T.SKIP.search(s): continue
            if re.search(r'["“”‘’\'「」]', s) or re.match(r'^[a-z(]', s): continue                  # 따온 말은 앞뒤가 잘리면 뜻이 달라질 수 있어 제외
            if not re.search(r'[가-힣A-Za-z0-9](은|는|이|가|도|께서|에선|에서는|에는) ', s[:38]): continue   # 누가·무엇이 빠진 문장 제외
            ov = len(words(s) & ref)
            if ov < 1: continue
            p = polite(s)
            if not p: continue
            seen += 1; out.append((ov * 2 + (3 if kw.replace(' ', '') in s.replace(' ', '') else 0) + (1.5 if re.search(r'\d', s) else 0) - pos * .06 - (1.5 if len(s) > 74 else 0), p, n['source'], n['url'], pos))
    return sorted(out, key=lambda x: -x[0])[:14]


def more_headlines(kw, have):
    """구글 뉴스에서 같은 일을 다룬 다른 언론사 제목"""
    try: root = ET.fromstring(get('https://news.google.com/rss/search?' + urllib.parse.urlencode(dict(q=kw + ' when:1d', hl='ko', gl='KR', ceid='KR:ko'))).encode())
    except Exception as e: print('   구글 뉴스 못 읽음', str(e)[:60], flush=True); return []
    ref = set().union(*[words(n['title']) for n in have]) - words(kw); out = []
    for it in list(root.iter('item'))[:60]:
        full = it.findtext('title') or ''; t, _, src = full.rpartition(' - ')
        t = head(t)
        if not t or '.' in src or T.SKIP.search(t) or LEWD.search(t) or OPIN.search(full) or not re.search(r'[가-힣]{4}', t) or not 14 <= len(t) <= 52: continue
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


ROLE = [('앞으로는?', r'예정|계획|전망|방침|내년|올해부터|다음 달|앞으로|나설|추진한다|목표'), ('왜 그럴까?', r'때문|위해|따라|배경|이유|원인|덕분|영향'), ('어떤 반응일까?', r'밝혔|말했|설명했|강조했|반발|우려|환영|평가|기대'),
        ('숫자로 보면', r'\d[\d,.]*\s?(%|퍼센트|만|억|조|원|명|배|건|위|점|회|개|km|도)'), ('자세히 보면', r'.')]


def proper(it):
    k = it['kw']
    if re.search('[a-z]', k):
        for n in it['news']:
            m = re.search(re.escape(k.split()[0]), n['title'], re.I)
            if m: return k.replace(k.split()[0], m.group(0), 1)
    return k


def plan(rank, it):
    """자동 구성: 표지 + 이야기 6장 + 정리. 한 가지 사건만 다룸(서로 다른 소식을 섞지 않음)"""
    kw = it['kw']; news = [n for n in it['news'] if re.search(r'[가-힣]{3}', n['title'])]
    hit = lambda t: any(k in t.replace(' ', '') for k in [kw.replace(' ', '')] + [w for w in kw.split() if len(w) >= 2])
    okh = lambda t: t and not LEWD.search(t) and not OPIN.search(t)
    rel = any(hit(n['title']) for n in news); arts = []
    for n in news:
        a = [x for x in read_article(n, kw) if not rel or hit(n['title']) or hit(x[1])]; arts.append((n, a, (min(len(a), 6) + (4 if hit(n['title']) else 0) + (2 if n is it['news'][0] else 0)) if okh(n['title']) else -1))
    arts.sort(key=lambda x: -x[2]); main = arts[0] if arts else None; facts = []; story = []
    if main:
        ref = words(main[0]['title']) | set().union(*[words(x[1]) for x in main[1][:5]] or [set()]); ref -= words(kw)
        story = [main] + [x for x in arts[1:] if x[2] >= 0 and len(words(x[0]['title']) & ref) >= 2]                     # 같은 사건을 다룬 기사만
        for k, (n, a, _) in enumerate(story):
            got = []
            for x in a:
                if len(got) >= (5 if k == 0 else 3) or len(facts) + len(got) >= 10: break                                 # 한 기사에서 너무 많이 옮기지 않음
                if not any(near(x[1], f[1]) for f in facts + got): got.append(x)
            facts += sorted(got, key=lambda x: x[4])
    heads = [(head(n['title']), n['source']) for n, a, sc in story]; heads = [h for h in heads if okh(h[0])]
    more = [h for h in more_headlines(kw, [n for n, a, sc in story] or news) if not any(near(h[0], x[0]) for x in heads)]
    if not heads: heads = more[:1]; more = more[1:]
    L = [dict(kind='cover', kick='', head=kw, body=heads[0][0] if heads else '지금 많은 사람이 찾아보고 있어요', src=heads[0][1] if heads else '')]
    N = 6; extra = max(0, len(facts) - N); i = 0; seen = {'무슨 일이야?'}
    while i < len(facts) and len(L) < N + 1:
        f = facts[i]; bd = ''; i += 1
        if extra > 0 and i < len(facts) and facts[i][2] == f[2] and len(f[1]) + len(facts[i][1]) <= 190:
            g = facts[i]; i += 1; extra -= 1; bd = g[1]
        if len(L) == 1: kick = '무슨 일이야?'
        else:
            kick = next((k for k, rx in ROLE if re.search(rx, f[1]) and k not in seen), None) or ('조금 더 알아보면' if '조금 더 알아보면' not in seen else '이것도 알아 두세요' if '이것도 알아 두세요' not in seen else '한 걸음 더')
        seen.add(kick); L.append(dict(kind='fact', kick=kick, head=f[1], body=bd, src=f[2]))
    for h, src in heads[1:] + more:
        if len(L) >= N + 1: break
        if not any(near(h, c['head']) for c in L): L.append(dict(kind='head', kick='다른 보도는?', head=h, body='', src=src))
    oth = [proper(x) for x in T.TRENDS if x['kw'].lower().replace(' ', '') != kw.lower().replace(' ', '')][:4]
    if len(L) < N + 1 and oth: L.append(dict(kind='fact', kick='함께 뜨는 검색어', head=' '.join('#' + o.replace(' ', '') for o in oth), body='지금 구글 트렌드에서 함께 많이 찾는 말이에요.', src='Google Trends', say='지금 함께 뜨는 검색어는 ' + ', '.join(oth[:3]) + '입니다.'))
    bl = [h[0] for h in heads[:1]] + [c['head'] for c in L[1:] if c['kind'] == 'fact' and len(c['head']) <= 42 and not c['head'].startswith('#')]
    if len(bl) < 3: bl += [c['head'] for c in L[1:] if c['kind'] == 'head']
    L.append(dict(kind='sum', kick='한눈에 정리', bullets=bl[:3], head='여러분은 어떻게 보셨나요?', body='', src=''))
    return L


def speech(c, kw):
    if c.get('say'): return c['say']
    if c['kind'] == 'cover': return f"{kw}. {c['body']}"
    if c['kind'] == 'sum': return '한눈에 정리합니다. ' + ' '.join(b.rstrip('.') + '.' for b in c['bullets']) + ' ' + c['head']
    if c['kind'] == 'head': return f"{c['src']} 보도입니다. {c['head']}."
    return (c['head'].rstrip('.') + '. ' + c['body']).strip()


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
    if main and main[0] in SPORT: lib = {k: v for k, v in lib.items() if k != 'gym'} if 'gym' not in main else lib
    def take(ks):
        for again in (False, True):                                       # 다른 편에서 쓴 사진은 정말 모자랄 때만 다시
            for k in ks:
                f = [p for p in lib.get(k, []) if p.name not in loc and (again or p.name not in used)]
                if f: p = rg.choice(f); loc.add(p.name); used.add(p.name); return p
    for i, c in enumerate(L):
        w = c.get('photo')
        if w and (PH / (w + '.jpg')).exists(): loc.add(w + '.jpg'); used.add(w + '.jpg'); out.append(PH / (w + '.jpg')); continue
        own = [w] if w in lib else []
        if c['kind'] in ('fact', 'head'): a, b = score(c['head']), score(c['body']); own += a + [k for k in b if k not in a]
        if main and main[0] in SPORT: own = [k for k in own if k in SPORT]                     # 스포츠 소식에는 스포츠 사진만
        own = own[:1] + sorted(own[1:], key=lambda k: k not in main)
        order = (main if c['kind'] == 'cover' else own[:3] + ([main[0]] + [k for k in main[1:] if k in SPORT] if main and main[0] in SPORT else main[i % max(1, len(main)):] + main)); order = list(order) + [y for k in order[:3] for y in NEAR.get(k, [])]
        g = [k for k in GENERAL if k in lib]; rg.shuffle(g); out.append(take(order + g + list(lib)))
    return out


# ---------- 그리기 ----------
def cover_fit(p, w, h, z=1.0):
    im = Image.open(p).convert('RGB'); s = max(w * z / im.width, h * z / im.height); im = im.resize((math.ceil(im.width * s), math.ceil(im.height * s)), Image.LANCZOS)
    x, y = (im.width - int(w * z)) // 2, (im.height - int(h * z)) // 2; return im.crop((x, y, x + int(w * z), y + int(h * z)))


def shade(top):
    """글자가 시작되는 높이부터 아래를 어둡게 — 사진은 위쪽에서 최대한 잘 보이게"""
    y = np.arange(H); a = 10 + 245 * np.clip((y - (top - 190)) / 330, 0, 1) ** .8 + 84 * np.clip((Y0 + 170 - y) / 300, 0, 1); a = np.clip(a, 0, 255)
    im = np.zeros((H, W, 4), np.uint8); im[..., 0], im[..., 1], im[..., 2] = 8, 10, 18; im[..., 3] = a[:, None]; return Image.fromarray(im)


def photo_h(top): return int(min(H, max(1060, top + 210)))               # 사진이 차지하는 높이: 글자가 시작되는 곳 조금 아래까지


def on_dark(ph):
    o = Image.new('RGB', (W, H), (8, 10, 18)); o.paste(ph, (0, 0)); return o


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


def fit(d, text, sizes, maxw, maxl, bold=True):
    for s in sizes:
        ls = wrap(d, text, T.F(s, bold), maxw)
        if len(ls) <= maxl: break
    if len(ls) > 1 and len(ls[-1]) <= 3 and '\n' not in text:                   # 마지막 줄에 한두 글자만 남지 않게
        for w in range(maxw - 40, maxw - 320, -40):
            l2 = wrap(d, text, T.F(s, bold), w)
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
    """사진 위에 올라가는 글자층 (투명) → (그림, 글자가 시작되는 높이)"""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); M = 72; MW = W - 2 * M; B = Y1 - 84; kw = it['kw']; key = [k for k in [kw] + c.get('key', []) if k]
    chip = it.get('chip') or f'오늘의 이슈 {rank}'; f = T.F(34); w = d.textlength(chip, font=f)
    d.rounded_rectangle([M, Y0 + 50, M + w + 44, Y0 + 108], 29, fill=acc); d.text((M + 22, Y0 + 79), chip, font=f, fill=(16, 18, 26), anchor='lm')
    if c['kind'] != 'cover': d.text((M + w + 62, Y0 + 79), kw[:16], font=T.F(34), fill=(255, 255, 255), anchor='lm', stroke_width=2, stroke_fill=(0, 0, 0, 110))
    d.text((W - M, Y0 + 79), f'{i + 1} / {n}', font=T.F(32), fill=(255, 255, 255), anchor='rm', stroke_width=2, stroke_fill=(0, 0, 0, 110))
    d.text((M, B + 30), ('출처 ' + c['src'] + ' · ' if c['src'] else '') + (c.get('note') or '사진은 자료사진'), font=T.F(26, False), fill=(205, 211, 226), anchor='ls'); y = B - 34
    def para(text, sizes, maxl, lh, fill, bold=True, keys=()):
        nonlocal y
        s, ls = fit(d, text, sizes, MW, maxl, bold)
        for k, l in enumerate(reversed(ls)):
            if bold: line(d, M, y - k * s * lh, l, s, fill, keys, acc)
            else: d.text((M, y - k * s * lh), l, font=T.F(s, False), fill=fill, anchor='ls')
        y -= (len(ls) - 1) * s * lh + s
    def kick(t):
        nonlocal y
        y -= 34; f = T.F(40); w = d.textlength(t, font=f); d.rounded_rectangle([M, y - 62, M + w + 46, y + 8], 16, fill=(255, 255, 255)); d.text((M + 23, y - 27), t, font=f, fill=(16, 18, 26), anchor='lm'); y -= 62
    if c['kind'] == 'cover':
        if it.get('tv'): t = f'구글 트렌드 검색량 {it["tv"]:,}회 이상'; d.text((M, y), t, font=T.F(32, False), fill=(214, 220, 234), anchor='ls'); y -= 62
        para(c['body'], [64, 58, 52, 46], 4, 1.3, (255, 255, 255)); y -= 38; d.rounded_rectangle([M, y, M + 110, y + 11], 5, fill=acc); y -= 34
        para(c['head'], [164, 140, 118, 98, 82], 2, 1.14, acc)
    elif c['kind'] == 'sum':
        d.rounded_rectangle([M, y - 84, M + 520, y + 12], 48, fill=acc); d.text((M + 260, y - 36), '구독하고 내일도 받아보기', font=T.F(39), fill=(16, 18, 26), anchor='mm'); y -= 128
        para(c['head'], [56, 50, 44], 2, 1.28, acc); y -= 52
        for k in range(len(c['bullets']) - 1, -1, -1):
            s, ls = fit(d, c['bullets'][k], [46, 42, 38], MW - 74, 3); yb = y
            for j, l in enumerate(reversed(ls)): line(d, M + 74, y - j * s * 1.32, l, s, (255, 255, 255), key, acc)
            y -= (len(ls) - 1) * s * 1.32; d.ellipse([M, y - 46, M + 52, y + 6], fill=(255, 255, 255)); d.text((M + 26, y - 20), str(k + 1), font=T.F(32), fill=(16, 18, 26), anchor='mm'); y -= s + 34
        y += 20; kick(c['kick'])
    else:
        if c['body']: para(c['body'], [43, 40, 37], 6, 1.44, (226, 231, 243), False); y -= 34
        txt = c['head'] if c['kind'] == 'fact' or re.search('[“”"]', c['head']) else '“' + c['head'] + '”'
        para(txt, [80, 74, 68, 62, 56, 50, 46], 4 if c['body'] else 5, 1.28, (255, 255, 255), True, key); kick(c['kick'])
    return im, int(y)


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
    acc = ACC[(rank - 1) % len(ACC)]; n = len(L); shs = []; base, over = [], []
    for i, c in enumerate(L):
        ov, top = overlay(i, c, rank, it, acc, n); over.append(ov); shs.append(shade(top)); sh = shs[-1]; b = cover_fit(ph[i], W, photo_h(top), 1.12); base.append(b)
        still = Image.alpha_composite(on_dark(cover_fit(ph[i], W, photo_h(top))).convert('RGBA'), sh); still.alpha_composite(over[-1]); still.convert('RGB').crop((0, Y0, W, Y1)).save(od / f'{name}_{i + 1}.jpg', quality=90)
    tmp = od / (name + '.tmp'); tmp.mkdir(exist_ok=True); sc = []; voice = []; t = .1
    for i, c in enumerate(L):
        a = T.tts(speech(c, it['kw']), tmp / f'{i}.mp3'); d_ = max(2.6, len(a) / 44100 + (.55 if i < n - 1 else 1.1)); voice.append((t + .18, a)); sc.append((t if i else 0, t + d_)); t += d_
    dur = t; N = int(dur * 44100); mix = music(N, rank) * .55
    for t0, a in voice: k = int(t0 * 44100); a = a[:max(0, N - k)]; mix[k:k + len(a)] += a * .95
    mix *= .89 / max(1e-6, np.abs(mix).max()); (tmp / 'a.raw').write_bytes((mix * 32767).astype(np.int16).tobytes())
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', str(tmp / 'a.raw'),
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', str(od / f'{name}.mp4')], stdin=subprocess.PIPE)
    def frame(i, tt):
        s, e = sc[i]; x = max(0, min(1, (tt - s) / (e - s))); b = base[i]; hh = int(b.height / 1.12); mx, my = b.width - W, b.height - hh; z = x if i % 2 == 0 else 1 - x
        fx, fy = mx * z, my * (.5 + .3 * (z - .5)); im = on_dark(b.transform((W, hh), Image.AFFINE, (1, 0, fx, 0, 1, fy), Image.BILINEAR)).convert('RGBA'); im.alpha_composite(shs[i])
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
def texts(rank, it, L, day):
    """유튜브 제목·설명·태그 + 인스타 글 + 네이버 블로그 글"""
    kw = it['kw']; hook = L[0]['body']; m, d = int(day[5:7]), int(day[8:10]); tag = re.sub(r'[^가-힣A-Za-z0-9]', '', kw)
    title = f'{kw} 왜 화제일까? | {hook}'
    if len(title) > 88: title = title[:87].rsplit(' ', 1)[0] + '…'
    title = title.replace(' #shorts', '') + ' #shorts'; body_ = [c for c in L[1:-1]]; links = [f'· {n["source"]}: {n["url"]}' for n in it['news'] if n.get('url')]
    srcs = list(dict.fromkeys(s.strip() for c in L for s in c['src'].split(',') if s.strip() and s.strip() != 'Google Trends')) or [n['source'] for n in it['news']]
    tags = list(dict.fromkeys([kw, tag] + [w for w in T.keywords(it) if not re.search(r'\d|[한한는된던할운은]$|다시$|이번', w)][:4] + ['오늘의이슈', '카드뉴스', '이슈정리', '오늘뉴스', '1분뉴스', 'shorts'])); note = '※ 사진은 이해를 돕는 자료사진(자유 이용)이며 실제 인물·현장이 아닐 수 있습니다.'
    how = '※ 기사 내용을 자동으로 정리하고 AI 음성으로 읽은 영상입니다.'
    yt = [f'📌 {m}월 {d}일 오늘의 이슈: {kw}', hook, ''] + [f'✔️ {c["head"]}' for c in body_] + ['', '📰 참고한 기사'] + links + ['', '💬 ' + L[-1]['head'] + ' 댓글로 남겨 주세요.', '🔔 구독하면 매일 오늘의 이슈를 카드뉴스로 받아 볼 수 있어요.', '', how, note, '', f'#{tag} #오늘의이슈 #카드뉴스 #shorts']
    ht = list(dict.fromkeys(['#' + re.sub(r'[^가-힣A-Za-z0-9]', '', t) for t in [kw] + [t for t in tags if t != kw]]))[:3] + ['#오늘의이슈', '#카드뉴스']
    ig = [f'{kw} | {hook}', ''] + [f'{k}️⃣ {c["head"]}' for k, c in enumerate(body_, 1)] + ['', '💬 ' + L[-1]['head'], '📌 나중에 다시 보려면 저장해 두세요.', '', '출처: ' + ', '.join(srcs), note, '', ' '.join(ht[:5])]
    bt = f'{kw} 왜 화제일까? {hook}'[:60]; intro = f'{m}월 {d}일, {kw} 소식을 카드뉴스 {len(L)}장으로 정리했습니다.'
    bg = [intro, '', '[사진 1]', '']
    for k, c in enumerate(body_, 2): bg += [f'[사진 {k}]', f'■ {c["kick"]}', c['head'], c['body'], ''] if c['body'] else [f'[사진 {k}]', f'■ {c["kick"]}', c['head'], '']
    bg += [f'[사진 {len(L)}]', '■ 한눈에 정리'] + [f'{k}. {b}' for k, b in enumerate(L[-1]['bullets'], 1)] + ['', L[-1]['head'] + ' 댓글로 의견을 남겨 주세요.', '', '참고한 기사'] + links + ['', note, '', ' '.join('#' + re.sub(r'[^가-힣A-Za-z0-9]', '', t) for t in tags if t != 'shorts')]
    return dict(title=title, desc='\n'.join(yt).strip(), tags=', '.join(t for t in tags if t), insta='\n'.join(ig).strip(), blog_title=bt, blog='\n'.join(bg).strip())


def auto_pick(pick):
    """이야기 8장이 꽉 차는 주제부터 고름 (순위 순서는 유지)"""
    full, thin = [], []
    for it in pick:
        it = dict(it, kw=proper(it)); it['plan'] = plan(1, it); (full if len(it['plan']) >= 8 and sum(c['kind'] == 'fact' for c in it['plan']) >= 4 else thin).append(it)
        if len(full) >= CARDS: break
    full += sorted(thin, key=lambda x: -len(x['plan']))[:max(0, CARDS - len(full))]; return full[:CARDS]


def make_cards(mod, pick, od, day):
    global T; T = mod; res = []; used = set(); 
    for rank, it in enumerate(auto_pick(pick), 1):
        try:
            L = it['plan']; ph = pick_photos(L, it, f'{day}-{rank}', used); name = f'card{rank:02d}'; dur = render(rank, it, L, ph, od, name)
            res.append(dict(rank=rank, keyword=it['kw'], traffic=it['traffic'], file=f'{name}.mp4', images=[f'{name}_{i + 1}.jpg' for i in range(len(L))], sec=round(dur, 1), photos=[p.stem for p in ph],
                            warn=bool(RISKY.search(' '.join([it['kw']] + [n['title'] for n in it['news']]))), slides=[dict(kick=c['kick'], head=c['head'], body=c['body'], src=c['src']) for c in L], **texts(rank, it, L, day)))
            print(f'카드 {rank}. {it["kw"]} {len(L)}장 → {name}.mp4 {dur:.1f}s {[p.stem for p in ph]}', flush=True)
        except Exception as e:
            import traceback; traceback.print_exc(); print('카드뉴스 실패 (클립은 그대로 진행):', it['kw'], e, flush=True)
            for f in od.glob(f'card{rank:02d}*'):
                if f.is_file(): f.unlink()
                else:
                    for g in f.iterdir(): g.unlink()
                    f.rmdir()
    return res


if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else 'out'); sys.argv = sys.argv[:1]
    sys.path.insert(0, str(HERE)); import make_trend_clips as M
    M.TRENDS = M.fetch_trends(); od = out / M.DAY; od.mkdir(parents=True, exist_ok=True); r = make_cards(M, M.TRENDS, od, M.DAY)
    (od / 'cards.json').write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding='utf-8')
