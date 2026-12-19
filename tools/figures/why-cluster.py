import math
F="font-family=\"-apple-system,'Hiragino Sans','Noto Sans JP',sans-serif\""
INK="#1c2430"; DIM="#5b6878"; BLUE="#1f6feb"; GREEN="#1a7f37"; RED="#c62828"; PUR="#7a3fc4"; SOFT="#f8fafc"
COL=["#1f6feb","#1a7f37","#b35900","#7a3fc4","#0e7490"]
def svg(w,h,body,label): return f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" {F} role="img" aria-label="{label}"><rect width="{w}" height="{h}" rx="16" fill="{SOFT}"/>{body}</svg>'
def relay(x,y,t,stroke=INK,fill="#fff",w=78,h=44,fs=20,dead=False):
    s=f'<rect x="{x-w/2}" y="{y-h/2}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="2.5"/><text x="{x}" y="{y+7}" text-anchor="middle" font-size="{fs}" font-weight="700" fill="{INK}">{t}</text>'
    if dead: s+=f'<line x1="{x-w/2-4}" y1="{y-h/2-4}" x2="{x+w/2+4}" y2="{y+h/2+4}" stroke="{RED}" stroke-width="5"/><line x1="{x+w/2+4}" y1="{y-h/2-4}" x2="{x-w/2-4}" y2="{y+h/2+4}" stroke="{RED}" stroke-width="5"/>'
    return s
def phone(x,y,c=INK,s=1.0,label=None):
    w,h=34*s,56*s
    t=f'<rect x="{x-w/2}" y="{y-h/2}" width="{w}" height="{h}" rx="{7*s}" fill="#fff" stroke="{c}" stroke-width="{3*s}"/><line x1="{x-6*s}" y1="{y+h/2-8*s}" x2="{x+6*s}" y2="{y+h/2-8*s}" stroke="{c}" stroke-width="{2.5*s}" stroke-linecap="round"/>'
    if label: t+=f'<text x="{x}" y="{y+h/2+24}" text-anchor="middle" font-size="18" fill="{DIM}">{label}</text>'
    return t
def person(x,y,c=INK,name=None):
    t=f'<circle cx="{x}" cy="{y-14}" r="11" fill="{c}"/><path d="M{x-17},{y+18} Q{x-17},{y} {x},{y} Q{x+17},{y} {x+17},{y+18} Z" fill="{c}"/>'
    if name: t+=f'<text x="{x}" y="{y+42}" text-anchor="middle" font-size="19" font-weight="700" fill="{INK}">{name}</text>'
    return t
def line(x1,y1,x2,y2,c=BLUE,w=2.5,dash=None,arrow=False):
    d=f' stroke-dasharray="{dash}"' if dash else ''
    m=' marker-end="url(#ar)"' if arrow else ''
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{c}" stroke-width="{w}"{d}{m}/>'
def defs(c=BLUE): return f'<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="{c}"/></marker><marker id="arg" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="{GREEN}"/></marker></defs>'
def badge(x,y,t,c):
    return f'<rect x="{x-70}" y="{y-24}" width="140" height="44" rx="22" fill="{c}"/><text x="{x}" y="{y+7}" text-anchor="middle" font-size="22" font-weight="700" fill="#fff">{t}</text>'
def title(t,y=40,c=INK): return f'<text x="320" y="{y}" text-anchor="middle" font-size="24" font-weight="700" fill="{c}">{t}</text>'

# ---------- Fig 1: concentration ----------
def fig1_before():
    b=title("今：ほぼ全員が、同じ数台に書いて読む")
    rs=[('yabu.me',92),('wirednet',81),('r.kojira',68)]
    for i,(n,pct) in enumerate(rs):
        x=120+i*200; h=pct*2.4
        b+=f'<rect x="{x-55}" y="{380-h:.0f}" width="110" height="{h:.0f}" rx="8" fill="#e3ecfb" stroke="{BLUE}" stroke-width="2.5"/>'
        b+=f'<text x="{x}" y="{370-h:.0f}" text-anchor="middle" font-size="26" font-weight="700" fill="{BLUE}">{pct}%</text>'
        b+=f'<text x="{x}" y="410" text-anchor="middle" font-size="19" font-weight="700" fill="{INK}">{n}</text>'
    b+=f'<text x="320" y="462" text-anchor="middle" font-size="18" fill="{DIM}">日本語で投稿した人のリレー一覧（199人）に</text>'
    b+=f'<text x="320" y="488" text-anchor="middle" font-size="18" fill="{DIM}">そのリレーが入っている割合</text>'
    b+=f'<text x="320" y="540" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">少数の運営者に、みんなが頼っている</text>'
    return svg(640,570,b,"今：yabu.me 92%、wirednet 81%、r.kojira 68%")
def fig1_after():
    b=defs()+title("クラスタ：運営者が組んで、同じ投稿を持ち合う")
    b+=f'<rect x="50" y="80" width="540" height="300" rx="24" fill="#eef8f1" stroke="{GREEN}" stroke-width="3" stroke-dasharray="10 6"/>'
    b+=f'<text x="74" y="114" font-size="20" font-weight="700" fill="{GREEN}">jp-cluster</text>'
    pos={'リレー1':(170,190),'リレー2':(470,190),'リレー3':(170,320),'リレー4':(470,320),'新しいリレー':(320,255)}
    for p,q in [('リレー1','リレー2'),('リレー1','リレー3'),('リレー2','リレー4'),('リレー3','リレー4'),('新しいリレー','リレー1'),('新しいリレー','リレー4')]:
        b+=line(*pos[p],*pos[q],GREEN,3)
    for k,(x,y) in pos.items(): b+=relay(x,y,k,stroke=GREEN,w=150 if k=='新しいリレー' else 120,h=46,fs=18)
    b+=f'<text x="320" y="440" text-anchor="middle" font-size="19" fill="{INK}">印の付いた投稿は、どのメンバーにもある</text>'
    b+=f'<text x="320" y="540" text-anchor="middle" font-size="21" font-weight="700" fill="{GREEN}">新しいリレーも、仲間に入れば同じ投稿を持つ</text>'
    return svg(640,570,b,"クラスタ：主要なリレーと新しいリレーが取り込み合い、同じ投稿を持つ")

# ---------- Fig 0: today's replication web ----------
def fig0():
    W,H=900,520
    b=defs()+f'<text x="{W/2}" y="40" text-anchor="middle" font-size="24" font-weight="700" fill="{INK}">今：主要なリレーどうしが、投稿を全部写し合っている</text>'
    pos={'wirednet':(150,150),'yabu.me':(450,150),'r.kojira.io':(450,330),'x.kojira.io':(150,330),'ydg':(720,270),'shino3':(720,400)}
    def arrow(a,c,label,dy=0,col=RED,w=3.5):
        (x1,y1),(x2,y2)=pos[a],pos[c]
        import math
        dx,dyy=x2-x1,y2-y1; L=math.hypot(dx,dyy); ux,uy=dx/L,dyy/L
        sx,sy=x1+ux*85,y1+uy*30; ex,ey=x2-ux*85,y2-uy*30
        mx,my=(sx+ex)/2,(sy+ey)/2+dy
        return f'<line x1="{sx:.0f}" y1="{sy:.0f}" x2="{ex:.0f}" y2="{ey:.0f}" stroke="{col}" stroke-width="{w}" marker-end="url(#ar)"/><text x="{mx:.0f}" y="{my-8:.0f}" text-anchor="middle" font-size="15" fill="{col}" stroke="{SOFT}" stroke-width="5" paint-order="stroke">{label}</text>'
    b=b.replace('fill="#1f6feb"/></marker>','fill="#c62828"/></marker>',1)
    b+=arrow('wirednet','yabu.me','全部取り込み ※')
    b+=arrow('yabu.me','r.kojira.io','全部押し込み（push）')
    b+=arrow('wirednet','r.kojira.io','全部取り込み')
    b+=arrow('r.kojira.io','x.kojira.io','全部取り込み')
    b+=arrow('r.kojira.io','ydg','全部送る')
    b+=arrow('r.kojira.io','shino3','全部送る')
    for k,(x,y) in pos.items(): b+=relay(x,y,k,w=170,h=54,fs=19,stroke=BLUE if k=='yabu.me' else INK)
    b+=f'<text x="450" y="196" text-anchor="middle" font-size="14" fill="{DIM}">「主に日本の利用者向けの集約リレー」</text>'
    b+=f'<rect x="40" y="440" width="820" height="56" rx="10" fill="#fdeaea"/>'
    b+=f'<text x="450" y="465" text-anchor="middle" font-size="18" font-weight="700" fill="{RED}">1か所に入ったものは、スパムもエフェメラルの洪水も、ほかのリレーへ流れる</text>'
    b+=f'<text x="450" y="487" text-anchor="middle" font-size="14" fill="{DIM}">※ wirednet → yabu.me の取り込みは kojira の把握による（r 側からは見えない）</text>'
    return svg(W,H,b,"今のリレーどうしの写し合い：wirednet から yabu.me と r へ、yabu.me から r へ push、r から x・ydg・shino3 へ")

# ---------- Fig 2: outage ----------
def users_row(y,assign,colors,dead_idx=None,moved=None):
    s=''; n=len(assign)
    for i,a in enumerate(assign):
        x=50+i*(540/(n-1))
        c=RED if (dead_idx is not None and a==dead_idx and not moved) else colors[a]
        s+=phone(x,y,c,0.75)
    return s
def fig2_before():
    b=title("今：みんなが同じ数台につなぐ。1台止まると…")
    big={'大1':(200,150),'大2':(440,150)}
    n=14; ys=420
    for i in range(n):
        x=50+i*(540/(n-1)); a='大1' if i%2==0 else '大2'
        c=RED if a=='大1' else BLUE
        b+=line(x,ys-22,*big[a],c, 2 if a=='大2' else 2.5, "6 5" if a=='大1' else None)
    b+=relay(*big['大1'],'リレー1',w=130,h=60,fs=22,dead=True)+relay(*big['大2'],'リレー2',w=130,h=60,fs=22)
    for i in range(n):
        x=50+i*(540/(n-1)); a='大1' if i%2==0 else '大2'
        b+=phone(x,ys,RED if a=='大1' else BLUE,0.75)
    b+=f'<text x="320" y="510" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">書く先・読む先の一部が、一度に消える</text>'
    b+=f'<text x="320" y="540" text-anchor="middle" font-size="18" fill="{DIM}">そこにしか書かれていない投稿も、読めなくなる</text>'
    b+=f'<text x="320" y="96" text-anchor="middle" font-size="17" fill="{DIM}">みんながリレー一覧に入れている主要なリレー</text>'
    return svg(640,570,b,"今：大きな2台に集中し、1台が止まると半分の利用者が使えない")
def fig2_after():
    b=defs()+title("クラスタ：利用者がばらける。1台止まっても…")
    b+=f'<rect x="30" y="70" width="580" height="120" rx="20" fill="#eef8f1" stroke="{GREEN}" stroke-width="2.5" stroke-dasharray="10 6"/>'
    xs=[90,205,320,435,550]; names='ABCDE'
    n=15; ys=420
    for i in range(n):
        x=40+i*(560/(n-1)); a=i%5
        if a==2:
            to=xs[[0,1,3,4][i%4]]
            b+=f'<path d="M{x},{ys-24} Q{(x+to)/2},{300} {to},{152}" fill="none" stroke="{GREEN}" stroke-width="2.5" stroke-dasharray="6 5" marker-end="url(#arg)"/>'
        else:
            b+=line(x,ys-22,xs[a],152,COL[a],2.2)
    for k,(x,nm) in enumerate(zip(xs,names)): b+=relay(x,130,nm,stroke=GREEN,dead=(nm=='C'))
    for i in range(n):
        x=40+i*(560/(n-1)); a=i%5
        b+=phone(x,ys,GREEN if a==2 else COL[a],0.75)
    b+=f'<text x="320" y="510" text-anchor="middle" font-size="21" font-weight="700" fill="{GREEN}">C の利用者だけが、ほかのメンバーへ移る</text>'
    b+=f'<text x="320" y="540" text-anchor="middle" font-size="18" fill="{DIM}">投稿は、ほかのメンバーにも写しがあるので読める</text>'
    return svg(640,570,b,"クラスタ：利用者が5台にばらけ、1台が止まってもその利用者だけが移る")

# ---------- Fig 3: operator quits ----------
def fig3_before():
    b=defs()+title("今：主要なリレーの運営者がやめたら")
    b+=relay(320,120,"主要なリレー",w=190,h=56,fs=22,dead=True)
    b+=f'<text x="320" y="176" text-anchor="middle" font-size="17" fill="{RED}">過去の投稿も、いっしょに消える</text>'
    xs=[80,200,320,440,560]; tos=["R7","R2","R9","R2","R5"]
    for i,x in enumerate(xs):
        b+=person(x,300,COL[i])
        b+=relay(x,430,tos[i],w=64,h=38,fs=17)
        b+=line(x,342,x,408,COL[i],2.5,arrow=True)
    b+=f'<text x="320" y="500" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">それぞれが、別の代わりを探す</text>'
    b+=f'<text x="320" y="530" text-anchor="middle" font-size="18" fill="{DIM}">書く先がばらばらになり、互いの投稿が届きにくくなる</text>'
    return svg(640,560,b,"今：主要なリレーがなくなると、利用者がばらばらの代わりに移り、過去の投稿も消える")
def fig3_after():
    b=defs()+title("クラスタ：1台の運営者がやめても")
    b+=f'<rect x="40" y="70" width="560" height="120" rx="20" fill="#eef8f1" stroke="{GREEN}" stroke-width="2.5" stroke-dasharray="10 6"/>'
    xs=[110,215,320,425,530]; names=['A','B','C','D','E']
    for i,(x,n) in enumerate(zip(xs,names)): b+=relay(x,130,n,stroke=GREEN,dead=(n=='B'))
    for i,x in enumerate([80,200,320,440,560]):
        b+=person(x,330,COL[i])
        to = xs[[0,3,2,3,4][i]]
        if i==1:
            b+=f'<path d="M{x},288 Q{(x+to)/2},240 {to},158" fill="none" stroke="{GREEN}" stroke-width="2.5" stroke-dasharray="6 5" marker-end="url(#arg)"/>'
        else:
            b+=line(x,288,to,158,COL[i],2.2)
    b+=f'<text x="320" y="420" text-anchor="middle" font-size="19" fill="{INK}">B の利用者は、自動でほかのメンバーへ移る</text>'
    b+=f'<text x="320" y="500" text-anchor="middle" font-size="21" font-weight="700" fill="{GREEN}">みんな同じクラスタの中に残る</text>'
    b+=f'<text x="320" y="530" text-anchor="middle" font-size="18" fill="{DIM}">B にあった印付きの投稿は、ほかのメンバーに残っている</text>'
    return svg(640,560,b,"クラスタ：Bが止まっても、利用者はほかのメンバーへ移り、投稿も残る")

# ---------- Fig 3b: spam ----------
def fig5_before():
    b=defs()+title("今：全部を写すので、スパムも広がる")
    b+=relay(110,150,"A",w=90,h=52,fs=22)+relay(320,150,"B",w=90,h=52,fs=22)+relay(530,150,"C",w=90,h=52,fs=22)
    b+=f'<path d="M157,150 L271,150" stroke="{RED}" stroke-width="4" marker-end="url(#ar)"/><path d="M367,150 L481,150" stroke="{RED}" stroke-width="4" marker-end="url(#ar)"/>'
    b+=f'<text x="215" y="132" text-anchor="middle" font-size="16" fill="{DIM}">全部写す</text><text x="425" y="132" text-anchor="middle" font-size="16" fill="{DIM}">全部写す</text>'
    for x in (110,320,530):
        for k in range(3): b+=f'<rect x="{x-36+k*26}" y="210" width="20" height="26" rx="3" fill="{RED}" opacity=".85"/>'
    b+=f'<text x="320" y="300" text-anchor="middle" font-size="18" fill="{DIM}">写すときの検査は、BAN した鍵だけのことが多い</text>'
    b+=f'<text x="320" y="420" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">1台に来たスパムが、全部に広がる</text>'
    return svg(640,460,b,"今：リレーどうしが全部を写し合い、スパムも広がる")
def fig5_after():
    b=defs()+title("クラスタ：印付きだけを、各自が検査して写す")
    b=b.replace('fill="#1f6feb"/></marker>','fill="#1a7f37"/></marker>',1)
    b+=relay(110,150,"A",w=90,h=52,fs=22,stroke=GREEN)+relay(320,150,"B",w=90,h=52,fs=22,stroke=GREEN)+relay(530,150,"C",w=90,h=52,fs=22,stroke=GREEN)
    b+=f'<path d="M157,150 L271,150" stroke="{GREEN}" stroke-width="4" marker-end="url(#ar)"/><path d="M367,150 L481,150" stroke="{GREEN}" stroke-width="4" marker-end="url(#ar)"/>'
    b+=f'<text x="215" y="132" text-anchor="middle" font-size="16" fill="{GREEN}">印付きだけ</text><text x="425" y="132" text-anchor="middle" font-size="16" fill="{GREEN}">印付きだけ</text>'
    for k in range(3): b+=f'<rect x="{110-36+k*26}" y="210" width="20" height="26" rx="3" fill="{RED}" opacity=".85"/>'
    b+=f'<g stroke="{GREEN}" stroke-width="4"><line x1="300" y1="205" x2="340" y2="245"/><line x1="340" y1="205" x2="300" y2="245"/></g>'
    b+=f'<text x="320" y="300" text-anchor="middle" font-size="18" fill="{DIM}">取り込む側が BAN・上限・ワードミュートで検査する</text>'
    b+=f'<text x="320" y="420" text-anchor="middle" font-size="21" font-weight="700" fill="{GREEN}">止めたところから先へは、広がらない</text>'
    return svg(640,460,b,"クラスタ：印付きの投稿だけを、取り込む側が検査して写す")

# ---------- Fig 4: who decides ----------
def fig4_before():
    b=defs()+title("今：リレーの運営者には、言う手段がない")
    b=b.replace('<path d="M0,0L10,5L0,10z" fill="{BLUE}"/>'.replace('{BLUE}',BLUE),'<path d="M0,0L10,5L0,10z" fill="#c62828"/>',1)
    for i,(x,lbl) in enumerate([(110,"アプリ1"),(320,"アプリ2"),(530,"アプリ3")]):
        tx = 320 + (x-320)*0.35
        b+=line(x,326,tx,186,RED,2.5,arrow=True)
        b+=f'<rect x="{x-70}" y="330" width="140" height="56" rx="12" fill="#fff" stroke="{INK}" stroke-width="2.5"/><text x="{x}" y="365" text-anchor="middle" font-size="19" font-weight="700" fill="{INK}">{lbl}</text>'
    b+=relay(320,150,"リレー",w=140,h=60,fs=22)
    b+=f'<rect x="420" y="128" width="196" height="44" rx="10" fill="#fdeaea"/><text x="518" y="156" text-anchor="middle" font-size="16" fill="{RED}">混んでいる／この用途は困る</text>'

    b+=f'<text x="320" y="440" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">アプリは、リレーの事情を知らずに送る</text>'
    b+=f'<text x="320" y="470" text-anchor="middle" font-size="18" fill="{DIM}">止める手段は、BAN か上限だけ</text>'
    return svg(640,500,b,"今：運営者の事情がアプリに伝わらない")
def fig4_after():
    b=defs()+title("クラスタ：運営者が状態を出し、仲間を投票で決める")
    b+=relay(320,150,"リレー",w=140,h=60,fs=22,stroke=GREEN)
    b+=f'<rect x="420" y="96" width="196" height="108" rx="12" fill="#fff" stroke="{GREEN}" stroke-width="2"/>'
    for i,t in enumerate(["負荷 30","受けられる量","受ける用途・国"]):
        b+=f'<text x="436" y="{126+i*28}" font-size="17" fill="{INK}">・{t}</text>'
    b+=f'<text x="70" y="110" font-size="18" fill="{GREEN}" font-weight="700">自己申告</text><text x="70" y="136" font-size="16" fill="{DIM}">5分ごとに公開</text>'
    for i,(x,lbl) in enumerate([(110,"アプリ1"),(320,"アプリ2"),(530,"アプリ3")]):
        b+=f'<rect x="{x-70}" y="330" width="140" height="56" rx="12" fill="#fff" stroke="{INK}" stroke-width="2.5"/><text x="{x}" y="365" text-anchor="middle" font-size="19" font-weight="700" fill="{INK}">{lbl}</text>'
        sx = 320 + (x-320)*0.35
        b+=f'<line x1="{sx:.1f}" y1="184" x2="{x}" y2="324" stroke="{GREEN}" stroke-width="2.5" stroke-dasharray="7 5" marker-end="url(#arg)"/>'
        b+=f'<text x="{(sx+x)/2 + (14 if x>320 else -14 if x<320 else 10):.0f}" y="262" text-anchor="{"start" if x>=320 else "end"}" font-size="15" fill="{GREEN}">読む</text>'
    b+=f'<text x="320" y="440" text-anchor="middle" font-size="21" font-weight="700" fill="{GREEN}">アプリは、申告を読んで送り先を選ぶ</text>'
    b+=f'<text x="320" y="470" text-anchor="middle" font-size="18" fill="{DIM}">クラスタの仲間は、運営者の過半数の投票で決める</text>'
    return svg(640,500,b,"クラスタ：運営者が状態を公開し、アプリがそれを読んで送り先を選ぶ")

import re
def uniq(svgtext, k):
    return re.sub(r'(id="|url\(#)(ar|arg)\b', lambda m: m.group(1) + m.group(2) + '-' + k, svgtext)
figs={k:uniq(v(),k) for k,v in dict(f0=fig0,f1b=fig1_before,f1a=fig1_after,f2b=fig2_before,f2a=fig2_after,f3b=fig3_before,f3a=fig3_after,f5b=fig5_before,f5a=fig5_after,f4b=fig4_before,f4a=fig4_after).items()}

html=f'''<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>クラスタで何が変わるのか（下書き）</title>
<style>
  :root {{ --fg:#1c2430; --dim:#5b6878; --line:#d9e0e8; --soft:#f4f7fa; --acc:#1f6feb; --ok:#1a7f37; --warn:#b35900; --bad:#c62828; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; color:var(--fg); background:#fff; font:16px/1.85 -apple-system,"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif; }}
  main {{ max-width:900px; margin:0 auto; padding:34px 18px 70px; }}
  .status {{ display:inline-block; font-size:12px; font-weight:700; color:var(--warn); border:1px solid var(--warn); border-radius:4px; padding:1px 8px; }}
  h1 {{ font-size:28px; line-height:1.4; margin:10px 0 8px; }}
  .lead {{ color:var(--dim); margin:0; }}
  h2 {{ font-size:22px; margin:54px 0 6px; padding-top:6px; border-top:3px solid var(--fg); }}
  h2 .n {{ color:var(--acc); margin-right:8px; }}
  p {{ margin:10px 0; }} ul {{ padding-left:22px; }} li {{ margin:5px 0; }}
  code {{ font:13.5px/1.5 ui-monospace,Menlo,monospace; background:var(--soft); border:1px solid var(--line); border-radius:4px; padding:1px 5px; }}
  .pair {{ display:grid; grid-template-columns:1fr 1fr; gap:16px; margin:14px 0; }}
  .pair figure {{ margin:0; }}
  figure svg {{ width:100%; height:auto; display:block; }}
  .tag {{ display:inline-block; font-size:13px; font-weight:700; border-radius:20px; padding:2px 12px; margin-bottom:6px; }}
  .tag.now {{ background:#fdeaea; color:var(--bad); }} .tag.cl {{ background:#e6f4ea; color:var(--ok); }}
  .solves {{ border-left:4px solid var(--ok); background:#f2faf4; padding:10px 16px; border-radius:0 8px 8px 0; margin:12px 0; }}
  .why {{ border:2px solid var(--fg); border-radius:12px; padding:14px 20px; margin:22px 0; }}
  .why b {{ font-size:18px; }}
  table {{ border-collapse:collapse; width:100%; font-size:15px; margin:12px 0; }}
  th, td {{ border:1px solid var(--line); padding:9px 10px; text-align:left; vertical-align:top; }}
  th {{ background:var(--soft); }}
  .wrap {{ overflow-x:auto; }}
  .src {{ font-size:13px; color:var(--dim); }}
  footer {{ margin-top:50px; padding-top:14px; border-top:1px solid var(--line); font-size:13px; color:var(--dim); }}
  @media (max-width:720px) {{ .pair {{ grid-template-columns:1fr; }} body {{ font-size:15px; }} h1 {{ font-size:23px; }} }}
</style>
</head>
<body>
<main>
<span class="status">下書き・未公開・2026-12-19</span>
<h1>クラスタで何が変わるのか<br>今のつなぎ方と比べて</h1>
<p class="lead" style="font-size:19px;color:var(--fg);font-weight:700">クラスタは、ひとりひとりのリレー運営者の負荷を下げ、利用者になるべく長く安定した通信を提供するための仕組みです。</p>
<p class="lead">日本の Nostr の利用者とリレーが今どうつながっているかを確かめたうえで、クラスタを組むと何が変わるのかを、図で比べます。</p>

<div class="why"><b>クラスタをやる理由</b>
<p><b>運営者の負荷を下げる</b>：今は、少数の主要なリレーの運営者が、ほぼ全員分の通信と、写し合いで流れてくるスパムやエフェメラルの洪水を負っています（§0・§0b）。クラスタでは、利用者がメンバーにばらけて割り当てられ、写すのも印付きの投稿だけなので、1人あたりの負担が下がります。</p>
<p><b>なるべく長く安定した通信</b>：主要なリレーの運営者がやめてしまうと、</p>
<ul>
  <li>利用者それぞれが代わりのリレーを探すことになり、書く先がばらばらになって、<b>互いの投稿が届きにくくなる</b>。</li>
  <li>そのリレーにあった<b>過去の投稿がなくなる</b>。</li>
</ul>
<p>これを防ぐために、運営者どうしが組んで同じ投稿を持ち合い、どれか1台がなくなっても、利用者と投稿がクラスタの中に残るようにします。運営者の負担が軽ければ、続けやすくもなります。</p></div>

<h2><span class="n">0</span>今、日本の利用者はどうつないでいるか</h2>
<p>直近30日に r.kojira.io で日本語を投稿した人のうち、リレー一覧（kind 10002）を出していた199人の一覧を集計しました（2026-12-19、ぴーこ2 調べ）。</p>
<ul>
  <li>1人あたりのリレー数は、中央値6台。</li>
  <li>多くの人が一覧に入れているリレー：yabu.me 92%、relay-jp.nostr.wirednet.jp 81%、r.kojira.io 68%、nos.lol 59%、relay.damus.io 51%。</li>
  <li>日本の主なクライアントは、フォローごとに別のリレーへつなぎに行く使い方（アウトボックスモデル）ではなく、<b>ほぼ全員が同じ数台に書いて、同じ数台から読む</b>使い方をしています。</li>
</ul>
<p>この集計から、主要なリレーが止まったときに「2人が同じ書き込み先を1つでも共有しているか」を計算すると、次のようになりました。</p>
<div class="wrap"><table>
<tr><th>止まったリレー</th><th>書き込み先を共有している2人の組</th></tr>
<tr><td>（なし）</td><td>96%</td></tr>
<tr><td>yabu.me</td><td>88%</td></tr>
<tr><td>yabu.me と wirednet</td><td>72%</td></tr>
<tr><td>yabu.me・wirednet・r.kojira.io</td><td>50%</td></tr>
<tr><td>上の3台に加えて、海外の大きなリレー（nos.lol・damus など）も数えない場合</td><td>18%</td></tr>
</table></div>
<p class="src">199人のうち36人は、書き込み先が上の3台と海外の大きなリレーだけでした。国内の主要な3台がなくなり、海外のリレーに頼らないとすると、この36人には書き込み先が残りません。</p>

<h2><span class="n">0b</span>今、リレーどうしはどうつながっているか</h2>
<figure>{figs['f0']}</figure>
<ul>
  <li><b>yabu.me から r.kojira.io へ</b>、投稿が押し込まれて（push）同期されています。r.kojira.io が受ける書き込みの大半は、yabu.me から来ています（2026-12-19 の r の書き込みの記録では、8,761件のうち 7,247件、83% が yabu.me のアドレスから）。</li>
  <li>r.kojira.io は、受けた投稿を<b>さらに別のリレーへ流しています</b>。ydg と shino3 へは全部を送り、x.kojira.io は r.kojira.io の全部を取り込んでいます。wirednet からも全部を取り込んでいます。</li>
  <li><b>yabu.me は wirednet からも取り込んでいます</b>（yabu.me 自身も「主に日本の利用者向けの集約リレー」と名乗っています）。</li>
  <li>どの写し合いも<b>全部</b>を写すので、1か所に入ったものは、つながった先のリレーへ順に流れていきます。</li>
</ul>
<h3>過去に起きたこと：エフェメラルの大量のトラフィック</h3>
<ul>
  <li>WebRTC のライブラリ（Trystero）が、公開リレーを接続の取り次ぎに使っていて、yabu.me もその決め打ちの一覧に入っていました。2026-08-28 には、x.kojira.io に毎秒4,000件のエフェメラルが届き、書き込みが返らなくなりました。</li>
  <li>yabu.me に来たエフェメラルは、同期で r.kojira.io にも流れてきて、r.kojira.io も対応に追われました。今も r.kojira.io は、yabu.me のアドレスから来るエフェメラルを、まとめて捨てる設定にしています。</li>
  <li>同じように、yabu.me 経由で届く DM のスパム（kind 4・1059）も、r.kojira.io では止めています（2026-11-04）。11月には、ほかで消したスパムが yabu.me 経由で r.kojira.io に流れてきていました。</li>
</ul>
<p>今の写し合いは、主要なリレーの投稿を互いに持ち合うという点では、クラスタと同じ役目をすでに果たしています。違うのは、<b>全部を写すこと</b>、<b>写す相手を運営者どうしの個別の設定で決めていて、外から見えないこと</b>、そして<b>1か所の負担や事故が、つながった先へそのまま流れること</b>です。</p>

<h2><span class="n">1</span>少数のリレーへの集中</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f1b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f1a']}</figure>
</div>
<div class="solves"><b>変わること</b>：主要なリレー（参加してもらえれば）と新しいリレーが同じクラスタに入って、印の付いた投稿を取り込み合います。どのメンバーにつないでも、同じ投稿が読めます。新しいリレーも、仲間に入れば利用者が割り当てられ、主要なリレーの負担が分かれます。</div>

<h2><span class="n">2</span>止まったとき</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f2b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f2a']}</figure>
</div>
<div class="solves"><b>変わること</b>：アプリは、各リレーの自己申告と、ほかのリレーが外から測った稼働の記録から、つなぐ先を決めます。1台が止まると、そのリレーを使っていた利用者だけが、ほかのメンバーへ自動で移ります。</div>

<h2><span class="n">3</span>運営者がやめたとき</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f3b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f3a']}</figure>
</div>
<div class="solves"><b>変わること</b>：
<ul>
  <li><b>投稿が残る</b>：印の付いた投稿は、ほかのメンバーにもあります。1台がなくなっても、過去の投稿は残ります。</li>
  <li><b>利用者がばらばらにならない</b>：利用者は自分で代わりを探す必要がなく、アプリが同じクラスタのほかのメンバーへつなぎ直します。みんなが同じクラスタの中に残るので、互いの投稿は届き続けます。</li>
  <li><b>引き継ぎ</b>：やめる運営者の代わりに新しいリレーが加わると、取り込みと取りこぼしを埋める同期（NIP-77）で、クラスタの投稿を受け継ぎます。</li>
</ul></div>

<h2><span class="n">4</span>スパムの広がり</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f5b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f5a']}</figure>
</div>
<p>§0b のとおり、今は主要なリレーのあいだで投稿を全部写し合っています。写すときの検査は BAN した鍵だけのことが多く（r.kojira.io の写し合いがそう）、スパムもいっしょに写ります。</p>
<div class="solves"><b>変わること</b>：写すのは、投稿者が印（<code>C</code>）を付けた投稿だけです。取り込むメンバーは、それぞれ自分の判定（BAN・作者ごとの上限・ワードミュート・クラスタ全体の上限）を通してから保存します。1台で止めたスパムは、そこから先へは写りません。BAN のリストは共有しません。</div>

<h2><span class="n">5</span>運営者の声</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f4b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f4a']}</figure>
</div>
<div class="solves"><b>変わること</b>：リレーは、負荷・受けられる量・受ける用途と国を、5分ごとに自分の鍵で署名して出します。誰をクラスタに入れるかは、メンバーの運営者の過半数の投票で決めます。</div>

<h2><span class="n">6</span>まとめ</h2>
<div class="wrap"><table>
<tr><th></th><th>今</th><th>クラスタ</th></tr>
<tr><td>つなぎ方</td><td>ほぼ全員が同じ数台</td><td>メンバーの中から、空き具合と調子で割り当て</td></tr>
<tr><td>1台止まったとき</td><td>書く先・読む先の一部が一度に消える</td><td>その利用者だけが、ほかのメンバーへ移る</td></tr>
<tr><td>運営者がやめたとき</td><td>過去の投稿が消え、利用者はばらばらの代わりを探す</td><td>投稿はほかのメンバーに残り、利用者もクラスタの中に残る</td></tr>
<tr><td>リレーどうしの写し方</td><td>全部写す（スパムもエフェメラルの洪水も）。相手は個別の設定で、外から見えない</td><td>印付きだけを、各自の検査を通して写す。メンバーは公開の申告と投票で決まる</td></tr>
<tr><td>運営者の意思</td><td>伝える手段がない</td><td>自己申告で伝え、仲間は投票で決める</td></tr>
</table></div>

<h2><span class="n">7</span>解決しないこと・気をつけること</h2>
<ul>
  <li><b>印を付けた投稿だけ</b>：クラスタで回るのは、<code>C</code> の印が付いた投稿だけです。印を付けるには、アプリの対応が要ります。印のない投稿は、今までどおり書いたリレーにしかありません。</li>
  <li><b>DM はそのまま</b>：NIP-17 の DM は、受け取る人の受信用リレーに届けるので、クラスタとは関係ありません。</li>
  <li><b>運営者どうしの信頼が前提</b>：自己申告は、信頼しているリレーどうしで使う前提です。設定の間違いは、外からの測定で見つけます。</li>
  <li><b>今までの仕組みも残る</b>：申告や記録が取れないときは、アプリは今までどおりリレー一覧（NIP-65）で動きます。</li>
</ul>

<footer>下書き。数字は 2026-12-19 のぴーこ2の集計（r.kojira.io・yabu.me から読んだリレー一覧 199人分、r.kojira.io の書き込みの記録）。過去の出来事は kojira のリレーの運用記録から。wirednet → yabu.me の取り込みは kojira の把握による。</footer>
</main>
</body>
</html>'''
open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..', 'drafts', 'why-cluster.html'),'w').write(html)
print('ok', len(html))
