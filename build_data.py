import json,re,random,collections
from opencc import OpenCC
cc=OpenCC('s2tw')
kj=json.load(open('kanji.json'))
known={k for k,v in kj.items() if v.get('jlpt_new') in (3,4,5)}
isk=lambda c:'\u4e00'<=c<='\u9fff'
kata2hira=lambda s:''.join(chr(ord(c)-0x60) if '\u30a1'<=c<='\u30f6' else c for c in s)
# tatoeba
jpn={};
for l in open('jpn_sentences.tsv',encoding='utf8'):
    i,_,t=l.rstrip('\n').split('\t'); jpn[int(i)]=t
cmn={}
for l in open('cmn_sentences.tsv',encoding='utf8'):
    i,_,t=l.rstrip('\n').split('\t'); cmn[int(i)]=t
links=collections.defaultdict(list)
for l in open('jpn-cmn_links.tsv'):
    a,b=l.split(); 
    if int(a) in jpn and int(b) in cmn: links[int(a)].append(int(b))
trans={}
for l in open('jpn_transcriptions.tsv',encoding='utf8'):
    i,lang,sc,user,t=l.rstrip('\n').split('\t')
    if sc=='Hrkt': trans.setdefault(int(i),t)
def kana_of(t):
    return re.sub(r'\[([^\]]+)\]',lambda m:''.join(m.group(1).split('|')[1:]),t)
def plain_of(t):
    return re.sub(r'\[([^\]]+)\]',lambda m:m.group(1).split('|')[0],t)
EXCL={'私は神を殺した。','神はゾウです。','雪みたい。','冷たいなあ。'}
OVR={'両':'兩個都要，這可辦不到啊。','向':'我家的方向朝南。','米':'日本人以米飯和魚為主食。','全':'全部都說明了嗎？','乗':'喝了酒就別開車。','幸':'他很幸福。','面':'看起來很有趣！','説':'試著說明看看。','財':'她把全部財產都給了他。','得':'我擅長做菜。','寄':'要尊敬年長的人。','眠':'我好想睡。','幾':'她問了他幾個問題。','迎':'我在東京車站接他。','満':'要讓大家都滿意很難。','平':'沒有什麼比和平更重要。','酒':'酒後吐真言。'}
pool=[]
for i,t in jpn.items():
    if i not in links or i not in trans: continue
    if not (5<=len(t)<=26): continue
    if re.search(r'[A-Za-z0-9０-９]',t): continue
    if plain_of(trans[i])!=t: continue
    ks=[c for c in t if isk(c)]
    unk=sum(1 for c in ks if c not in known)
    pool.append((i,t,unk))
print('pool',len(pool))
rows=[l.rstrip('\n').split('|') for l in open('zh1.txt',encoding='utf8')]
def stem(w,r):
    # strip trailing kana of word & same count from reading
    m=re.search(r'[\u3040-\u309f]+$',w)
    if m and len(m.group())<len(w):
        n=len(m.group()); 
        # keep first okurigana char if stem would be only kanji? keep stem as kanji-part
        return w[:-n], r[:-n] if r.endswith(m.group()) else r
    return w,r
def find(k,words):
    best=None
    for w,r in words:
        sw,sr=stem(w,r)
        cands=[]
        for i,t,unk in pool:
            if sw in t:
                ka=kana_of(trans[i])
                if sr in ka and ka.count('[')==0:
                    if t in EXCL: continue
                cands.append((unk,len(t),i))
        cands.sort()
        for unk,L,i in cands[:1]:
            sc=(unk,L)
            if best is None or sc<best[0]: best=(sc,i,w)
        if best and best[0][0]==0: break
    return best
out=[]
nosent=[]
for r in rows:
    k=r[0]; v=kj[k]
    words=[w.split(',') for w in r[2:]]
    on=[x for x in v['readings_on'] if len(x)<=3][:3]
    kun=[x for x in v['readings_kun'] if '-' not in x][:4]
    b=find(k,[(w[0],w[1]) for w in words])
    ex=None
    if b:
        (unk,L),i,w=b
        zh=cc.convert(cmn[links[i][0]]) if len(links[i])==1 else cc.convert(min((cmn[x] for x in links[i]),key=len))
        zh=re.sub(r'\s+(?=[，。！？])','',zh.replace('\u200b','')).strip()
        zh=OVR.get(k,zh)
        ex=dict(id=i,jp=trans[i],zh=zh,unk=unk)
    else: nosent.append(k)
    out.append(dict(k=k,on=on,kun=kun,zh=r[1],w=[dict(w=a,r=b,zh=c) for a,b,c in words],s=ex,strokes=v['strokes']))
json.dump(out,open('kanji_n3.json','w'),ensure_ascii=False,indent=0)
print(len(out),'nosent',nosent, 'unk>0',sum(1 for o in out if o['s'] and o['s']['unk']>0))
