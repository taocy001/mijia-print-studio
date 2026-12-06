"""Exercise the browser picker and retries with synthetic photos and no printer."""
import argparse
import io
import mimetypes
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image
from playwright.sync_api import expect, sync_playwright


ASSETS = Path(__file__).resolve().parents[1] / 'assets'
PHOTO = io.BytesIO()
Image.new('RGB', (80, 60), '#cc3344').save(PHOTO, 'JPEG')


def check(browser):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    errors, uploads, held = [], [], []
    reads = Counter()
    page.on('pageerror', lambda error: errors.append(str(error)))
    # Mark the request with the test filename so both engines can identify it in routing.
    page.add_init_script("""const originalFetch = window.fetch;
        window.fetch = (url, options) => {
          if (options?.body instanceof File)
            options.headers['X-Test-File'] = options.body.name.split('.')[0];
          return originalFetch(url, options);
        };""")

    def receipt(route, name):
        route.fulfill(json={'src': f'/private/photos/{name}.jpg', 'width': 80, 'height': 60})

    def route_request(route):
        path = urlparse(route.request.url).path
        if path == '/api/state':
            route.fulfill(json={'permission': True, 'device': {}, 'history': []})
        elif path == '/api/upload':
            name = route.request.headers['x-test-file']
            uploads.append(name)
            if name == 'a' and uploads.count(name) == 1:
                held.append(route)
            elif name == 'b' and uploads.count(name) == 1:
                route.fulfill(status=401, json={'error': '请重新配对'})
            elif name == 'single' and uploads.count(name) == 1:
                route.abort('failed')
            else:
                receipt(route, name)
        elif path.startswith('/private/photos/'):
            reads[path] += 1
            broken = path.endswith('/c.jpg') and reads[path] == 1
            route.fulfill(body=b'broken' if broken else PHOTO.getvalue(), content_type='image/jpeg')
        else:
            assert route.request.method == 'GET'
            file = ASSETS / (path.lstrip('/') or 'index.html')
            if file.is_file():
                route.fulfill(body=file.read_bytes(), content_type=mimetypes.guess_type(file)[0])
            else:
                route.fulfill(status=404)

    page.route('**/*', route_request)
    page.goto('http://studio.test')
    page.wait_for_function('window.PhotoCapture && window.BrowserTransport')
    page.evaluate('LayerEditor.ready')

    def choose(names):
        with page.expect_file_chooser() as chooser:
            page.locator('#addMore').click()
        assert chooser.value.element.evaluate("el => el.id === 'galleryInput' && el.isConnected")
        chooser.value.set_files([{'name': n+'.jpg', 'mimeType': 'image/jpeg',
                                  'buffer': PHOTO.getvalue()} for n in names])

    dialog = page.locator('#galleryImport')
    resume = page.locator('#galleryContinue')
    back = page.locator('#galleryBack')
    choose([])
    expect(dialog).to_be_hidden()
    choose(['a', 'b', 'c'])
    resume.click()
    expect(page.locator('#galleryStatus')).to_contain_text('已选 3 张')
    page.wait_for_function("document.querySelector('#galleryStatus').textContent.includes('正在上传')")
    back.click()
    expect(page.locator('#galleryStatus')).to_contain_text('已暂停')
    resume.click()
    expect(page.locator('#galleryStatus')).to_contain_text('正在上传')
    assert uploads == ['a']
    receipt(held.pop(), 'a')
    expect(resume).to_be_visible()
    expect(page.locator('#galleryPair')).to_be_visible()
    expect(page.locator('#galleryChoices')).to_contain_text('预览未载入')
    assert uploads == ['a', 'b', 'c']
    resume.click()
    expect(dialog).to_be_hidden()
    expected = [f'/private/photos/{n}.jpg' for n in 'abc']
    assert page.evaluate('state.photos.map(p=>p.src)') == expected
    assert page.evaluate('state.active') == 0
    assert uploads == ['a', 'b', 'c', 'b'] and reads[expected[2]] >= 2

    # Four selections for three spaces; choose a different subset without reopening Photos.
    choose(['d', 'e', 'f', 'g'])
    choices = page.locator('#galleryChoices input')
    expect(choices).to_have_count(4)
    choices.nth(3).check()
    expect(resume).to_be_disabled()
    choices.nth(1).uncheck()
    resume.click()
    expect(dialog).to_be_hidden()
    assert uploads[-3:] == ['d', 'f', 'g']
    assert page.evaluate('state.photos.length') == 6

    # The file was delivered but the picker notification was missed. On return
    # to the same page, recover the single selection and retry an interrupted POST.
    page.add_init_script('localStorage.clear()')
    page.reload()
    page.wait_for_function('window.PhotoCapture && window.BrowserTransport')
    page.evaluate("""for(const event of ['input','change'])
        document.addEventListener(event, e=>{
          if(e.target.id==='galleryInput')e.stopImmediatePropagation();
        }, true);""")
    choose(['single'])
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(resume).to_be_visible()
    resume.click()
    expect(resume).to_have_text('重试并导入所选照片')
    resume.click()
    expect(dialog).to_be_hidden()
    assert uploads[-2:] == ['single', 'single']
    assert page.evaluate('state.photos.map(p=>p.src)') == ['/private/photos/single.jpg']
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--webkit-executable', help='also test with this Playwright WebKit launcher')
    args = parser.parse_args()
    with sync_playwright() as runtime:
        engines = [(runtime.chromium, {})]
        if args.webkit_executable:
            engines.append((runtime.webkit, {'executable_path': args.webkit_executable}))
        for engine, options in engines:
            with engine.launch(**options) as browser:
                check(browser)
            print(f'PASS {engine.name}: attached picker, cancel, pause, upload and preview retries, selection order and capacity')
