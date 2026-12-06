"""Read-only status recovery; no Bluetooth hardware."""
import asyncio,tempfile,threading,time,unittest,sys
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from printing.service import PrintService
from printing.images import UserError
from airprint.adapter import AirPrint

class StatusTests(unittest.IsolatedAsyncioTestCase):
 async def asyncSetUp(self):
  self.folder=tempfile.TemporaryDirectory();self.addCleanup(self.folder.cleanup)
  self.core=PrintService(self.folder.name,True);await self.core.start(None);self.addAsyncCleanup(self.core.stop,None);self.core.simulate=False
 def printer(self):
  class Fake:
   def get_prop(self,*names):return ['30','::0',{'media-size':5009},{'ribbon-info':[1,0,-1]}]
   def close(self):pass
  return Fake()
 async def test_failure_clears_connected_and_next_check_recovers(self):
  self.core.device={'connected':True,'media':5012}
  with patch.object(self.core,'printer',side_effect=TimeoutError()):
   with self.assertRaises(UserError):await self.core.status()
  self.assertFalse(self.core.device['connected'])
  adapter=AirPrint(self.core,'ipp://localhost:1/ipp/print')
  self.assertFalse(any(a.name=='media-ready' for a in adapter.printer_attributes()))
  with patch.object(self.core,'printer',return_value=self.printer()):await self.core.status()
  self.assertTrue(self.core.device['connected']);self.assertEqual(self.core.device['media'],5009)
  self.assertEqual([a.value for a in adapter.printer_attributes() if a.name=='media-ready'],[b'custom_square_3x3in'])
 async def test_busy_device_is_not_probed(self):
  async with self.core.io_lock:
   with patch.object(self.core,'printer',side_effect=AssertionError('must not connect')):await self.core.status()
 async def test_native_channel_timeout_reaches_manual_detection(self):
  import queue
  from printing.bluetooth_client import BluetoothClient
  client=BluetoothClient('00:00:00:00:00:00','unused')
  client.lines=queue.Queue()
  client.lines.put('ERROR connection timeout at RFCOMM channel 1')
  with patch.object(client,'connect',side_effect=lambda:client.line(time.monotonic()+1)), patch.object(self.core,'printer',side_effect=lambda _:client.open(attempts=1)):
   with self.assertRaisesRegex(UserError,'打开蓝牙打印通道超时') as result:
    await self.core.connect()
  self.assertEqual(self.core.device['error'],str(result.exception))
  self.assertFalse(self.core.device['connected'])
 async def test_cancel_waits_for_thread_before_releasing_device(self):
  entered=threading.Event();finish=threading.Event();printer=self.printer();original=printer.get_prop
  def read(*args):entered.set();finish.wait(3);return original(*args)
  printer.get_prop=read
  with patch.object(self.core,'printer',return_value=printer):
   task=asyncio.create_task(self.core.status())
   try:
    await asyncio.to_thread(entered.wait,1);task.cancel();await asyncio.sleep(.02)
    self.assertTrue(self.core.io_lock.locked());self.assertFalse(task.done())
   finally:finish.set()
   with self.assertRaises(asyncio.CancelledError):await task
   self.assertFalse(self.core.io_lock.locked())
 async def test_each_successful_probe_releases_its_connection(self):
  printer=self.printer()
  with patch.object(printer,'close') as close,patch.object(self.core,'printer',return_value=printer) as factory:
   for _ in range(3):
    await self.core.status();self.assertIsNone(self.core.device_printer)
   self.assertEqual(factory.call_count,3);self.assertEqual(close.call_count,3)
   self.assertTrue(self.core.airprint_ready())
 async def test_broken_connection_is_closed_before_reconnect(self):
  bad=self.printer();good=self.printer()
  with patch.object(bad,'get_prop',side_effect=OSError('disconnected')),patch.object(bad,'close') as close,patch.object(self.core,'printer',side_effect=[bad,good]) as factory:
   with self.assertRaises(UserError):await self.core.status()
   close.assert_called_once();self.assertIsNone(self.core.device_printer)
   await self.core.status();self.assertEqual(factory.call_count,2);self.assertTrue(self.core.device['connected'])
 async def test_release_stops_status_until_explicit_connect(self):
  printer=self.printer()
  with patch.object(printer,'close') as close,patch.object(self.core,'printer',return_value=printer) as factory:
   await self.core.status();await self.core.release();close.assert_called_once()
   self.assertTrue(self.core.released);self.assertFalse(self.core.device['connected'])
   await self.core.status();self.assertEqual(factory.call_count,1)
   adapter=AirPrint(self.core,'ipp://localhost:1/ipp/print')
   self.assertFalse(any(a.name=='media-ready' for a in adapter.printer_attributes()))
   await self.core.connect();self.assertEqual(factory.call_count,2);self.assertFalse(self.core.released)
 async def test_release_rejects_busy_or_queued_work(self):
  async with self.core.io_lock:
   with self.assertRaises(UserError):await self.core.release()
  self.core.jobs.append({'phase':'queued'})
  try:
   with self.assertRaises(UserError):await self.core.release()
  finally:self.core.jobs.clear()
 async def test_airprint_layout_never_overrides_physical_tray(self):
  adapter=AirPrint(self.core,'ipp://localhost:1/ipp/print',paper='splice')
  self.core.device={'connected':True,'media':5009,'checkedAt':int(time.time()*1000)};self.assertEqual(adapter.media,5009)
  self.core.device['media']=5012;self.assertEqual(adapter.media,5014)
  self.core.airprint_splice=False;self.assertEqual(adapter.media,5012)
  self.core.device={};self.assertEqual(adapter.media,0)
 async def test_status_handshake_has_bounded_retry(self):
  from printing.bluetooth_printer import BluetoothPrinter
  with patch('printing.bluetooth_printer.BluetoothClient') as client:
   client.return_value.address='00:00:00:00:00:00'
   printer=BluetoothPrinter('00:00:00:00:00:00','unused',1,Path(self.folder.name),status_only=True)
   client.return_value.open.assert_called_once_with(lock_timeout=0,attempts=1);printer.close()
 async def test_idle_monitor_does_not_repeat_handshakes(self):
  printer=self.printer()
  with patch.object(self.core,'printer',return_value=printer) as factory:
   await self.core.status()
   self.core._next_status_at=0;self.core.device['checkedAt']=0
   async def stop(_):raise asyncio.CancelledError()
   with patch('printing.service.asyncio.sleep',side_effect=stop):
    with self.assertRaises(asyncio.CancelledError):await self.core.monitor_status()
   self.assertEqual(factory.call_count,1)
 async def test_demand_reuses_cache_then_refreshes_expired_paper(self):
  with patch.object(self.core,'printer',return_value=self.printer()) as factory:
   await self.core.status();await self.core.refresh_status();self.assertEqual(factory.call_count,1)
   self.core._next_status_at=0;self.core.device['checkedAt']=0
   await self.core.refresh_status();self.assertEqual(factory.call_count,2)
   self.assertTrue(self.core.airprint_ready())
 async def test_three_failures_pause_automatic_checks_but_manual_recovers(self):
  with patch.object(self.core,'printer',side_effect=TimeoutError('phase=handshake hello')) as factory:
   self.core.device={}
   for _ in range(3):
    self.core._next_status_at=0
    with self.assertRaises(UserError):await self.core.refresh_status()
    await self.core.refresh_status()  # backoff, no second attempt
   self.assertEqual(factory.call_count,3)
   self.core._next_status_at=0;await self.core.refresh_status()
   self.assertEqual(factory.call_count,3);self.assertTrue(self.core.device['autoRetryPaused'])
  with patch.object(self.core,'printer',return_value=self.printer()):await self.core.connect()
  self.assertEqual(self.core._status_failures,0);self.assertFalse(self.core.device.get('autoRetryPaused',False))
 async def test_ipp_demand_refreshes_stale_cache_without_extending_freshness(self):
  from airprint.offline import Message,encode_ipp,decode_ipp
  adapter=AirPrint(self.core,'ipp://localhost:1/ipp/print');self.core.device={}
  raw=encode_ipp(Message((2,0),11,1,[]))
  with patch.object(self.core,'printer',return_value=self.printer()) as factory:
   response=decode_ipp(await adapter.handle(raw,'127.0.0.1'))
   self.assertEqual(response.code,0);self.assertTrue(any(a.name=='media-ready' for a in response.attributes))
   await adapter.handle(raw,'127.0.0.1');self.assertEqual(factory.call_count,1)
 async def test_unresolved_job_is_still_polled_without_replaying_print(self):
  self.core.jobs=[{'phase':'uncertain','jobId':7}];self.core._next_status_at=0
  from unittest.mock import AsyncMock
  async def stop(_):raise asyncio.CancelledError()
  with patch.object(self.core,'refresh_status',new_callable=AsyncMock) as refresh,patch('printing.service.asyncio.sleep',side_effect=stop):
   with self.assertRaises(asyncio.CancelledError):await self.core.monitor_status()
   refresh.assert_awaited_once()
  self.core.jobs=[]
if __name__=='__main__':unittest.main()
