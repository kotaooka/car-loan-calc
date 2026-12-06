import sys, re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs' / 'screenshots'
FONT_DIR = Path(sys.argv[1] if len(sys.argv) > 1 else 'fonts')
URL = 'http://localhost:8765/index.html'

def font_css():
    css = ''
    for pkg, files in [('biz-udpgothic', ['400.css', '700.css'])]:
        base = next(FONT_DIR.glob(f'fontsource-{pkg}-*/package'))
        for f in files:
            css += re.sub(r'url\(\./files/([^)]+)\)', lambda m: f'url(https://fonts.local/{pkg}/{m.group(1)})', (base / f).read_text(encoding='utf-8'))
    return css

def route_fonts(page):
    css = font_css()
    page.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=css))
    def serve(r):
        pkg, name = r.request.url.split('https://fonts.local/')[1].split('/', 1)
        path = next(FONT_DIR.glob(f'fontsource-{pkg}-*/package/files')) / name
        r.fulfill(status=200, content_type='font/woff2' if name.endswith('woff2') else 'font/woff', body=path.read_bytes())
    page.route('https://fonts.local/**', serve)

def open_page(b, **ctx):
    pg = b.new_context(service_workers='block', **ctx).new_page()
    route_fonts(pg)
    pg.goto(URL); pg.wait_for_load_state('networkidle')
    pg.evaluate("localStorage.removeItem('car-loan-calc-inputs')"); pg.reload(); pg.wait_for_load_state('networkidle')
    pg.click('#cEx'); pg.wait_for_timeout(2600)
    ok = pg.evaluate("""async () => { await document.fonts.ready;
        return [document.fonts.check("15px 'BIZ UDPGothic'", "返済"), document.fonts.check("700 15px 'BIZ UDPGothic'", "19,900")]; }""")
    assert all(ok), f'フォント未読込: {ok}'
    pg.wait_for_timeout(300)
    return pg

def scroll_to(pg, sel):
    pg.evaluate(f"window.scrollTo(0, document.querySelector('{sel}').getBoundingClientRect().top + scrollY - 12)")
    pg.wait_for_timeout(200)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = open_page(b, viewport={'width': 1100, 'height': 1000}, color_scheme='light')
    pg.screenshot(path=str(OUT / 'main.png'), full_page=False)
    svg = pg.evaluate("document.querySelector('#cFig svg').outerHTML")
    vars_css = pg.evaluate("""() => { const s = getComputedStyle(document.documentElement);
        return ['--surface','--ink','--ink2','--muted','--line','--grid','--accent','--accent-weak','--s1','--s2','--s3','--s4','--ng','--f-ui','--f-num'].map(v => v + ':' + s.getPropertyValue(v)).join(';'); }""")
    o = b.new_context(viewport={'width': 1200, 'height': 630}, service_workers='block').new_page()
    route_fonts(o)
    kpi = pg.evaluate("""() => Object.fromEntries([...document.querySelectorAll('#cKpi > div')].map(d => [d.querySelector('span').textContent.trim(), d.querySelector('b').firstChild.textContent.trim()]))""")
    title = pg.evaluate("document.getElementById('cTitle').textContent.trim()")
    mark = pg.evaluate("document.querySelector('header.top .mark').outerHTML")
    row = lambda k: f"""<div style="display:flex;justify-content:space-between;align-items:baseline;padding:12px 0;border-top:1px solid #c9d1dc"><span style="font-size:22px;font-weight:700">{k}</span><span style="font-size:30px;font-weight:700">{kpi[k]}<small style="font-size:18px;font-weight:400;margin-left:4px">円</small></span></div>"""
    o.set_content(f"""<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700"></head>
      <body style="margin:0;width:1200px;height:630px;background:#fff;font-family:'BIZ UDPGothic';color:#1f2833;font-variant-numeric:tabular-nums;box-sizing:border-box;display:flex;flex-direction:column;{vars_css}">
      <div style="height:78px;display:flex;align-items:center;gap:14px;padding:0 56px">{mark.replace('class="mark"', 'width="40" height="40"')}<span style="font-size:30px;font-weight:700;color:#1b3a6b;letter-spacing:.04em">自動車ローン計算機</span></div>
      <div style="height:14px;background:#1b3a6b"></div>
      <div style="background:#eaf0f7;border-bottom:1px solid #c9d1dc;padding:22px 56px 20px">
        <div style="font-size:46px;font-weight:700;letter-spacing:.03em;line-height:1.3">自動車ローン 返済シミュレーション</div>
        <div style="font-size:23px;color:#5a6573;margin-top:6px">月々の支払額と利息を、残価・ボーナス・繰上げ返済で比べる</div></div>
      <div style="flex:1;display:flex;gap:32px;padding:26px 56px 30px;min-height:0">
        <div style="flex:0 0 470px;border:1px solid #c9d1dc;border-top:6px solid #1b3a6b;padding:0 26px 4px;display:flex;flex-direction:column">
          <div style="margin:0 -26px 8px;padding:10px 26px;background:#f5f6f8;border-bottom:1px solid #c9d1dc;font-size:19px;color:#5a6573">{title}</div>
          <div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding-bottom:6px">
          <div style="display:flex;justify-content:space-between;align-items:baseline;padding:6px 0 14px"><span style="font-size:24px;font-weight:700">月々の支払額</span>
          <span style="font-size:58px;font-weight:700;color:#1b3a6b"><span style="text-decoration:underline 6px #d9620b;text-underline-offset:10px;text-decoration-skip-ink:none">{kpi['月々の支払額']}</span><small style="font-size:22px;color:#1f2833;margin-left:4px">円</small></span></div>
          {row('利息の合計')}{row('ローンの支払総額')}</div></div>
        <div style="flex:1;border:1px solid #c9d1dc;background:#f5f6f8;padding:8px;display:flex;align-items:center;min-width:0">{svg}</div></div></body></html>""")
    o.wait_for_load_state('networkidle'); o.evaluate("document.fonts.ready"); o.wait_for_timeout(300)
    o.screenshot(path=str(ROOT / 'og.png'))
    pg.click('nav.tabs button[data-tab="rates"]'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / 'rates.png'), full_page=False)
    m = open_page(b, viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme='light')
    m.evaluate('window.scrollTo(0, 0)'); m.wait_for_timeout(200)
    m.screenshot(path=str(OUT / 'mobile.png'))
    b.close()
print('docs/screenshots/ に保存しました')
