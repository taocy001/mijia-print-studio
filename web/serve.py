"""Serve the shared editor with an independent desktop backend."""
import argparse,asyncio,hashlib,ipaddress,json,os,re,secrets,socket,time,uuid
from pathlib import Path
from aiohttp import web
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from printing.images import decode,cutout,UserError
from printing.errors import PrinterResponseError
from printing.faces import detect_faces
from printing.models import ModelStore
from printing.identity import sharing_name
from web.pairing import Pairings,LIFETIME
from printing.service import PrintService,atomic

ROOT=Path(__file__).resolve().parents[1]
HEADERS={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"}

MAX_PRINT_REQUEST = 42_000_000

class Studio:
    def __init__(self,data=None,simulate=False,address=None,*,core=None,lan=False,airprint=False,name=None):
        self.core=core or PrintService(data,simulate,address)
        self.owns_core=core is None
        self.image_lock=asyncio.Lock()
        self.lan=lan;self.airprint=airprint;self.address_cache=[];self.address_checked=0
        self.data=self.core.data;self.simulate=self.core.simulate;self.models=ModelStore();self.name=name or sharing_name(self.data)
        try:self.owners=json.loads((self.data/'web-owners.json').read_text())
        except FileNotFoundError:self.owners={}
        self.pairings=Pairings(self.data)
        self.code=f'{secrets.randbelow(1000000):06}';self.sessions={};self.failures=0;self.blocked_until=0;self.local_session=None
    def remember(self,session):
        self.owners[session['ownerKey']]={'id':session['id'],'files':sorted(session['files']),'bytes':session['bytes']}
        atomic(self.data/'web-owners.json',self.owners)
    def restore(self,owner_key):
        saved=self.owners.get(owner_key,{})
        session={'id':saved.get('id',str(uuid.uuid4())),'files':set(saved.get('files',[])),'bytes':0,'uploads':0,'ownerKey':owner_key}
        for job in self.core.jobs:
            if job['owner']==session['id']:
                session['files'].update('/private/'+page['file'] for page in job.get('pages',[]) if page.get('file') and not job.get('filesCleared'))
        return session
    def session(self,token):
        grant=self.pairings.find(token)
        if not grant:return None
        cached=self.sessions.get(token)
        if cached is None:
            cached=self.restore(grant['ownerKey']);self.sessions[token]=cached
        return cached
    async def start(self,app):
        if self.owns_core:await self.core.start(app)
    async def stop(self,app):
        await self.models.close()
        if self.owns_core:await self.core.stop(app)
    @staticmethod
    def local_request(r):
        # Trust the socket endpoints, never Host or forwarded headers.
        peer=r.transport.get_extra_info('peername')
        local=r.transport.get_extra_info('sockname')
        return bool(peer and local and ipaddress.ip_address(peer[0]).is_loopback and ipaddress.ip_address(local[0]).is_loopback)
    async def handle(self,r):
        if r.method not in ('GET','POST'):raise web.HTTPMethodNotAllowed(r.method,['GET','POST'])
        address,port=r.transport.get_extra_info('sockname')[:2];allowed={f'{address}:{port}'}
        if address=='127.0.0.1':allowed.add(f'localhost:{port}')
        if r.host not in allowed or r.method=='POST' and r.headers.get('Origin')!='http://'+r.host:raise web.HTTPForbidden()
        if r.method=='GET' and r.path in ('/apple-touch-icon.png','/favicon.png','/pair-restore.js'):
            return web.FileResponse(ROOT/'assets'/r.path[1:])
        if r.path=='/api/pair' and r.method=='POST':
            if (r.content_length or 0)>4096:raise web.HTTPRequestEntityTooLarge(max_size=4096,actual_size=r.content_length)
            code=(await r.post()).get('code','')
            owner=r.cookies.get('liuying-owner','')
            if not re.fullmatch('[A-Za-z0-9_-]{64}',owner):owner=secrets.token_urlsafe(48)
            owner_key=hashlib.sha256(owner.encode()).hexdigest()
            if time.monotonic()<self.blocked_until:
                seconds=max(1,int(self.blocked_until-time.monotonic())+1)
                return web.Response(text=self.pair_page(f'尝试过于频繁，请 {seconds} 秒后重试'),content_type='text/html',status=429,headers={'Retry-After':str(seconds)})
            if not isinstance(code,str) or not code.isascii() or not secrets.compare_digest(code,self.code):
                self.failures+=1
                if self.failures>=5:self.blocked_until=time.monotonic()+60;self.failures=0
                return web.Response(text=self.pair_page('配对码不正确，请查看服务端当前显示的 6 位配对码'),content_type='text/html',status=403)
            token=secrets.token_urlsafe(48);session=next((value for value in self.sessions.values() if value.get('ownerKey')==owner_key),None)
            if session is None:session=self.restore(owner_key)
            self.remember(session);self.pairings.grant(token,owner_key)
            self.sessions={key:value for key,value in self.sessions.items() if self.pairings.find(key)}
            self.sessions[token]=session;self.failures=0
            response=web.HTTPSeeOther('/');response.set_cookie('liuying',token,httponly=True,samesite='Lax',max_age=LIFETIME);response.set_cookie('liuying-owner',owner,httponly=True,samesite='Lax',max_age=LIFETIME);return response
        can_manage=self.local_request(r)
        session=self.session(r.cookies.get('liuying'))
        if not session and can_manage:
            if self.local_session is None:
                self.local_session=self.restore(hashlib.sha256(b'liuying-local-host').hexdigest())
                self.remember(self.local_session)
            session=self.local_session
        if not session:
            if r.path=='/' and r.method=='GET':return web.Response(text=self.pair_page('输入服务端显示的配对码'),content_type='text/html')
            return web.json_response({'error':'请重新配对'},status=401)
        if r.path.startswith('/api/admin/') and not can_manage:raise web.HTTPForbidden()
        if r.method=='GET':
            if r.path=='/api/models':return web.json_response(dict(await self.models.status(),canManage=can_manage))
            if r.path=='/api/admin/queue':
                jobs=[{k:v for k,v in self.core.public(j).items() if k not in ('file','previewPage')} for j in reversed(self.core.jobs)]
                return web.json_response({'jobs':jobs[:100]})
            if r.path=='/api/state':
                own=[j for j in self.core.jobs if j['owner']==session['id']];waiting=[j for j in own if j['phase'] in ('queued','printing','uncertain')];job=waiting[0] if waiting else own[-1] if own else {};public=self.core.public(job)
                if job.get('phase')=='queued' and self.core.paused:public['message']='共享队列已暂停，请在服务端检查'
                return web.json_response(dict(permission=True,canManageQueue=can_manage,host='desktop',capabilities=dict(models=True,historyStorage=True),airprintSplice=self.core.airprint_splice,simulation=self.simulate,busy=job.get('phase')=='printing',unresolved=bool(waiting),job=public,history=[self.core.public(j) for j in reversed(own) if j['phase'] not in ('queued','printing')][:20],device=self.core.device,message=public.get('message','电脑共享服务已连接')))
            if r.path=='/api/sharing':
                if self.lan and time.monotonic()-self.address_checked>30:
                    def addresses():
                        values={entry[4][0] for entry in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET)}
                        return sorted(value for value in values if ipaddress.ip_address(value).is_private and not ipaddress.ip_address(value).is_loopback)
                    try:self.address_cache=await asyncio.wait_for(asyncio.to_thread(addresses),2)
                    except (OSError,asyncio.TimeoutError):pass
                    self.address_checked=time.monotonic()
                addresses=list(self.address_cache) if self.lan else []
                if self.lan and not ipaddress.ip_address(address).is_loopback and address not in addresses:addresses.append(address)
                return web.json_response(dict(running=True,host='desktop',code=self.code,canManagePairing=can_manage,name=self.name,airprintName=self.name,lan=self.lan,airprint=self.airprint,airprintReady=self.airprint and self.core.airprint_ready(),addresses=[f'http://{value}:{port}' for value in addresses],current='http://'+r.host))
            if r.path=='/session.js':
                response=web.Response(text='window.STUDIO_DRAFT_KEY='+json.dumps('liuying-draft-'+session['id'])+';',content_type='application/javascript')
                token=r.cookies.get('liuying');grant=self.pairings.find(token)
                if grant:response.set_cookie('liuying',token,httponly=True,samesite='Lax',max_age=max(0,int(grant['expires']-time.time())))
                return response
            if r.path.startswith('/private/'):
                if r.path not in session['files']:raise web.HTTPNotFound()
                return web.FileResponse(self.data/r.path[9:])
            name=r.path.lstrip('/') or 'index.html';path=ROOT/'assets'/name
            if not (re.fullmatch(r'[a-z0-9-]+\.(js|css|html)',name) or name in ('sample.svg','booth-mascots.webp') or re.fullmatch(r'decks/[a-z]+/(?:[0-4][0-9]|5[0-3]|thumbs)\.webp',name) or re.fullmatch(r'emoji/[a-f0-9-]+\.svg',name) or name in ('fonts/MaShanZheng-Regular.ttf','fonts/ZCOOLKuaiLe-Regular.ttf')) or not path.is_file():raise web.HTTPNotFound()
            return web.FileResponse(path,headers={'Content-Type':'image/webp'} if name.endswith('.webp') else None)
        if r.path=='/api/upload':
            data=await r.read()
            if session['bytes']+len(data)>120*1024*1024 or session['uploads']>=60:raise UserError('照片已达本次会话上限')
            async with self.image_lock:image=await asyncio.to_thread(decode,data)
            name='photos/'+str(uuid.uuid4())+'.jpg';path=self.data/name;path.parent.mkdir(exist_ok=True);await asyncio.to_thread(image.save,path,'JPEG',quality=97);src='/private/'+name;session['files'].add(src);session['bytes']+=len(data);session['uploads']+=1;self.remember(session)
            faces=await asyncio.to_thread(detect_faces,image)
            return web.json_response(dict(src=src,width=image.width,height=image.height,faces=faces))
        if (r.content_length or 0)>(MAX_PRINT_REQUEST if r.path=='/api/print' else 4096):raise web.HTTPRequestEntityTooLarge(max_size=MAX_PRINT_REQUEST,actual_size=r.content_length)
        if r.path=='/api/print':r=r.clone(client_max_size=MAX_PRINT_REQUEST+1)
        raw=await r.read()
        if len(raw)>(MAX_PRINT_REQUEST if r.path=='/api/print' else 4096):raise UserError('请求过大')
        body=json.loads(raw)
        if r.path=='/api/admin/pairing/reset':
            token=r.cookies.get('liuying');self.pairings.reset(token)
            self.sessions={token:session} if self.pairings.find(token) else {};previous=self.code
            while self.code==previous:self.code=f'{secrets.randbelow(1000000):06}'
            self.failures=0;self.blocked_until=0
            print('配对码：'+self.code,flush=True)
            return web.json_response({'ok':True})
        if r.path=='/api/admin/models':
            self.models.start(body.get('id'));return web.json_response({'ok':True},status=202)
        if r.path=='/api/print':
            result=await self.core.submit(session,body);return web.json_response(result)
        if r.path=='/api/history/storage':return web.json_response(await self.core.history_storage(session,body))
        if r.path=='/api/history/clear':
            result,removed=await self.core.history_cleanup(session,body)
            paths={'/private/'+name for name in removed}
            for active in self.sessions.values():
                if active['id']==session['id']:active['files'].difference_update(paths)
            for owner in self.owners.values():
                if owner['id']==session['id']:owner['files']=sorted(set(owner['files'])-paths)
            atomic(self.data/'web-owners.json',self.owners)
            return web.json_response(result)
        if r.path=='/api/reprint':return web.json_response(await self.core.reprint(session,body))
        if r.path=='/api/cutout':
            source=body['source']
            if source not in session['files'] or not source.startswith(('/private/photos/','/private/prints/')):raise UserError('照片不存在')
            async with self.core.io_lock:outputs=await asyncio.to_thread(cutout,self.data/source[9:],self.data/'cutouts',ROOT/'assets/models/u2netp.onnx')
            result={c:'/private/cutouts/'+p.name for c,p in outputs.items()};session['files'].update(result.values());self.remember(session);return web.json_response({'images':result})
        if r.path=='/api/connect':await self.core.connect();return web.json_response({'ok':True})
        if r.path=='/api/release':await self.core.release();return web.json_response({'ok':True})
        if r.path=='/api/airprint-layout':
            if self.core.device.get('media')!=5012 or not self.core.device.get('connected'):raise UserError('检测到六寸纸盒后才能设置拼接')
            if type(body.get('splice')) is not bool:raise UserError('拼接参数无效')
            self.core.airprint_splice=body['splice'];return web.json_response({'ok':True})
        if r.path=='/api/admin/reconcile':return web.json_response(await self.core.reconcile(session,body.get('token'),admin=True))
        if r.path=='/api/admin/resolve':return web.json_response(await self.core.resolve(session,body.get('token'),body.get('confirmed'),admin=True))
        if r.path=='/api/cancel':return web.json_response(await self.core.cancel(session))
        if r.path=='/api/reconcile':return web.json_response(await self.core.reconcile(session))
        raise web.HTTPNotFound()
    def pair_page(self,message):return f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>留影工坊</title><script src="/pair-restore.js" defer></script><link rel="icon" type="image/png" sizes="32x32" href="/favicon.png"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><style>:root{{color-scheme:light dark;font:16px system-ui}}body{{max-width:360px;margin:18vh auto;padding:24px}}input,button{{box-sizing:border-box;width:100%;padding:16px;margin:12px 0;border-radius:12px;font:inherit}}button{{background:#d5ba76;color:#222;border:0}}</style><h1>留影工坊</h1><p>{message}</p><form method="post" action="/api/pair"><input name="code" inputmode="numeric" pattern="[0-9]{{6}}" maxlength="6" required placeholder="6 位配对码"><button>连接</button></form></html>'''

@web.middleware
async def responses(request,handler):
    try:response=await handler(request)
    except web.HTTPException as error:response=error
    except (UserError,PrinterResponseError) as error:response=web.json_response({'error':str(error)},status=409)
    except (ValueError,KeyError,TypeError):response=web.json_response({'error':'请求无效，请检查图片和参数'},status=409)
    except Exception:response=web.json_response({'error':'操作未完成，请检查服务端和设备状态'},status=409)
    response.headers.update(HEADERS);return response

def app(studio):
    server=web.Application(client_max_size=25*1024*1024,middlewares=[responses]);server.router.add_route('*','/{path:.*}',studio.handle);server.on_startup.append(studio.start);server.on_cleanup.append(studio.stop);return server

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--lan',action='store_true');parser.add_argument('--port',type=int,default=8635);parser.add_argument('--simulate',action='store_true');parser.add_argument('--data',type=Path,default=Path.home()/'Library/Application Support/LiuyingStudio');args=parser.parse_args()
    address=os.environ.get('MIJIA_BLUETOOTH_ADDRESS')
    if not args.simulate and not address:parser.error('请设置 MIJIA_BLUETOOTH_ADDRESS；仅测试网页可使用 --simulate')
    studio=Studio(args.data,args.simulate,address,lan=args.lan);print('配对码：'+studio.code,flush=True)
    if args.simulate:print('模拟模式：不会连接打印机或实际打印。',flush=True)
    web.run_app(app(studio),host='0.0.0.0' if args.lan else '127.0.0.1',port=args.port,access_log=None)
if __name__=='__main__':main()
