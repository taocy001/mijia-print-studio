"""Editing must remain usable while Bluetooth discovery or printing owns the device."""
import asyncio,io,tempfile,unittest
from unittest.mock import patch
from PIL import Image
from aiohttp.test_utils import TestClient,TestServer
from web.serve import Studio,app

class UploadResponsiveness(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.studio=Studio(self.tmp.name,True)
        self.client=TestClient(TestServer(app(self.studio)));await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        self.headers={'Origin':str(self.client.make_url('/')).rstrip('/'),'Content-Type':'application/octet-stream'}
        image=Image.new('RGB',(80,60),'green');out=io.BytesIO();image.save(out,'JPEG');self.data=out.getvalue()
        self.enterContext(patch('web.serve.detect_faces',return_value=[]))
    async def test_photo_upload_and_preview_while_device_busy(self):
        async with self.studio.core.io_lock:
            response=await asyncio.wait_for(self.client.post('/api/upload',data=self.data,headers=self.headers),2)
            self.assertEqual(response.status,200);photo=await response.json()
            self.assertEqual((photo['width'],photo['height']),(80,60))
            preview=await self.client.get(photo['src']);self.assertEqual(preview.status,200)
            with Image.open(io.BytesIO(await preview.read())) as image:self.assertEqual(image.size,(80,60))
            self.assertTrue(self.studio.core.io_lock.locked())
            self.assertEqual(self.studio.core.jobs,[])
    async def test_invalid_upload_fails_promptly_while_device_busy(self):
        async with self.studio.core.io_lock:
            response=await asyncio.wait_for(self.client.post('/api/upload',data=b'not an image',headers=self.headers),2)
            self.assertEqual(response.status,409);self.assertIn('error',await response.json())
            self.assertEqual(self.studio.local_session['uploads'],0)

if __name__=='__main__':unittest.main()
