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

# ---------- Fig 1: connections ----------
def fig1_before():
    b=title("今：フォローの数だけ、つなぐ先が増える")
    cx,cy,R=320,300,200
    for i in range(12):
        a=-math.pi/2+i*2*math.pi/12
        x,y=cx+R*math.cos(a),cy+R*math.sin(a)*0.85
        b+=line(cx,cy,x,y,BLUE,2.2)
    for i in range(12):
        a=-math.pi/2+i*2*math.pi/12
        x,y=cx+R*math.cos(a),cy+R*math.sin(a)*0.85
        b+=relay(x,y,f"R{i+1}",w=62,h=38,fs=17)
    b+=f'<circle cx="{cx}" cy="{cy}" r="46" fill="{SOFT}"/>'+phone(cx,cy,BLUE,1.25)
    b+=badge(320,548,"接続 12本",RED)
    return svg(640,590,b,"今：スマホが12台のリレーにつなぐ")
def fig1_after():
    b=defs()+title("クラスタ：2〜3台につなぐだけで、全体が読める")
    # cluster box
    b+=f'<rect x="60" y="70" width="520" height="250" rx="24" fill="#eef8f1" fill-opacity=".92" stroke="{GREEN}" stroke-width="3" stroke-dasharray="10 6"/>'
    b+=f'<text x="84" y="104" font-size="20" font-weight="700" fill="{GREEN}">jp-cluster（互いに投稿を取り込み合う）</text>'
    pos={'A':(150,170),'B':(320,150),'C':(490,170),'D':(220,270),'E':(420,270)}
    for p,q in [('A','B'),('B','C'),('A','D'),('D','E'),('E','C'),('B','E'),('A','E'),('B','D')]:
        b+=line(*pos[p],*pos[q],GREEN,3)
    for k,(x,y) in pos.items(): b+=relay(x,y,k,stroke=GREEN)
    px,py=320,470
    links=''.join(line(px,py-34,x,y+22,BLUE,3.5) for x,y in (pos['A'],pos['B'],pos['E']))
    b=b.replace(f'<rect x="60" y="70"', links+f'<rect x="60" y="70"',1)
    b+=f'<text x="420" y="455" font-size="18" fill="{BLUE}">メンバーのうち3台に</text><text x="420" y="478" font-size="18" fill="{BLUE}">つなぐ</text>'
    b+=phone(px,py,BLUE,1.25)
    b+=badge(320,548,"接続 3本",GREEN)
    return svg(640,590,b,"クラスタ：スマホが3台のメンバーにつなぎ、全体の投稿が読める")

# ---------- Fig 2: outage ----------
def users_row(y,assign,colors,dead_idx=None,moved=None):
    s=''; n=len(assign)
    for i,a in enumerate(assign):
        x=50+i*(540/(n-1))
        c=RED if (dead_idx is not None and a==dead_idx and not moved) else colors[a]
        s+=phone(x,y,c,0.75)
    return s
def fig2_before():
    b=title("今：みんなが同じ2台につなぐ。1台止まると…")
    big={'大1':(200,150),'大2':(440,150)}
    n=14; ys=420
    for i in range(n):
        x=50+i*(540/(n-1)); a='大1' if i%2==0 else '大2'
        c=RED if a=='大1' else BLUE
        b+=line(x,ys-22,*big[a],c, 2 if a=='大2' else 2.5, "6 5" if a=='大1' else None)
    b+=relay(*big['大1'],'大1',w=120,h=60,fs=24,dead=True)+relay(*big['大2'],'大2',w=120,h=60,fs=24)
    for i in range(n):
        x=50+i*(540/(n-1)); a='大1' if i%2==0 else '大2'
        b+=phone(x,ys,RED if a=='大1' else BLUE,0.75)
    b+=f'<text x="320" y="510" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">半分の利用者が、一度に使えなくなる</text>'
    b+=f'<text x="320" y="540" text-anchor="middle" font-size="18" fill="{DIM}">そこにしか書かれていない投稿も、読めなくなる</text>'
    b+=f'<text x="320" y="96" text-anchor="middle" font-size="17" fill="{DIM}">アプリに決め打ちされた大きなリレー</text>'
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

# ---------- Fig 3: reach ----------
def fig3_before():
    b=defs()+title("今：書いたリレーと、読むリレーが違うと届かない")
    b+=person(110,160,PUR,"アリス")+person(530,160,BLUE,"ボブ")
    b+=relay(220,330,"A",w=100,h=56,fs=24)+relay(420,330,"B",w=100,h=56,fs=24)
    b+=line(130,210,200,300,PUR,3.5,arrow=True)
    b+=f'<text x="120" y="275" font-size="18" fill="{PUR}">書く</text>'
    b+=line(440,300,515,210,BLUE,3.5,arrow=True)
    b+=f'<text x="490" y="275" font-size="18" fill="{BLUE}">読む</text>'
    b+=line(272,330,368,330,RED,3,"8 6")
    b+=f'<g stroke="{RED}" stroke-width="5"><line x1="305" y1="313" x2="335" y2="347"/><line x1="335" y1="313" x2="305" y2="347"/></g>'
    b+=f'<text x="320" y="430" text-anchor="middle" font-size="21" font-weight="700" fill="{RED}">アリスの投稿は、ボブに見えない</text>'
    b+=f'<text x="320" y="462" text-anchor="middle" font-size="18" fill="{DIM}">見るには、ボブのアプリが A にもつなぐ必要がある</text>'
    return svg(640,490,b,"今：アリスはAに書き、ボブはBから読むので届かない")
def fig3_after():
    b=defs()+title("クラスタ：印を付けた投稿は、メンバー全員に写る")
    b+=f'<rect x="150" y="270" width="340" height="120" rx="20" fill="#eef8f1" stroke="{GREEN}" stroke-width="2.5" stroke-dasharray="10 6"/>'
    b+=person(110,160,PUR,"アリス")+person(530,160,BLUE,"ボブ")
    b+=relay(220,330,"A",w=100,h=56,fs=24,stroke=GREEN)+relay(420,330,"B",w=100,h=56,fs=24,stroke=GREEN)
    b+=line(130,210,200,300,PUR,3.5,arrow=True)
    b+=f'<text x="40" y="262" font-size="17" fill="{PUR}">書く</text><text x="40" y="284" font-size="15" fill="{PUR}">（C 印付き）</text>'
    b+=line(440,300,515,210,BLUE,3.5,arrow=True)
    b+=f'<text x="490" y="275" font-size="18" fill="{BLUE}">読む</text>'
    b+=f'<path d="M272,322 L368,322" stroke="{GREEN}" stroke-width="4" marker-end="url(#arg)"/><path d="M368,340 L272,340" stroke="{GREEN}" stroke-width="4" marker-end="url(#arg)"/>'
    b+=f'<text x="320" y="375" text-anchor="middle" font-size="16" fill="{GREEN}">取り込み合う</text>'
    b+=f'<text x="320" y="430" text-anchor="middle" font-size="21" font-weight="700" fill="{GREEN}">アリスの投稿は、ボブに届く</text>'
    b+=f'<text x="320" y="462" text-anchor="middle" font-size="18" fill="{DIM}">ボブのアプリは、B につなぐだけでよい</text>'
    return svg(640,490,b,"クラスタ：AとBが取り込み合うので、アリスの投稿がボブに届く")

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
figs={k:uniq(v(),k) for k,v in dict(f1b=fig1_before,f1a=fig1_after,f2b=fig2_before,f2a=fig2_after,f3b=fig3_before,f3a=fig3_after,f4b=fig4_before,f4a=fig4_after).items()}

html=f'''<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>クラスタで何が変わるのか（relay-discovery）</title>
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
  table {{ border-collapse:collapse; width:100%; font-size:15px; margin:12px 0; }}
  th, td {{ border:1px solid var(--line); padding:9px 10px; text-align:left; vertical-align:top; }}
  th {{ background:var(--soft); }}
  .wrap {{ overflow-x:auto; }}
  .note {{ border-left:4px solid var(--warn); background:#fff6ec; padding:10px 16px; border-radius:0 8px 8px 0; margin:14px 0; }}
  footer {{ margin-top:50px; padding-top:14px; border-top:1px solid var(--line); font-size:13px; color:var(--dim); }}
  footer a {{ color:var(--acc); }}
  @media (max-width:720px) {{ .pair {{ grid-template-columns:1fr; }} body {{ font-size:15px; }} h1 {{ font-size:23px; }} }}
</style>
</head>
<body>
<main>
<span class="status">説明資料・2026年12月</span>
<h1>クラスタで何が変わるのか<br>今のつなぎ方と比べて</h1>
<p class="lead">Nostr のアプリは、今はたくさんのリレーにつないだり、決め打ちの大きなリレーにつないだりしています。リレーどうしが「クラスタ」を組むと、何が解決するのかを、図で比べます。</p>

<h2><span class="n">1</span>つなぐ先の数</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f1b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f1a']}</figure>
</div>
<p>今の Nostr では、フォローしている人がそれぞれ別のリレーに書いているので、アプリはその全部につなぎに行きます（アウトボックスモデル）。フォローが増えるほど、つなぐ先も増えます。</p>
<div class="solves"><b>解決すること</b>：クラスタのメンバーは、互いに投稿を取り込み合うので、どのメンバーにも全体の投稿があります。アプリは2〜3台につなぐだけで、クラスタ全体が読めます。スマホの電池と通信量が減り、起動も速くなります。</div>

<h2><span class="n">2</span>集中と、止まったとき</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f2b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f2a']}</figure>
</div>
<p>多くのアプリは、よく知られた少数の大きなリレーを決め打ちしています。そこに利用者が集まり、そのリレーが止まったり、上限で断ったりすると、大勢が一度に困ります。</p>
<div class="solves"><b>解決すること</b>：
<ul>
  <li><b>ばらける</b>：アプリは、各リレーの自己申告（負荷・受けられる量）と、ほかのリレーが外から測った稼働の記録から、自分の npub をもとに接続先を決めます。空いていて調子のよいリレーほど、多くの利用者が割り当てられます。</li>
  <li><b>止まっても、その分だけ</b>：1台が止まると、そのリレーを使っていた利用者だけが、ほかのメンバーへ移ります。ほかの利用者は動きません。投稿はほかのメンバーにも写しがあるので、なくなりません。</li>
</ul></div>

<h2><span class="n">3</span>投稿が届くか</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f3b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f3a']}</figure>
</div>
<p>今は、書いた人と読む人が同じリレーにつないでいないと、投稿は届きません。読む側のアプリが、書いた人のリレーを知っていて、そこにつなぐ必要があります。</p>
<div class="solves"><b>解決すること</b>：投稿に <code>["C", "jp-cluster"]</code> の印を付けると、メンバー全員に写ります。書いた人と読む人が、それぞれ別のメンバーにつないでいても届きます。</div>

<h2><span class="n">4</span>運営者の声</h2>
<div class="pair">
  <figure><span class="tag now">今</span>{figs['f4b']}</figure>
  <figure><span class="tag cl">クラスタ</span>{figs['f4a']}</figure>
</div>
<p>今は、リレーの運営者が「混んでいる」「この使い方は困る」と思っても、アプリに伝える手段がありません。できるのは、BAN や上限で断ることだけです。</p>
<div class="solves"><b>解決すること</b>：
<ul>
  <li>リレーは、負荷・受けられる量・受ける用途と国を、5分ごとに自分の鍵で署名して出します。アプリはそれを読んで、送り先を選びます。</li>
  <li>誰をクラスタに入れるかは、メンバーの運営者の過半数の投票で決めます。1人の判断で、ほかの人のリレーが変わることはありません。</li>
  <li>BAN のリストは共有しません。取り込む投稿にも、各リレーが自分の BAN と上限をかけます。</li>
</ul></div>

<h2><span class="n">5</span>まとめ</h2>
<div class="wrap"><table>
<tr><th></th><th>今</th><th>クラスタ</th></tr>
<tr><td>つなぐ先</td><td>フォローの数だけ増える</td><td>2〜3台</td></tr>
<tr><td>利用者の分かれ方</td><td>決め打ちの大きなリレーに集中</td><td>空き具合と調子に応じて、ばらける</td></tr>
<tr><td>1台止まったとき</td><td>そこを使う全員が困る。投稿も読めない</td><td>その利用者だけが移る。投稿は残る</td></tr>
<tr><td>投稿が届く条件</td><td>同じリレーにつないでいること</td><td>同じクラスタのどれかにつないでいること</td></tr>
<tr><td>運営者の意思</td><td>伝える手段がない</td><td>自己申告で伝え、仲間は投票で決める</td></tr>
<tr><td>中心になる管理者</td><td>（なし）</td><td>なし。公開の記録と投票だけで動く</td></tr>
</table></div>

<h2><span class="n">6</span>解決しないこと・気をつけること</h2>
<ul>
  <li><b>印を付けた投稿だけ</b>：クラスタで回るのは、<code>C</code> の印が付いた投稿だけです。印のない投稿は、今までどおり書いたリレーにしかありません。</li>
  <li><b>DM はそのまま</b>：NIP-17 の DM は、受け取る人の受信用リレーに届けるので、クラスタとは関係ありません。</li>
  <li><b>保存の量が増える</b>：メンバーは、クラスタ全体の印付きの投稿を保存します。なので、クラスタは小さく（数台〜十数台）、1つのコミュニティや用途にまとめるのが向いています。</li>
  <li><b>運営者どうしの信頼が前提</b>：自己申告は、信頼しているリレーどうしで使う前提です。設定の間違いは、外からの測定で見つけます。</li>
  <li><b>今までの仕組みも残る</b>：申告や記録が取れないときは、アプリは今までどおり NIP-65 のリレー一覧で動きます。</li>
</ul>

<h2><span class="n">7</span>今どこまでできているか</h2>
<div class="wrap"><table>
<tr><th>できていること</th><th>これから</th></tr>
<tr><td>
<ul>
  <li>自己申告（負荷・用途・国・運営者）を、複数のリレーが5分ごとに公開</li>
  <li>ほかのリレーが外から測る稼働の記録と、誰でも見られる稼働のページ</li>
  <li>クラスタのポリシーと投票（運営者コンソール）</li>
  <li>strfry どうしの取り込み（試験済み）</li>
</ul></td><td>
<ul>
  <li>本番のクラスタ（jp-cluster）の開始</li>
  <li>strfry 以外のリレー向けの取り込み</li>
  <li>受けられる量（capacity）の申告</li>
  <li>アプリが接続先を決める仕組み（仕様の下書きあり）と、それを使うアプリ</li>
</ul></td></tr>
</table></div>

<footer>
  relay-discovery ・ <a href="./">運営者向けの案内</a> ・ <a href="cluster.html">クラスタの仕組み</a> ・ <a href="uptime/">リレーの稼働</a> ・ <a href="check/">自己申告の確認</a> ・ <a href="https://github.com/kojira/relay-discovery">github.com/kojira/relay-discovery</a>
</footer>
</main>
</body>
</html>'''
open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..', 'drafts', 'why-cluster.html'),'w').write(html)
print('ok', len(html))
