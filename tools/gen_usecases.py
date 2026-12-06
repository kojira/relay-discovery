# Generates the ユースケース section (HTML) with before/after SVG panels.
FG="#1c2430"; DIM="#5b6878"; LINE="#d9e0e8"; SOFT="#f4f7fa"
BLUE="#1f6feb"; GREEN="#1a7f37"; RED="#c62828"; PUR="#7a3fc4"; GRAY="#9aa6b3"
mid=[0]
def mk(color):
    mid[0]+=1; i=f"u{mid[0]}"
    return i, f'<marker id="{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="{color}"/></marker>'
class P:
    def __init__(s): s.d=[]; s.defs=[]; s.m={}
    def arrowid(s,c):
        if c not in s.m:
            i,m=mk(c); s.m[c]=i; s.defs.append(m)
        return s.m[c]
    def box(s,x,y,w,h,t,sub=None,fill="#fff",stroke=FG,sw=1.5,bold=True,rx=8,tc=FG,dash=None,fs=13):
        da=f' stroke-dasharray="{dash}"' if dash else ''
        s.d.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{da}/>')
        cy=y+h/2+(-3 if sub else 5)
        s.d.append(f'<text x="{x+w/2}" y="{cy}" text-anchor="middle" font-size="{fs}" fill="{tc}"{" font-weight=\"700\"" if bold else ""}>{t}</text>')
        if sub: s.d.append(f'<text x="{x+w/2}" y="{cy+16}" text-anchor="middle" font-size="11" fill="{DIM}">{sub}</text>')
    def circ(s,x,y,r,t="",fill="#fff",stroke=FG,sw=1.5,tc=FG,fs=12):
        s.d.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
        if t: s.d.append(f'<text x="{x}" y="{y+4}" text-anchor="middle" font-size="{fs}" fill="{tc}" font-weight="700">{t}</text>')
    def line(s,d,c=FG,w=1.8,arrow=True,dash=None):
        a=f' marker-end="url(#{s.arrowid(c)})"' if arrow else ''
        da=f' stroke-dasharray="{dash}"' if dash else ''
        s.d.append(f'<path d="{d}" stroke="{c}" stroke-width="{w}" fill="none"{a}{da}/>')
    def text(s,x,y,t,c=DIM,fs=12,anchor="middle",bold=False):
        s.d.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-size="{fs}" fill="{c}"{" font-weight=\"700\"" if bold else ""}>{t}</text>')
    def svg(s,label):
        return (f'<svg viewBox="0 0 360 230" role="img" aria-label="{label}"><defs>{"".join(s.defs)}</defs>'
                f'<g font-family="inherit">{"".join(s.d)}</g></svg>')

def pair(before,after,blabel,alabel):
    return ('<div class="ba">'
            f'<div class="panel before"><div class="tag">今</div>{before.svg(blabel)}</div>'
            f'<div class="panel after"><div class="tag">リレーディスカバリーを使うと</div>{after.svg(alabel)}</div>'
            '</div>')

cases=[]

# 1 WebRTC rooms
b=P()
for i,(n,y) in enumerate([("部屋 A",30),("部屋 B",97),("部屋 C",164)]):
    b.box(16,y,80,34,n,rx=17,fill=SOFT,stroke=LINE)
for ry in (60,135):
    b.box(236,ry,108,40,"決め打ちのリレー",fill="#fde8e8",stroke=RED,sw=2,fs=11.5)
for y in (47,114,181):
    for ry in (80,155):
        b.line(f"M96,{y} C160,{y} 170,{ry} 234,{ry}",RED,1.6)
b.text(180,222,"全部の部屋が同じリレーに集中",RED)
a=P()
cols={"部屋 A":BLUE,"部屋 B":GREEN,"部屋 C":PUR}
rel=[14,48,82,116,150,184]
for i,y in enumerate(rel): a.box(250,y,94,26,f"リレー {i+1}",bold=False,fs=12)
plan={"部屋 A":(30,[0,1,2]),"部屋 B":(97,[3,4,5]),"部屋 C":(164,[1,3,5])}
fills={BLUE:"#e8f0fe",GREEN:"#ecf8ef",PUR:"#f3ebfb"}
for n,(y,rs) in plan.items():
    c=cols[n]; a.box(16,y,80,34,n,rx=17,fill=fills[c],stroke=c)
    for r in rs: a.line(f"M96,{y+17} L248,{rel[r]+13}",c,1.6)
a.text(180,224,"部屋ごとに別の3つ。1つあたりの負担が減る",GREEN)
cases.append(("WebRTC の通話・ゲーム・共同編集のアプリ","自己申告の <code>U</code>（signaling）、部屋ごとの選び方",
 pair(b,a,"全部の部屋が決め打ちの2つのリレーに集中する図","部屋ごとに別のリレーの組が割り当てられる図"),
 ["部屋を作るときに、自己申告から「signaling に使えて、今空いているリレー」を集め、部屋 ID をもとに3つ選びます（自分で計算しても、seed に聞いてもかまいません）。",
  "同じ部屋の人は同じ3つに集まり、部屋が違えば別のリレーに散らばります。",
  "signaling を断っているリレーや、混んでいるリレーは返ってきません。"]))

# 2 operator chooses uses
b=P()
b.box(220,80,124,64,"あなたのリレー",fill="#fde8e8",stroke=RED,sw=2)
for i,(t,c,w) in enumerate([("普通の投稿",FG,1.6),("DM",FG,1.6),("signaling",FG,1.6),("大量の同期",RED,4)]):
    y=30+i*50
    b.box(10,y-15,100,30,t,bold=False,fill=SOFT,stroke=LINE,fs=12)
    b.line(f"M110,{y} C165,{y} 170,112 218,112",c,w)
b.text(282,170,"どの用途も入ってくる",RED)
b.text(282,188,"断るには BAN するしかない",RED)
a=P()
a.box(10,14,96,40,"アプリ",sub="bulk に使いたい",bold=True)
a.box(140,14,80,40,"seed",fill="#f0f6ff",stroke=BLUE,sw=2)
a.box(252,14,100,40,"bulk を受ける",sub="ほかのリレー",fill="#ecf8ef",stroke=GREEN)
a.line("M106,34 L138,34",FG); a.line("M220,34 L250,34",GREEN)
a.box(130,108,220,110,"",fill="#fff",stroke=FG,sw=2,bold=False)
a.text(240,130,"あなたのリレーの自己申告",FG,13,bold=True)
a.text(150,154,"social ✓   dm ✓   signaling ✓",FG,12,"start")
a.text(150,176,"bulk ✗",RED,12,"start",True)
a.text(150,198,"load 85% → 割り当てを止める",RED,12,"start")
a.line("M180,106 L180,58",BLUE,1.6,dash="5 4")
a.text(120,86,"申告を読む",BLUE,11.5)
a.line("M60,56 C60,140 90,160 128,160",GRAY,1.4,dash="3 4")
a.text(40,180,"bulk は",DIM,11.5); a.text(40,195,"来ない",DIM,11.5)
cases.append(("用途を選びたいリレー運営者","自己申告（<code>U</code>・<code>load</code>）",
 pair(b,a,"どの用途もリレーに入ってくる図","断った用途はほかのリレーに割り当てられる図"),
 ["「普通の投稿と DM は受けるが、大量の同期（bulk）は断る」と申告できます。",
  "自己申告を見るアプリは、断った用途にあなたのリレーを使いません。",
  "混んできたら（例：load 80% 超）、BAN しなくても、新しい割り当てが自動で止まります。"]))

# 3 mobile 3 relays
b=P()
b.box(14,88,74,54,"スマホ",fill="#fff",stroke=FG,sw=2,rx=12)
pts=[(250,20),(310,36),(236,58),(316,80),(250,102),(316,124),(236,146),(300,164)]
for x,y in pts:
    b.line(f"M88,115 L{x-14},{y}",RED,1.2,arrow=False)
for x,y in pts: b.circ(x,y,13,fill="#fde8e8",stroke=RED)
b.text(180,204,"相手のリレーを全部たどると",RED,11.5)
b.text(180,220,"つなぐ先が増える（電池・通信量）",RED,11.5)
a=P()
a.box(10,88,74,54,"スマホ",fill="#fff",stroke=FG,sw=2,rx=12)
a.box(130,12,222,190,"",fill="#f0f6ff",stroke=BLUE,sw=1.8,dash="6 4",bold=False,rx=14)
a.text(144,32,"組 jp-social",BLUE,12,"start",True)
nodes=[(180,70),(180,160),(260,115),(320,62),(320,168)]
for (x1,y1),(x2,y2) in [(nodes[0],nodes[1]),(nodes[0],nodes[2]),(nodes[1],nodes[2]),(nodes[2],nodes[3]),(nodes[2],nodes[4]),(nodes[3],nodes[4])]:
    a.line(f"M{x1},{y1} L{x2},{y2}",BLUE,1.3,arrow=False,dash="4 3")
for i,(x,y) in enumerate(nodes):
    a.circ(x,y,18,"ABCDE"[i],stroke=FG if i<3 else GRAY,sw=2 if i<3 else 1.2)
for x,y in nodes[:3]:
    a.line(f"M84,115 L{x-20},{y}",FG,2)
a.text(180,222,"3つだけ。組の中は裏で行き渡る",GREEN)
cases.append(("つなぐリレーを3つに絞りたいスマホのクライアント","クラスタ",
 pair(b,a,"スマホがたくさんのリレーにつなぐ図","スマホが組の中の3つだけにつなぐ図"),
 ["日本向けの組（例：jp-social）から3つにつなぎます。",
  "組のタグを付けた投稿は、組の全リレーに行き渡るので、3つから読むだけで組全体の投稿が読めます。",
  "1つが落ちても、残りの2つで足ります。"]))

# 4 region
b=P()
b.box(226,80,120,60,"国内向けリレー",sub="日本からだけ受ける",fill="#fff",stroke=FG,sw=2)
b.box(10,30,110,40,"国内の利用者",bold=False,fill=SOFT,stroke=LINE,fs=12)
b.box(10,150,110,40,"海外の利用者",bold=False,fill="#fde8e8",stroke=RED,fs=12)
b.line("M120,50 C170,50 180,100 224,104",FG)
b.line("M120,170 C170,170 180,120 210,118",RED,1.8,arrow=False,dash="5 4")
b.text(218,124,"✗",RED,18)
b.text(175,206,"一覧に載っていると、海外の人も",RED,11.5)
b.text(175,222,"使おうとして、つながらない",RED,11.5)
a=P()
a.box(10,22,104,40,"国内のアプリ",bold=False,fill=SOFT,stroke=LINE,fs=12)
a.box(10,160,104,40,"海外のアプリ",bold=False,fill=SOFT,stroke=LINE,fs=12)
a.box(140,90,74,44,"seed",fill="#f0f6ff",stroke=BLUE,sw=2)
a.box(248,22,104,44,"国内向けリレー",sub="accept-country JP",fill="#ecf8ef",stroke=GREEN,fs=12)
a.box(248,158,104,44,"ほかのリレー",sub="全世界",fill="#fff",stroke=FG,fs=12)
a.line("M114,42 C130,42 150,60 160,88",FG,1.5); a.text(62,82,"国＝JP",DIM,10.5)
a.line("M114,180 C130,180 150,160 160,136",FG,1.5)
a.line("M214,104 C230,90 236,60 246,48",GREEN)
a.line("M214,120 C230,140 236,170 246,176",GREEN)
a.text(180,222,"それぞれ、つながるリレーだけが返る",GREEN)
cases.append(("地域や言語でまとまりたいリレー","自己申告（<code>accept-country</code>）、クラスタ",
 pair(b,a,"海外の利用者が国内向けリレーにつながらない図","seedが地域に合うリレーだけを返す図"),
 ["日本国内からの接続だけを受けるリレーも、<code>accept-country</code> で申告すれば、国内向けのアプリにだけ返されます。",
  "海外から使おうとして、つながらずに困る人が出ません。",
  "国内向けのリレーどうしで組めば、組のタグが付いた投稿だけを行き来させられます。ほかのリレーの投稿を丸ごと取り込む必要はありません。"]))

# 5 new small relay
b=P()
b.box(10,30,90,36,"アプリ",bold=False,fill=SOFT,stroke=LINE)
b.box(10,100,90,36,"アプリ",bold=False,fill=SOFT,stroke=LINE)
b.box(220,20,124,40,"有名なリレー",fill="#fde8e8",stroke=RED,sw=2,fs=12)
b.box(220,80,124,40,"有名なリレー",fill="#fde8e8",stroke=RED,sw=2,fs=12)
for y in (48,118):
    b.line(f"M100,{y} C160,{y} 160,40 218,40",RED,2.2); b.line(f"M100,{y} C160,{y} 160,100 218,100",RED,2.2)
b.box(220,160,124,44,"新しいリレー",sub="誰も来ない",fill="#eceff3",stroke=GRAY,dash="5 4",tc=DIM,fs=12)
b.text(110,190,"決め打ちの一覧に",DIM,11.5); b.text(110,206,"載っていない",DIM,11.5)
a=P()
a.box(236,160,116,44,"新しいリレー",sub="自己申告を出す",fill="#ecf8ef",stroke=GREEN,sw=2,fs=12)
a.box(136,80,74,40,"seed",fill="#f0f6ff",stroke=BLUE,sw=2)
a.box(10,80,90,40,"アプリ",bold=False,fill=SOFT,stroke=LINE)
a.line("M250,158 C240,130 230,110 212,104",BLUE,1.5,dash="5 4"); a.text(214,148,"30166",BLUE,11,"end")
a.line("M134,100 L102,100",FG,1.5)
a.line("M56,122 C60,190 140,200 234,186",GREEN,2); a.text(110,212,"見つけてもらえる",GREEN,11.5)
a.circ(280,30,16,"A"); a.circ(336,30,16,"B")
a.line("M282,46 L292,158",BLUE,1.6,arrow=False); a.line("M334,46 L318,158",BLUE,1.6,arrow=False)
a.text(230,30,"組の2つと",BLUE,11,"end"); a.text(230,44,"相互に組む",BLUE,11,"end")
cases.append(("新しく始めた、小さなリレー","自己申告、seed、クラスタ",
 pair(b,a,"アプリが有名なリレーだけを使い、新しいリレーは使われない図","新しいリレーが自己申告を出してアプリに見つけてもらう図"),
 ["決め打ちの一覧に載っていないリレーは、今は使われる機会がほとんどありません。",
  "自己申告を出せば、アプリや seed に見つけてもらえます。",
  "今の組の2つと相互に組めば、組の投稿も最初から読めます。"]))

# 6 onboarding
b=P()
b.box(10,90,90,48,"はじめての",sub="利用者",fill=SOFT,stroke=LINE)
b.box(130,80,96,68,"",fill="#fff",stroke=FG,sw=1.5,bold=False)
b.text(178,100,"クライアント",FG,12,bold=True)
b.text(178,120,"固定の一覧",RED,11); b.text(178,136,"relay1・2・3",RED,11)
b.line("M100,114 L128,114",FG,1.5)
for y in (40,114,188):
    b.box(260,y-18,90,36,"",fill="#fde8e8",stroke=RED,sw=1.8)
    b.text(305,y+5,"混雑",RED,12,bold=True)
    b.line(f"M226,114 L258,{y}",RED,1.6)
b.text(180,222,"みんなが同じ一覧から始める",RED)
a=P()
a.box(10,90,80,48,"はじめての",sub="利用者",fill=SOFT,stroke=LINE)
a.box(112,90,84,48,"クライアント",fill="#fff",stroke=FG,fs=12)
a.line("M90,114 L110,114",FG,1.5)
a.box(146,16,70,36,"seed",fill="#f0f6ff",stroke=BLUE,sw=2)
a.line("M150,88 L170,54",BLUE,1.5); a.text(110,64,"social・JP",BLUE,10.5)
for i,(y,l) in enumerate([(40,"12%"),(114,"20%"),(188,"25%")]):
    a.box(246,y-18,104,36,"",fill="#ecf8ef",stroke=GREEN,sw=1.8)
    a.text(298,y+5,f"空き  load {l}",GREEN,12,bold=True)
    a.line(f"M196,114 L244,{y}",GREEN,1.6)
a.text(180,224,"今空いているリレーをすすめる",GREEN)
cases.append(("はじめての利用者に、リレーをすすめるクライアント","自己申告の <code>U</code>（social）・<code>accept-country</code>",
 pair(b,a,"全員が固定の一覧のリレーから始めて混雑する図","seedから今空いているリレーを受け取ってすすめる図"),
 ["アカウントを作るとき、決め打ちの一覧の代わりに、自己申告から「普通の投稿に使えて、今空いているリレー」を選んですすめます。",
  "利用者ごとに違うリレーをすすめられるので、最初から負荷が散らばります。"]))

out=['<!-- usecases -->','<h2 id="usecases"><span class="n">2</span>ユースケース</h2>',
     '<p>具体的には、次のような場面を想定しています。それぞれ、左が今の状態、右がこの仕組みを使ったときです。</p>']
for i,(t,uses,fig,pts) in enumerate(cases,1):
    out.append(f'<div class="uc"><h3><span class="ucn">{i}</span>{t}</h3>')
    out.append(f'<p class="uses">使う部分：{uses}</p>')
    out.append(fig)
    out.append('<ul>'+''.join(f'<li>{p}</li>' for p in pts)+'</ul></div>')
print('\n'.join(out))
