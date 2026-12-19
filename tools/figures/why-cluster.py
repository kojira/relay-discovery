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
    b+=f'<text x="450" y="465" text-anchor="middle" font-size="18" font-weight="700" fill="{RED}">1か所に入ったものは、スパムも大量のエフェメラルも、ほかのリレーへ流れる</text>'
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
    b=defs()+title("今：リレーの負荷は、外から見えない")
    b=b.replace('fill="#1f6feb"/></marker>','fill="#c62828"/></marker>',1)
    # load rising past the limit, users keep coming
    X0,Y0,W,H=70,90,500,250
    b+=f'<rect x="{X0}" y="{Y0}" width="{W}" height="{H}" fill="#fff" stroke="#d9e0e8"/>'
    b+=f'<line x1="{X0}" x2="{X0+W}" y1="{Y0+H*0.2:.0f}" y2="{Y0+H*0.2:.0f}" stroke="{RED}" stroke-width="2" stroke-dasharray="7 5"/><text x="{X0+10}" y="{Y0+H*0.2-8:.0f}" font-size="15" fill="{RED}">このリレーの限界</text>'
    pts=[(0,.15),(.2,.25),(.4,.45),(.55,.7),(.7,.9),(.8,1.05),(1,1.15)]
    d=' '.join(f'{X0+x*W:.0f},{Y0+H-min(y,1.1)*H*0.8/1.0:.0f}' for x,y in pts)
    b+=f'<polyline fill="none" stroke="{RED}" stroke-width="4" points="{d}"/>'
    b+=f'<text x="{X0+8}" y="{Y0+H-10}" font-size="15" fill="{DIM}">負荷</text><text x="{X0+W}" y="{Y0+H+22}" text-anchor="end" font-size="15" fill="{DIM}">時間 →</text>'
    for k,x in enumerate((0.55,0.7,0.85)):
        px=X0+x*W; b+=phone(px,Y0+H+70,INK,0.6)+line(px,Y0+H+50,px,Y0+H*0.35,RED,2,arrow=True)
    b+=f'<text x="320" y="{Y0+H+130}" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">限界を超えても、新しい利用者が来続ける</text>'
    b+=f'<text x="320" y="{Y0+H+158}" text-anchor="middle" font-size="17" fill="{DIM}">運営者が気づくのは、書き込みが返らなくなってから</text>'
    return svg(640,520,b,"今：リレーの負荷が外から見えず、限界を超えても新しい利用者が来続ける")
def fig4_after():
    b=defs()+title("クラスタ：負荷を5分ごとに公開し、混む前に分ける")
    b=b.replace('fill="#1f6feb"/></marker>','fill="#1a7f37"/></marker>',1)
    names=['A','B','C']; loads=[35,72,20]
    for k,(n,l) in enumerate(zip(names,loads)):
        x=140+k*180; h=l*2.2; col=GREEN if l<60 else '#b35900'
        b+=f'<rect x="{x-45}" y="{320-h:.0f}" width="90" height="{h:.0f}" rx="8" fill="{col}" opacity=".25" stroke="{col}" stroke-width="2.5"/>'
        b+=f'<text x="{x}" y="{310-h:.0f}" text-anchor="middle" font-size="24" font-weight="700" fill="{col}">{l}</text>'
        b+=relay(x,350,n,stroke=GREEN,w=90,h=44)
    b+=f'<line x1="70" x2="580" y1="{320-60*2.2:.0f}" y2="{320-60*2.2:.0f}" stroke="#b35900" stroke-width="2" stroke-dasharray="6 5"/><text x="582" y="{320-60*2.2+5:.0f}" font-size="14" fill="#b35900">60</text>'
    b+=f'<line x1="70" x2="580" y1="{320-80*2.2:.0f}" y2="{320-80*2.2:.0f}" stroke="{RED}" stroke-width="2" stroke-dasharray="6 5"/><text x="582" y="{320-80*2.2+5:.0f}" font-size="14" fill="{RED}">80</text>'
    for k,tx in enumerate((140,140,500,500)):
        px=200+k*80; b+=phone(px,440,INK,0.6)+line(px,420,tx,374,GREEN,2,arrow=True)
    b+=f'<text x="320" y="492" text-anchor="middle" font-size="20" font-weight="700" fill="{GREEN}">60を超えた B には、新しい利用者を回さない</text>'
    return svg(640,520,b,"クラスタ：各リレーが負荷を公開し、負荷の高いリレーには新しい利用者を回さない")

def fig6():
    W,H=900,600
    b=defs()+f'<text x="{W/2}" y="38" text-anchor="middle" font-size="23" font-weight="700" fill="{INK}">負荷を知って振り分けるまで</text>'
    # left column: what relays publish
    def box(x,y,w,h,t1,t2,col):
        return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#fff" stroke="{col}" stroke-width="2.5"/><text x="{x+w/2}" y="{y+30}" text-anchor="middle" font-size="18" font-weight="700" fill="{INK}">{t1}</text><text x="{x+w/2}" y="{y+56}" text-anchor="middle" font-size="14" fill="{DIM}">{t2}</text>'
    b+=box(30,80,250,80,"① 自己申告（各リレー）","負荷・受けられる量・用途・国",BLUE)
    b+=box(30,190,250,80,"② 外からの測定","ほかのリレーが測る：つながるか・応答時間",PUR)
    b+=box(30,300,250,80,"③ クラスタのメンバー","ポリシーと投票の記録",GREEN)
    b+=f'<text x="155" y="410" text-anchor="middle" font-size="14" fill="{DIM}">どれも Nostr の公開イベント</text><text x="155" y="430" text-anchor="middle" font-size="14" fill="{DIM}">リレーにある。サーバーは要らない</text>'
    # client box
    b+=f'<rect x="350" y="70" width="520" height="420" rx="16" fill="#eef4ff" stroke="{BLUE}" stroke-width="2.5"/>'
    b+=f'<text x="610" y="102" text-anchor="middle" font-size="19" font-weight="700" fill="{BLUE}">アプリの中（起動時と、ときどき）</text>'
    steps=[("1","申告・測定・メンバーを読む","ふだん使うリレーから。数件の取得"),
           ("2","候補にしぼる","止まっている・負荷80以上・用途や国が合わない、を外す"),
           ("3","重みを決める","受けられる量 × 稼働率 × 速さ × 絞り（負荷60〜80）"),
           ("4","自分の npub で選ぶ","重み付きのくじ。同じ npub なら誰が計算しても同じ"),
           ("5","2〜3台につなぐ","選んだ結果を、24時間使い続ける")]
    for k,(n,t,d) in enumerate(steps):
        y=130+k*70
        b+=f'<circle cx="390" cy="{y+12}" r="16" fill="{BLUE}"/><text x="390" y="{y+18}" text-anchor="middle" font-size="17" font-weight="700" fill="#fff">{n}</text>'
        b+=f'<text x="420" y="{y+10}" font-size="18" font-weight="700" fill="{INK}">{t}</text><text x="420" y="{y+34}" font-size="14" fill="{DIM}">{d}</text>'
    for y in (120,230,340):
        b+=line(282,y,346,150,BLUE,2,arrow=True)
    # result
    b+=f'<rect x="350" y="510" width="520" height="70" rx="12" fill="#f2faf4" stroke="{GREEN}" stroke-width="2"/>'
    b+=f'<text x="610" y="540" text-anchor="middle" font-size="17" font-weight="700" fill="{GREEN}">利用者は、空いていて調子のよいメンバーにばらける</text>'
    b+=f'<text x="610" y="564" text-anchor="middle" font-size="14" fill="{DIM}">混んだリレー・止まったリレーの分だけ、ほかへ移る</text>'
    return svg(W,H,b,"負荷を知って振り分けるまで：自己申告・外からの測定・メンバーをアプリが読み、候補→重み→npubで選ぶ")

import re
def uniq(svgtext, k):
    return re.sub(r'(id="|url\(#)(ar|arg)\b', lambda m: m.group(1) + m.group(2) + '-' + k, svgtext)
figs={k:uniq(v(),k) for k,v in dict(f0=fig0,f1b=fig1_before,f1a=fig1_after,f2b=fig2_before,f2a=fig2_after,f3b=fig3_before,f3a=fig3_after,f5b=fig5_before,f5a=fig5_after,f4b=fig4_before,f4a=fig4_after,f6=fig6).items()}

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
  .why .lbl, .solves .lbl {{ font-weight:700; margin-bottom:2px; }}
  .why .lbl {{ font-size:18px; }}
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

<div class="why"><div class="lbl">クラスタをやる理由</div>
<p>1つ目は運営者の負荷を下げることです。今は少数の主要なリレーの運営者が、ほぼ全員分の通信と、写し合いで流れてくるスパムや大量のエフェメラルも受けています（§0・§0b）。クラスタでは利用者がメンバーにばらけて割り当てられ、写すのも印付きの投稿だけなので、1人あたりの負担が下がります。</p>
<p>2つ目はなるべく長く安定した通信を続けることです。主要なリレーの運営者がやめてしまうと、次のことが起きます。</p>
<ul>
  <li>利用者それぞれが代わりのリレーを探すことになり、書く先がばらばらになって、互いの投稿が届きにくくなる。</li>
  <li>そのリレーにあった過去の投稿がなくなる。</li>
</ul>
<p>これを防ぐために、運営者どうしが組んで同じ投稿を持ち合い、どれか1台がなくなっても、利用者と投稿がクラスタの中に残るようにします。運営者の負担が軽ければ、続けやすくもなります。</p></div>

<h2><span class="n">0</span>今、日本の利用者はどうつないでいるか</h2>
<p>直近30日に r.kojira.io で日本語を投稿した人のうち、リレー一覧（kind 10002）を出していた199人の一覧を集計しました（2026-12-19、ぴーこ2 調べ）。</p>
<ul>
  <li>1人あたりのリレー数は中央値6台。</li>
  <li>多くの人が一覧に入れているリレー：yabu.me 92%、relay-jp.nostr.wirednet.jp 81%、r.kojira.io 68%、nos.lol 59%、relay.damus.io 51%。</li>
  <li>日本の主なクライアントは、フォローごとに別のリレーへつなぎに行く使い方（アウトボックスモデル）ではなく、<b>ほぼ全員が同じ数台に書いて、同じ数台から読む</b> 使い方をしています。</li>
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
  <li>yabu.me から r.kojira.io へ、投稿が押し込まれて（push）同期されています。r.kojira.io が受ける書き込みの大半は、yabu.me から来ています（2026-12-19 の r の書き込みの記録では、8,761件のうち 7,247件、83% が yabu.me のアドレスから）。</li>
  <li>r.kojira.io は受けた投稿をさらに別のリレーへ流しています。ydg と shino3 へは全部を送り、x.kojira.io は r.kojira.io の全部を取り込んでいます。r.kojira.io は wirednet からも全部を取り込んでいます。</li>
  <li>yabu.me は wirednet からも取り込んでいます（yabu.me 自身も「主に日本の利用者向けの集約リレー」と名乗っています）。</li>
  <li>どの写し合いも全部を写すので、1か所に入ったものはつながった先のリレーへ順に流れていきます。</li>
</ul>
<h3>過去に流れてきたエフェメラルとスパム</h3>
<ul>
  <li>WebRTC のライブラリ（Trystero）が、公開リレーを接続の取り次ぎに使っていて、yabu.me もその決め打ちの一覧に入っていました。2026-08-28 には x.kojira.io に毎秒4,000件のエフェメラルが届き、書き込みが返らなくなりました。</li>
  <li>yabu.me に来たエフェメラルは、同期で r.kojira.io にも流れてきて、r.kojira.io も対応に追われました。今も r.kojira.io は、yabu.me のアドレスから来るエフェメラルをまとめて捨てる設定にしています。</li>
  <li>同じように、yabu.me 経由で届く DM のスパム（kind 4・1059）も、r.kojira.io では止めています（2026-11-04）。11月には、ほかで消したスパムが yabu.me 経由で r.kojira.io に流れてきていました。</li>
</ul>
<p>今の写し合いは、主要なリレーの投稿を互いに持ち合うという点では、クラスタと同じ役目をすでに果たしています。違う点は3つあります。全部を写すこと、写す相手を運営者どうしの個別の設定で決めていて外から見えないこと、そして1か所の負担や事故がつながった先へそのまま流れることです。</p>

<h2><span class="n">1</span>少数のリレーへの集中</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f1b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f1a']}</figure>
</div>
<div class="solves"><div class="lbl">変わること</div>主要なリレー（参加してもらえれば）と新しいリレーが同じクラスタに入り、印の付いた投稿を取り込み合います。そのため、どのメンバーにつないでも同じ投稿が読めます。新しいリレーにも利用者が割り当てられるので、主要なリレーの負担が分かれます。</div>

<h2><span class="n">2</span>止まったとき</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f2b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f2a']}</figure>
</div>
<div class="solves"><div class="lbl">変わること</div>アプリは、各リレーの自己申告と、ほかのリレーが外から測った稼働の記録から、つなぐ先を決めます。1台が止まると、そのリレーを使っていた利用者だけがほかのメンバーへ自動で移ります。</div>

<h2><span class="n">3</span>運営者がやめたとき</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f3b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f3a']}</figure>
</div>
<div class="solves"><div class="lbl">変わること</div>
<ul>
  <li>印の付いた投稿はほかのメンバーにもあるので、1台がなくなっても過去の投稿は残ります。</li>
  <li>利用者はばらばらになりません。自分で代わりを探す必要がなく、アプリが同じクラスタのほかのメンバーへつなぎ直します。みんなが同じクラスタの中に残るので、互いの投稿は届き続けます。</li>
  <li>やめる運営者の代わりに新しいリレーが加わると、取り込みと取りこぼしを埋める同期（NIP-77）で、クラスタの投稿を受け継ぎます。</li>
</ul></div>

<h2><span class="n">4</span>スパムの広がり</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f5b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f5a']}</figure>
</div>
<p>§0b のとおり、今は主要なリレーのあいだで投稿を全部写し合っています。写すときの検査は BAN した鍵だけのことが多く（r.kojira.io の写し合いがそう）、スパムもいっしょに写ります。</p>
<div class="solves"><div class="lbl">変わること</div>写すのは、投稿者が印（<code>C</code>）を付けた投稿だけです。取り込むメンバーは、それぞれ自分の判定（BAN・作者ごとの上限・ワードミュート・クラスタ全体の上限）を通してから保存します。1台で止めたスパムはそこから先へは写りません。BAN のリストは共有しません。</div>

<h2><span class="n">5</span>リレーの負荷状態</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f4b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f4a']}</figure>
</div>
<p>今は、リレーがどれくらい混んでいるかを、外から知る手段がありません。アプリは、混んでいるリレーにも同じように利用者を送り続け、運営者が気づくのは、書き込みが返らなくなってからです（2026-08-28 の x.kojira.io がそうでした）。</p>
<div class="solves"><div class="lbl">変わること</div>
<ul>
  <li>リレーは自分の負荷（自分の限界に対する今の割合、0〜100）と受けられる量を、5分ごとに自分の鍵で署名して出します。</li>
  <li>アプリは、負荷が60を超えたリレーには新しい利用者を少しずつ回さなくなり、80以上では回しません。混む前に、ほかのメンバーへ分かれます。</li>
  <li>ほかのリレーが外から測った応答時間と稼働率も、誰でも見られます（稼働のページ）。申告と食い違えば、外から気づけます。</li>
</ul></div>

<h2><span class="n">5b</span>どうやって負荷を知り、振り分けるか</h2>
<figure>{figs['f6']}</figure>
<h3>負荷を知る</h3>
<div class="wrap"><table>
<tr><th>何を</th><th>だれが出す</th><th>どうやって</th></tr>
<tr><td>負荷（0〜100）</td><td>各リレー自身</td><td>reporter が、リレーの統計（strfry の /metrics など）から、5分間の書き込みの件数と接続数を測り、受けられる量に対する割合を出す。80 は「新しい通信は控えてほしい」。自己申告（kind 30166）として、5分ごとにリレーの鍵で署名して公開する。</td></tr>
<tr><td>受けられる量</td><td>各リレーの運営者</td><td>自分のリレーの限界（毎秒の書き込み件数・同時接続数）を、設定で決めて申告に載せる。決め方は運用マニュアルに書く（1週間の実績の3〜5倍から始めて、様子を見て直す）。</td></tr>
<tr><td>つながるか・応答時間</td><td>ほかのメンバーのリレー</td><td>auditor が、5分ごとに外から接続して測り、直近7日の記録を公開する（kind 30167）。申告の負荷が低いのに応答が遅い・つながらない、という食い違いは、ここで外から分かる。</td></tr>
<tr><td>メンバー</td><td>運営者たち</td><td>クラスタのポリシーと、加入・除名の投票（NIP-88）。</td></tr>
</table></div>
<h3>振り分ける（アプリの中で）</h3>
<ol>
  <li>起動時に、ふだん使うリレーからクラスタのメンバーの申告と測定の記録を読みます（数件〜数十件）。使うのは、署名した鍵がそのリレーの NIP-11 の <code>self</code> と一致するものだけです。</li>
  <li>止まっている（外からの測定で稼働率が低い）、負荷 80 以上、使いたい用途や国を受けていない、のどれかに当てはまるリレーを外して、候補をしぼります。</li>
  <li>重みを <code>受けられる量 × 稼働率 × 速さ × 絞り</code> で決めます。絞りは負荷 60 までは 1 で、60〜80 で 0 に向かって下がります。そのため、混みはじめたリレーには新しい利用者が少しずつ来なくなります。</li>
  <li>自分の npub で選びます。<code>sha256(npub と リレーの URL)</code> から作った数と重みで、点数の高い2〜3台を選びます（重み付きランデブーハッシュ）。同じ記録と同じ npub なら、誰が計算しても同じ結果になるので、検算できます。</li>
  <li>選んだ結果は24時間使い続けます。途中で変えるのは、選んだリレーが止まったときや、負荷 80 以上になったときだけで、そのリレーの分だけを入れ替えます。</li>
</ol>
<p>ランダムに作った1万個の鍵での試算では、限界の違う7台に利用者が加わっていっても、どのリレーも限界の約80%でそろい、1台が止まっても、そのリレーの利用者だけが移りました（割り当ての仕様の下書き §13）。</p>

<h2><span class="n">5c</span>クライアントアプリの開発者へのお願い</h2>
<p>クラスタが役に立つかどうかは、アプリが対応してくれるかどうかで決まります。お願いしたいことは次のとおりです。</p>
<div class="wrap"><table>
<tr><th>お願い</th><th>理由</th><th>手間</th></tr>
<tr><td>1. 投稿に、クラスタの印を付ける<br><code>["C", "jp-cluster"]</code> を、ふつうの投稿・リアクション・削除依頼に付ける（利用者が選べるとよい）</td><td>印の付いた投稿だけが、メンバー全員に写る。印がないと、書いたリレーにしか残らない。</td><td>タグを1つ足すだけ</td></tr>
<tr><td>2. つなぐ先を、申告と測定から選ぶ<br>上の「振り分ける」の1〜5</td><td>決め打ちの主要なリレーに集中しなくなり、混んだリレーや止まったリレーを自動で避けられる。</td><td>ライブラリを用意する（JavaScript 版あり）</td></tr>
<tr><td>3. 混んでいる合図に従う<br>リレーが <code>rate-limited:</code> や <code>blocked:</code> を返したら、しばらくそのリレーへの送信を控える</td><td>無理に送り続けると、リレーの負担がさらに増える。</td><td>エラー時の待ち時間を入れる</td></tr>
<tr><td>4. 申告がないときは、今までどおり<br>申告や記録が取れないときは、利用者のリレー一覧（NIP-65）で動く</td><td>クラスタは、今の仕組みを置き換えるのではなく、足すもの。</td><td>今のまま</td></tr>
<tr><td>5. 選んだ結果を残す（任意）<br>接続チケット（kind 30168、案）として、利用者の鍵で署名して公開する</td><td>次の起動で同じ接続先を使える。リレーは混雑時に、チケットを持つ利用者を優先できる。</td><td>任意</td></tr>
</table></div>
<p>1 だけでも、投稿がクラスタ全体に残るようになります。2 まで対応すると、利用者がばらけて、リレーの負担が分かれます。</p>

<h2><span class="n">6</span>まとめ</h2>
<div class="wrap"><table>
<tr><th></th><th>今</th><th>クラスタ</th></tr>
<tr><td>つなぎ方</td><td>ほぼ全員が同じ数台</td><td>メンバーの中から、空き具合と調子で割り当て</td></tr>
<tr><td>1台止まったとき</td><td>書く先・読む先の一部が一度に消える</td><td>その利用者だけが、ほかのメンバーへ移る</td></tr>
<tr><td>運営者がやめたとき</td><td>過去の投稿が消え、利用者はばらばらの代わりを探す</td><td>投稿はほかのメンバーに残り、利用者もクラスタの中に残る</td></tr>
<tr><td>リレーどうしの写し方</td><td>全部写す（スパムも大量のエフェメラルも）。相手は個別の設定で、外から見えない</td><td>印付きだけを、各自の検査を通して写す。メンバーは公開の申告と投票で決まる</td></tr>
<tr><td>リレーの負荷</td><td>外から見えない。限界を超えても利用者が来続ける</td><td>5分ごとに公開。混む前に、新しい利用者をほかのメンバーへ分ける</td></tr>
</table></div>

<h2><span class="n">7</span>解決しないこと・気をつけること</h2>
<ul>
  <li>クラスタで回るのは、<code>C</code> の印が付いた投稿だけです。印を付けるには、アプリの対応が要ります。印のない投稿は今までどおり書いたリレーにしかありません。</li>
  <li>NIP-17 の DM は受け取る人の受信用リレーに届けるので、クラスタとは関係ありません。</li>
  <li>自己申告は信頼しているリレーどうしで使う前提です。設定の間違いは外からの測定で見つけます。</li>
  <li>今までの仕組みも残ります。申告や記録が取れないときは、アプリは今までどおりリレー一覧（NIP-65）で動きます。</li>
</ul>

<footer>下書き。数字は 2026-12-19 のぴーこ2の集計（r.kojira.io・yabu.me から読んだリレー一覧 199人分、r.kojira.io の書き込みの記録）。過去の出来事は kojira のリレーの運用記録から。wirednet → yabu.me の取り込みは kojira の把握による。</footer>
</main>
</body>
</html>'''
open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..', 'drafts', 'why-cluster.html'),'w').write(html)
print('ok', len(html))
