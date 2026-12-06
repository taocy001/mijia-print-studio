"""Check the thumbnail corner badge and its tap target in the actual editor."""
import argparse
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


ASSETS = Path(__file__).resolve().parents[1] / 'assets'


def route_asset(route):
    path = urlsplit(route.request.url).path
    if path == '/api/state':
        route.fulfill(json={'device': {}, 'history': [], 'permission': True})
        return
    assert route.request.method == 'GET'
    file = ASSETS / (path.lstrip('/') or 'index.html')
    if file.is_file():
        route.fulfill(body=file.read_bytes(), content_type=mimetypes.guess_type(file)[0])
    else:
        route.fulfill(status=404)


MEASURE = """button => {
    const photo = button.previousElementSibling, tile = photo.getBoundingClientRect();
    const cross = button.querySelector('svg').getBoundingClientRect();
    const cx = cross.x + cross.width/2, cy = cross.y + cross.height/2;
    const radius = parseFloat(getComputedStyle(photo).borderTopRightRadius);
    const inset = radius * (1 - Math.SQRT1_2);
    const hit = (x,y) => document.elementFromPoint(x,y)?.closest('button');
    const target = button.getBoundingClientRect();
    const badge = getComputedStyle(button,'::before');
    // Its 50% translation puts the painted disk's center exactly at top/right.
    const bx = target.right - parseFloat(badge.right), by = target.top + parseFloat(badge.top);
    const border = badge.boxSizing==='content-box' ? parseFloat(badge.borderLeftWidth) : 0;
    const badgeRadius = parseFloat(badge.width)/2 + border;
    return {
        error: Math.max(Math.abs(cx - tile.right + inset), Math.abs(cy - tile.top - inset),
                        Math.abs(bx-cx), Math.abs(by-cy)),
        inset: [tile.right-cx, cy-tile.top], size: [target.width, target.height],
        badgeHits: Array.from({length:32},(_,i)=>i*Math.PI/16).every(angle=>
            hit(bx+(badgeRadius-1)*Math.cos(angle), by+(badgeRadius-1)*Math.sin(angle))===button),
        photoHit: hit(tile.x+tile.width/2,tile.y+tile.height/2)===photo,
        bottomEdgeHit: hit(tile.right-3,tile.bottom-3)===photo,
        center: [cx,cy],
    };
}"""


def check(engine, browser, width, height):
    mobile = width < 1000
    page = browser.new_page(viewport={'width':width, 'height':height}, is_mobile=mobile, has_touch=mobile)
    page.route('**/*', route_asset)
    page.goto('http://studio.test')
    page.evaluate('LayerEditor.ready')
    page.evaluate("""async () => {
        await addPhotos(Array.from({length:6},()=>({src:'/sample.svg'})));
        state.photos.forEach((p,i)=>p.caption=String(i));render();
    }""")
    for layout, halves in [('portrait','上下'), ('landscape','左右')]:
        page.evaluate("layout=>{state.media=5014;state.splitLayout=layout;render()}", layout)
        badges = page.locator('#photos .split-position')
        assert badges.all_text_contents() == [f'{i//2+1}页·{halves[i%2]}' for i in range(6)]
        for i, badge in enumerate(badges.all()):
            position = badge.evaluate("""b=>{
                const p=b.parentElement, box=b.getBoundingClientRect(), tile=p.getBoundingClientRect();
                const text=document.createRange();text.selectNodeContents(b);
                return [text.getClientRects().length,box.height,box.width<tile.width,
                        Math.abs(tile.bottom-p.clientTop-box.bottom)<1,p.getAttribute('aria-label')];
            }""")
            assert position[:4] == [1,12,True,True], (engine,width,height,i,position)
            assert f'第 {i//2+1} 页 · {halves[i%2]}幅' in position[4]
    page.evaluate('state.media=5012;render()')
    assert page.locator('#photos .split-position').count() == 0
    for index in range(6):
        button = page.locator(f'[data-remove-photo="{index}"]')
        button.scroll_into_view_if_needed()
        result = button.evaluate(MEASURE)
        assert (result['error'] < 0.2 and min(result['size']) >= 40 and
                result['badgeHits'] and result['photoHit'] and result['bottomEdgeHit']), (engine,width,height,index,result)
    cross = page.locator('[data-remove-photo="3"] svg')
    cross.scroll_into_view_if_needed()
    if mobile:
        cross.tap()
    else:
        cross.click()
    assert page.evaluate('state.photos.map(p=>p.caption)') == ['0','1','2','4','5']
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--webkit-executable')
    args = parser.parse_args()
    with sync_playwright() as pw:
        engines = [(pw.chromium,{})]
        if args.webkit_executable:
            engines.append((pw.webkit,{'executable_path':args.webkit_executable}))
        for engine,options in engines:
            with engine.launch(**options) as browser:
                for width,height in [(420,912),(912,420),(320,720),(568,320),(1280,800)]:
                    check(engine.name,browser,width,height)
            print(f'PASS {engine.name}: six rounded corners, 40px targets, photo selection and deletion')
