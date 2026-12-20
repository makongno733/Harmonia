"""歌词 → Chiaki(DiffSinger) 音素。英语用 CMUdict，法语用规则，中文用拼音，日语用假名/罗马音。

只做「拼写到音素」，不做韵律；准确度取决于词典与规则覆盖。
"""
import os, re

HERE = os.path.dirname(os.path.abspath(__file__))
CMUDICT = os.path.join(HERE, 'cmudict.dict')
if not os.path.isfile(CMUDICT):
    CMUDICT = os.path.join(HERE, '..', 'installers', 'g2p', 'cmudict.dict')

ARPABET = {
 'AA':'aa','AE':'ae','AH':'ah','AO':'ao','AW':'aw','AX':'ax','AY':'ay','EH':'eh','ER':'er','EY':'ey',
 'IH':'ih','IY':'iy','OW':'ow','OY':'oy','UH':'uh','UW':'uw',
 'B':'b','CH':'ch','D':'d','DH':'dh','DX':'dx','F':'f','G':'g','HH':'','JH':'jh','K':'k','L':'l','M':'m',
 'N':'n','NG':'ng','P':'p','R':'r','S':'s','SH':'sh','T':'t','TH':'th','V':'v','W':'w','Y':'y','Z':'z','ZH':'zh',
 'DR':'dr','TR':'tr'
}

_cmu = None

def cmu_lookup(word):
    """返回 ARPAbet 列表（去重音数字），查不到返回 None。"""
    global _cmu
    if _cmu is None:
        _cmu = {}
        try:
            with open(CMUDICT, encoding='utf-8', errors='ignore') as handle:
                for line in handle:
                    line = line.split('#')[0].strip()
                    if not line:
                        continue
                    parts = line.split()
                    word_key = parts[0].lower().rstrip('(0123456789)')
                    phones = [re.sub(r'\d', '', item).upper() for item in parts[1:]]
                    _cmu.setdefault(word_key, phones)
        except OSError:
            _cmu = {}
    key = re.sub(r"[^a-z']", '', word.lower())
    if not key:
        return None
    phones = _cmu.get(key)
    if phones is None and key.endswith("'s"):
        phones = _cmu.get(key[:-2])
    return phones

def english(words):
    out = []
    for word in words:
        phones = cmu_lookup(word)
        if phones is None:
            # 词典没有：按字母粗略切音
            out.extend(fallback_letters(word))
            continue
        for phone in phones:
            mapped = ARPABET.get(phone)
            if mapped:
                out.append(mapped)
    return out

def fallback_letters(word):
    word = re.sub(r'[^a-z]', '', word.lower())
    vowels = 'aeiouy'
    out = []
    for index, char in enumerate(word):
        nxt = word[index+1] if index+1 < len(word) else ''
        if char in vowels:
            if char == 'a': out.append('ah')
            elif char == 'e': out.append('eh')
            elif char == 'i': out.append('ih')
            elif char == 'o': out.append('ao')
            elif char == 'u': out.append('uh')
            else: out.append('iy' if index == len(word)-1 else 'ih')
        elif char == nxt:
            continue  # 双写辅音只发一次
        else:
            out.append({'c':'k','q':'k','x':'k','j':'jh','y':'y'}.get(char, char))
    return out

# —— 法语：字素 → 音素（按最长匹配） ——
FR_RULES = [
 ('eau','oh'),('eaux','oh'),('ain','in'),('ein','in'),('oin','w in'),('aim','in'),('eim','in'),
 ('an','en'),('am','en'),('en','en'),('em','en'),('on','on'),('om','on'),('in','in'),('im','in'),('un','in'),('um','in'),
 ('ou','ou'),('oi','w a'),('au','oh'),('eu','oe'),('oeu','oe'),('œu','oe'),
 ('ai','eh'),('ei','eh'),('é','ee'),('è','eh'),('ê','eh'),('ë','eh'),('à','ah'),('â','ah'),('ù','uy'),('û','uy'),('ô','oh'),('î','ee'),('ï','ee'),('ü','uy'),
 ('ch','sh'),('sh','sh'),('ph','f'),('gn','n y'),('qu','k'),('cq','k'),('ss','s'),('ll','l'),('tt','t'),('nn','n'),('mm','m'),('pp','p'),('bb','b'),('dd','d'),('ff','f'),('gg','g'),('rr','r'),
 ('c','k'),('ç','s'),('g','g'),('j','j'),('s','s'),('z','z'),('t','t'),('d','d'),('n','n'),('m','m'),('l','l'),('r','r'),('f','f'),('v','v'),('b','b'),('p','p'),('k','k'),('h',''),
 ('x','k s'),('y','y'),('w','w'),
 ('a','ah'),('e','uh'),('i','ee'),('o','oh'),('u','uy')
]
SILENT_FINAL = set('stdxzpeg')
FR_NASALS = {'ain', 'ein', 'oin', 'aim', 'eim', 'an', 'am', 'en', 'em', 'on', 'om', 'in', 'im', 'un', 'um'}
FR_VOWELS = set('aeiouyàâäéèêëîïôöùûüÿœ')

def french(words):
    out = []
    for word in words:
        text = word.lower()
        text = re.sub(r'[^a-zàâäéèêëîïôöùûüÿœç\'’-]', '', text)
        if not text:
            continue
        if text.endswith('ent') and any(char in FR_VOWELS for char in text[:-3]):
            text = text[:-3]
        elif text.endswith('es') and len(text) > 3:
            text = text[:-1]
        if text.endswith('er') and len(text) > 3:
            text = text[:-2] + 'é'
        if text and text[-1] in SILENT_FINAL - {'e'} and len(text) > 2:
            text = text[:-1]
        index = 0
        while index < len(text):
            if text[index:] == 'e' and len(text) > 2:
                break
            for size in (4, 3, 2, 1):
                piece = text[index:index+size]
                following = text[index+size:index+size+1]
                if piece in FR_NASALS and following and (following in FR_VOWELS or following == piece[-1]):
                    continue
                rule = next((item for item in FR_RULES if item[0] == piece), None)
                if rule:
                    out.extend(rule[1].split())
                    index += size
                    break
            else:
                index += 1
    return out

# —— 中文：拼音 → 声母 + 韵母（映射到 Chiaki zh 音素） ——
ZH_INITIALS = ['zh','ch','sh','b','p','m','f','d','t','n','l','g','k','h','j','q','x','r','z','c','s','y','w']
ZH_FINALS = {
 'a':['a'], 'o':['o'], 'e':['e'], 'ai':['ai'], 'ei':['ei'], 'ao':['ao'], 'ou':['ou'], 'er':['er'],
 'an':['a','N'], 'en':['e','N'], 'ang':['a','ng'], 'eng':['e','ng'], 'ong':['o','ng'],
 'i':['i'], 'ia':['ia'], 'ie':['iE'], 'iao':['i','ao'], 'iu':['i','ou'], 'ian':['iE','N'], 'in':['i','N'], 'iang':['i','a','ng'], 'ing':['i','ng'], 'iong':['i','o','ng'],
 'u':['u'], 'ua':['ua'], 'uo':['uo'], 'uai':['u','ai'], 'ui':['u','ei'], 'uan':['ua','N'], 'un':['u','N'], 'uang':['u','a','ng'], 'ueng':['u','e','ng'],
 'v':['v'], 've':['vE'], 'van':['vE','N'], 'vn':['v','N'], 'ue':['vE'],
}

def zh_syllable(text):
    plain = re.sub(r'[^a-zv]', '', text.lower())
    if not plain:
        return []
    initial = next((item for item in ZH_INITIALS if plain.startswith(item)), '')
    final = plain[len(initial):]
    # 整体认读
    if plain in ('zhi','chi','shi','ri'):
        return [initial, 'ir']
    if plain in ('zi','ci','si'):
        return [plain[0], 'iz']
    if plain in ('yi','wu','yu','ye','yue','yuan','yin','ying','yun'):
        special = {'yi':['i'],'wu':['u'],'yu':['v'],'ye':['iE'],'yue':['vE'],'yuan':['vE','N'],'yin':['i','N'],'ying':['i','ng'],'yun':['v','N']}
        return special[plain]
    parts = []
    if initial:
        if initial in ('y','w'):
            # y/w 已经写进韵母
            final = plain
            initial = ''
        else:
            parts.append(initial)
    if initial in ('j', 'q', 'x') and final.startswith('u'):
        final = 'v' + final[1:]
    mapped = ZH_FINALS.get(final)
    if mapped is None:
        # 退回逐字母
        mapped = [final] if final else []
    return parts + mapped

def chinese(words):
    out = []
    for word in words:
        out.extend(zh_syllable(word))
    return out

KANA = {
 'あ':'a','い':'i','う':'u','え':'e','お':'o','か':'k a','き':'k i','く':'k u','け':'k e','こ':'k o',
 'さ':'s a','し':'sh i','す':'s u','せ':'s e','そ':'s o','た':'t a','ち':'ch i','つ':'ts u','て':'t e','と':'t o',
 'な':'n a','に':'n i','ぬ':'n u','ね':'n e','の':'n o','は':'h a','ひ':'h i','ふ':'f u','へ':'h e','ほ':'h o',
 'ま':'m a','み':'m i','む':'m u','め':'m e','も':'m o','や':'y a','ゆ':'y u','よ':'y o','ら':'r a','り':'r i',
 'る':'r u','れ':'r e','ろ':'r o','わ':'w a','を':'o','ん':'N','が':'g a','ぎ':'g i','ぐ':'g u','げ':'g e','ご':'g o',
 'ざ':'z a','じ':'j i','ず':'z u','ぜ':'z e','ぞ':'z o','だ':'d a','ぢ':'j i','づ':'z u','で':'d e','ど':'d o',
 'ば':'b a','び':'b i','ぶ':'b u','べ':'b e','ぼ':'b o','ぱ':'p a','ぴ':'p i','ぷ':'p u','ぺ':'p e','ぽ':'p o'
}
ROMAJI = {v.replace(' ','') if ' ' in v else k: k for k, v in []}  # placeholder
ROMAJI = {'a':'a','i':'i','u':'u','e':'e','o':'o','ka':'k a','ki':'k i','ku':'k u','ke':'k e','ko':'k o',
 'sa':'s a','shi':'sh i','su':'s u','se':'s e','so':'s o','ta':'t a','chi':'ch i','tsu':'ts u','te':'t e','to':'t o',
 'na':'n a','ni':'n i','nu':'n u','ne':'n e','no':'n o','ha':'h a','hi':'h i','fu':'f u','he':'h e','ho':'h o',
 'ma':'m a','mi':'m i','mu':'m u','me':'m e','mo':'m o','ya':'y a','yu':'y u','yo':'y o','ra':'r a','ri':'r i',
 'ru':'r u','re':'r e','ro':'r o','wa':'w a','n':'N','ga':'g a','gi':'g i','gu':'g u','ge':'g e','go':'g o',
 'za':'z a','ji':'j i','zu':'z u','ze':'z e','zo':'z o','da':'d a','de':'d e','do':'d o','ba':'b a','bi':'b i',
 'bu':'b u','be':'b e','bo':'b o','pa':'p a','pi':'p i','pu':'p u','pe':'p e','po':'p o'}

def japanese(text):
    text = str(text or '').strip()
    if not text:
        return ['SP']
    if all(ch in KANA or ch in 'ゃゅょ' for ch in text):
        seq = []
        index = 0
        while index < len(text):
            if index + 1 < len(text) and text[index+1] in 'ゃゅょ' and text[index] in KANA:
                base = KANA[text[index]].split()[0]
                small = {'ゃ':'a','ゅ':'u','ょ':'o'}[text[index+1]]
                seq.extend([base + 'y', small])
                index += 2
                continue
            seq.extend(KANA.get(text[index], 'a').split())
            index += 1
        return seq or ['SP']
    low = text.lower()
    seq, index = [], 0
    while index < len(low):
        for size in (3, 2, 1):
            piece = low[index:index+size]
            if piece in ROMAJI:
                seq.extend(ROMAJI[piece].split())
                index += size
                break
        else:
            index += 1
    return seq or ['SP']


def phonemes(text, language):
    words = [item for item in re.split(r'[\s,，、;；/]+', str(text or '').strip()) if item]
    if language == 'ja':
        out = []
        for word in words:
            out.extend(japanese(word))
        return out or ['SP']
    if language == 'zh':
        return chinese(words) or ['SP']
    if language == 'en':
        return english(words) or ['SP']
    if language == 'fr':
        return french(words) or ['SP']
    return [str(text)] or ['SP']
