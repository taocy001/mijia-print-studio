package local.liuying.studio;
import android.Manifest;
import android.app.*;
import android.bluetooth.BluetoothAdapter;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import org.json.*;

public final class MainActivity extends Activity {
    private static final String HOST="studio.local";
    private WebView web;
    private volatile String displayCutouts="[]";
    private final Handler main=new Handler(Looper.getMainLooper());
    private final java.util.concurrent.atomic.AtomicBoolean cutting=new java.util.concurrent.atomic.AtomicBoolean();
    private boolean picking,sharingAirPrint;
    private GalleryPicker galleryPicker;
    private int pickLimit=12;
    private ValueCallback<Uri[]> textFileCallback;
    private final java.util.concurrent.atomic.AtomicBoolean savingProject=new java.util.concurrent.atomic.AtomicBoolean();
    private volatile byte[] pendingProject;
    private static final java.util.concurrent.atomic.AtomicBoolean savingImage=new java.util.concurrent.atomic.AtomicBoolean();
    private final java.util.concurrent.atomic.AtomicBoolean captureWorking=new java.util.concurrent.atomic.AtomicBoolean();
    private boolean captureWebReady;
    private String captureDelivered;
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        try{CameraCapture.recover(this,saved!=null);}catch(Exception error){android.util.Log.w("LiuyingUI","Capture recovery unavailable");}
        try{Store.recover(this);}catch(Exception e){android.util.Log.w("LiuyingPrint","Recovery state could not be saved");}
        updateSystemTheme();
        web=new WebView(this);updateSystemTheme();
        android.widget.FrameLayout root=new android.widget.FrameLayout(this);root.setBackgroundColor((getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES?Color.rgb(17,18,20):Color.rgb(245,245,247));
        root.addView(web,new android.widget.FrameLayout.LayoutParams(-1,-1));
        root.setOnApplyWindowInsetsListener((v,insets)->{
            boolean side=getResources().getConfiguration().orientation==android.content.res.Configuration.ORIENTATION_LANDSCAPE;
            android.graphics.Insets system=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
            v.setPadding(side?0:system.left,side?0:system.top,side?0:system.right,Math.max(side?0:system.bottom,insets.getInsets(WindowInsets.Type.ime()).bottom));
            JSONArray bounds=new JSONArray();float density=getResources().getDisplayMetrics().density;
            if(side&&insets.getDisplayCutout()!=null){
                android.graphics.Path path=insets.getDisplayCutout().getCutoutPath();
                if(path!=null){RectF r=new RectF();path.computeBounds(r,true);try{bounds.put(new JSONObject().put("left",r.left/density).put("top",r.top/density).put("right",r.right/density).put("bottom",r.bottom/density));}catch(Exception ignored){}}
            }
            displayCutouts=bounds.toString();if(web!=null)web.post(()->web.evaluateJavascript("window.updateCameraAvoidance&&window.updateCameraAvoidance()",null));
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);settings.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(),"Studio");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){
                Uri uri=request.getUrl();String path=uri.getPath();
                try{
                    if(!HOST.equals(uri.getHost())||!"https".equals(uri.getScheme())||path==null||path.contains(".."))throw new IOException();
                    InputStream input;String mime;
                    if(path.startsWith("/private/")){
                        File root=getFilesDir(),file=new File(root,path.substring(9));
                        if(!file.getCanonicalPath().startsWith(root.getCanonicalPath()+"/")||!file.getName().endsWith(".jpg"))throw new IOException();
                        input=new FileInputStream(file);mime="image/jpeg";
                    }else{
                        String name=path.equals("/")?"index.html":path.substring(1);
                        if(!AssetPolicy.allows(name))throw new IOException();
                        input=getAssets().open(name);mime=name.endsWith(".webp")?"image/webp":name.endsWith(".jpg")?"image/jpeg":name.endsWith(".png")?"image/png":name.endsWith(".js")?"application/javascript":name.endsWith(".css")?"text/css":name.endsWith(".svg")?"image/svg+xml":name.endsWith(".ttf")?"font/ttf":"text/html";
                    }
                    Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");
                    headers.put("Content-Security-Policy","default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'");
                    return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,input);
                }catch(Exception e){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onConsoleMessage(ConsoleMessage m){android.util.Log.d("LiuyingUI",m.message()+" @"+m.lineNumber());return true;}
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(textFileCallback!=null){callback.onReceiveValue(null);return true;}
                textFileCallback=callback;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                boolean json=false;for(String accept:params.getAcceptTypes())if(accept.contains("json"))json=true;
                intent.putExtra(Intent.EXTRA_MIME_TYPES,json?new String[]{"application/json","text/json"}:new String[]{"text/*","application/csv"});intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,false);
                try{startActivityForResult(intent,12);}catch(ActivityNotFoundException e){textFileCallback=null;callback.onReceiveValue(null);event("toast","无法打开文件选择器");}
                return true;
            }
        });
        web.loadUrl("https://"+HOST+"/");
    }
    private void updateSystemTheme(){
        boolean dark=(getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES;
        int color=dark?Color.rgb(17,18,20):Color.rgb(245,245,247);
        getWindow().setStatusBarColor(color);getWindow().setNavigationBarColor(color);
        getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        boolean side=getResources().getConfiguration().orientation==android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        getWindow().setDecorFitsSystemWindows(false);
        WindowManager.LayoutParams attributes=getWindow().getAttributes();attributes.layoutInDisplayCutoutMode=WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;getWindow().setAttributes(attributes);
        WindowInsetsController controller=getWindow().getInsetsController();if(controller!=null){controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);if(side)controller.hide(WindowInsets.Type.systemBars());else controller.show(WindowInsets.Type.systemBars());}
        getWindow().getDecorView().requestApplyInsets();
        if(web!=null)web.setBackgroundColor(color);
    }
    private void event(String type,Object value){main.post(()->{if(web!=null)try{web.evaluateJavascript("window.nativeEvent&&window.nativeEvent("+new JSONObject().put("type",type).put("value",value)+")",null);}catch(Exception ignored){}});}
    private void captureFinished(String error){try{event("captureFinished",new JSONObject().put("error",error));}catch(Exception ignored){}}
    private void startCapture(String id){
        try{
            if(isFinishing()||isDestroyed())throw new IOException("拍摄已取消");
            Uri uri=CaptureProvider.uri(id);Intent intent=new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                .putExtra(MediaStore.EXTRA_OUTPUT,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            intent.setClipData(ClipData.newRawUri("capture",uri));
            startActivityForResult(intent,14);
        }catch(Exception error){receiveCapture(false,"无法打开相机，请确认手机已安装相机应用");}
    }
    private void receiveCapture(boolean success,String error){
        String id="";try{id=CameraCapture.read(this).optString("id");CameraCapture.receive(this,success,error);}
        catch(Exception failure){captureFinished("拍摄结果未能保存，请稍后恢复");}
        finally{if(!id.isEmpty())try{revokeUriPermission(CaptureProvider.uri(id),Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);}catch(Exception ignored){}}
        drainCapture();
    }
    private void drainCapture(){
        try{JSONObject pending=CameraCapture.read(this);String stage=pending.optString("stage");
            if(stage.equals("received")){
                try{revokeUriPermission(CaptureProvider.uri(pending.getString("id")),Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);}catch(Exception ignored){}
                if(!captureWorking.compareAndSet(false,true))return;
                Thread worker=new Thread(()->{boolean completed=false;try{CameraCapture.finish(this);completed=true;}catch(Exception|OutOfMemoryError error){captureFinished("拍摄结果未能保存，请稍后恢复");}finally{captureWorking.set(false);if(completed)main.post(this::drainCapture);}},"liuying-capture");
                try{worker.start();}catch(RuntimeException|OutOfMemoryError error){captureWorking.set(false);captureFinished("无法处理拍摄照片，请稍后恢复");}return;
            }
            if(!stage.equals("ready")||!captureWebReady||web==null)return;
            String id=pending.getString("id");if(id.equals(captureDelivered))return;captureDelivered=id;
            JSONObject photos=new JSONObject().put("type","photos").put("value",pending.getJSONArray("photos"));
            JSONObject finished=new JSONObject().put("type","captureFinished").put("value",pending.getJSONObject("finished"));
            web.evaluateJavascript("(async()=>{try{await window.nativeEvent("+photos+");}catch(e){}finally{await window.nativeEvent("+finished+");}})()",null);
        }catch(Exception error){captureFinished("拍摄记录未能读取，请稍后恢复");}
    }
    private void projectError(String message){try{event("projectError",new JSONObject().put("message",message));}catch(Exception ignored){}}
    private boolean granted(){return checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED&&checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)==PackageManager.PERMISSION_GRANTED;}
    private void check(){
        if(!granted()){requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT,Manifest.permission.BLUETOOTH_SCAN},7);return;}
        PrinterStatus.refresh(this,true);
    }
    private final Runnable statusTick=new Runnable(){public void run(){if(granted())PrinterStatus.refresh(MainActivity.this,false);main.postDelayed(this,15000);}};
    @Override protected void onResume(){super.onResume();if(galleryPicker!=null)galleryPicker.refresh();main.removeCallbacks(statusTick);main.post(statusTick);}
    @Override protected void onPause(){main.removeCallbacks(statusTick);super.onPause();}

    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);if(request==15&&galleryPicker!=null)galleryPicker.refresh();if(request==9&&granted())startSharingService();if(request==7){if(granted())check();else event("toast","需要附近设备权限才能连接打印机");}}
    private void startSharingService(){
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},8);
        try{startForegroundService(new Intent(this,SharingService.class).setAction(sharingAirPrint?"airprint":"web"));}catch(RuntimeException e){event("toast","请解锁手机并保持 App 在前台，再开启共享");}
    }
    private void service(String action){
        if(!granted()){event("toast","请先连接打印机并允许附近设备权限");return;}
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},8);
        try{startForegroundService(new Intent(this,PrintService.class).putExtra("action",action));}catch(RuntimeException e){try{JSONObject job=Store.read(this,"job.json");if("prepared".equals(job.optString("phase"))){job.put("phase","rejected").put("message","打印服务未能启动，照片尚未提交。请保持 App 在前台后重试");Store.write(this,"job.json",job);Store.archive(this,job);Store.messageFailure(this,job);PrintJobs.finish(this,job);}else Store.failure(this,"start-"+UUID.randomUUID(),"local","service","任务状态检查未能启动，请回到 App 检查原打印任务");}catch(Exception ignored){}event("toast","任务尚未启动，请查看打印记录");}
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration configuration){
        super.onConfigurationChanged(configuration);
        if(galleryPicker!=null)galleryPicker.resized();
        updateSystemTheme();
        if(web!=null)web.post(()->web.evaluateJavascript("window.updateEditorOrientation&&window.updateEditorOrientation()",null));
    }
    private final class Bridge {
        @JavascriptInterface public String capture(int remaining){
            try{JSONObject pending=CameraCapture.begin(MainActivity.this,remaining);String id=pending.getString("id");main.post(()->startCapture(id));return new JSONObject().put("ok",true).put("id",id).toString();}
            catch(Exception error){String message=error.getMessage()==null?"无法准备拍摄":error.getMessage();captureFinished(message);try{return new JSONObject().put("error",message).toString();}catch(Exception ignored){return "{}";}}
        }
        @JavascriptInterface public void captureReady(){main.post(()->{captureWebReady=true;captureDelivered=null;drainCapture();});}
        @JavascriptInterface public String captureAck(String id){
            try{CameraCapture.acknowledge(MainActivity.this,id);main.post(()->captureDelivered=null);return "{\"ok\":true}";}
            catch(Exception error){event("toast","拍摄记录确认失败，可稍后恢复");return "{\"error\":\"拍摄记录确认失败\"}";}
        }
        @JavascriptInterface public String saveImage(String base64){
            if(!savingImage.compareAndSet(false,true))return "{\"error\":\"已有图片正在保存\"}";
            final byte[] bytes;
            try{bytes=ProjectFiles.imageBytes(base64);}
            catch(Exception|OutOfMemoryError error){savingImage.set(false);return "{\"error\":\"图片无效或超过 8 MB\"}";}
            if(isFinishing()||isDestroyed()){savingImage.set(false);return "{\"error\":\"保存已取消\"}";}
            try{
                final ContentResolver resolver=getApplicationContext().getContentResolver();
                new Thread(()->{
                    Uri uri=null;boolean saved=false;
                    try{
                        ContentValues values=new ContentValues();
                        values.put(MediaStore.Images.Media.DISPLAY_NAME,"mijia-photo-"+UUID.randomUUID()+".jpg");
                        values.put(MediaStore.Images.Media.MIME_TYPE,"image/jpeg");
                        values.put(MediaStore.Images.Media.RELATIVE_PATH,Environment.DIRECTORY_PICTURES+"/Mijia Print Studio");
                        values.put(MediaStore.Images.Media.IS_PENDING,1);
                        uri=resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),values);
                        if(uri==null)throw new IOException("无法创建图片");
                        try(OutputStream output=resolver.openOutputStream(uri,"w")){
                            if(output==null)throw new IOException("无法写入图片");
                            output.write(bytes);output.flush();
                        }
                        values.clear();values.put(MediaStore.Images.Media.IS_PENDING,0);
                        if(resolver.update(uri,values,null,null)!=1)throw new IOException("无法完成图片保存");
                        saved=true;
                    }catch(Exception|OutOfMemoryError error){}
                    finally{
                        if(uri!=null&&!saved)try{resolver.delete(uri,null,null);}catch(Exception ignored){}
                        savingImage.set(false);event("imageSaved",saved?"saved":"error");
                    }
                },"liuying-image-save").start();
            }catch(RuntimeException|OutOfMemoryError error){savingImage.set(false);return "{\"error\":\"无法启动图片保存\"}";}
            return "{\"ok\":true}";
        }
        @JavascriptInterface public String saveProject(String json){
            if(!savingProject.compareAndSet(false,true))return "{\"error\":\"已有作品正在保存\"}";
            try{pendingProject=ProjectFiles.projectBytes(json);}
            catch(Exception|OutOfMemoryError error){pendingProject=null;savingProject.set(false);return "{\"error\":\"作品包无效或超过 32 MB\"}";}
            main.post(()->{
                if(isFinishing()||isDestroyed()){pendingProject=null;savingProject.set(false);projectError("保存已取消");return;}
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE,"mijia-project.json");
                try{startActivityForResult(intent,13);}
                catch(Exception error){pendingProject=null;savingProject.set(false);projectError("无法打开保存位置");}
            });
            return "{\"ok\":true}";
        }
        @JavascriptInterface public String importProjectImage(String base64){
            try{return ProjectFiles.importImage(MainActivity.this,base64).toString();}
            catch(Exception|OutOfMemoryError error){return "{\"error\":\"无法导入作品照片，请检查 JPEG 格式、大小和尺寸\"}";}
        }
        @JavascriptInterface public String historyStorage(String payload){return historyFiles(payload,false);}
        @JavascriptInterface public String clearHistoryFiles(String payload){return historyFiles(payload,true);}
        private String historyFiles(String payload,boolean clear){
            try{if(payload==null||payload.length()>4096)throw new IllegalArgumentException();JSONObject request=new JSONObject(payload);
                if(clear&&!Boolean.TRUE.equals(request.opt("confirmed")))return "{\"error\":\"请确认清理历史打印文件\"}";
                JSONArray keep=request.optJSONArray("keepFiles");if(keep==null||keep.length()>32)throw new IllegalArgumentException();
                return (clear?HistoryStorage.clear(MainActivity.this,"local",keep):HistoryStorage.summary(MainActivity.this,"local",keep)).toString();
            }catch(Exception e){return "{\"error\":\"暂时无法清理，请确认没有未完成任务且历史记录完整\"}";}
        }
        @JavascriptInterface public String sharingState(){return SharingService.sharingState().toString();}
        @JavascriptInterface public void startSharing(){main.post(()->{sharingAirPrint=false;if(!granted()){requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT,Manifest.permission.BLUETOOTH_SCAN},9);return;}startSharingService();});}
        @JavascriptInterface public void startAirPrint(){main.post(()->{sharingAirPrint=true;if(!granted()){requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT,Manifest.permission.BLUETOOTH_SCAN},9);return;}startSharingService();});}
        @JavascriptInterface public void stopAirPrint(){SharingService.stopAirPrint();}
        @JavascriptInterface public String resetPairing(){return SharingService.resetPairing(MainActivity.this);}
        @JavascriptInterface public void stopSharing(){SharingService.stopSharing();}
        @JavascriptInterface public void resumeSharing(){SharingService.resumeQueue();}
        @JavascriptInterface public String displayCutouts(){return displayCutouts;}
        @JavascriptInterface public boolean landscape(){return getResources().getConfiguration().orientation==android.content.res.Configuration.ORIENTATION_LANDSCAPE;}

        @JavascriptInterface public String state(){try{JSONObject state=Store.state(MainActivity.this),current=state.getJSONObject("job"),waiting=PrintJobs.state(MainActivity.this,"local").getJSONObject("job");if((!current.has("token")||Store.terminal(current))&&"queued".equals(waiting.optString("phase")))state.put("job",waiting).put("unresolved",true);JSONArray history=state.optJSONArray("history");if(history!=null)for(int i=0;i<history.length();i++)Reprints.decorate(MainActivity.this,"local",history.getJSONObject(i));return state.put("permission",granted()).put("capabilities",new JSONObject().put("historyStorage",true)).toString();}catch(Exception e){return "{}";}}
        @JavascriptInterface public void release(){try{PrinterStatus.release(MainActivity.this);}catch(Exception e){event("toast",e.getMessage());}}
        @JavascriptInterface public void airprintLayout(boolean splice){try{PrinterStatus.layout(splice);}catch(Exception e){event("toast",e.getMessage());}}
        @JavascriptInterface public void connect(){main.post(()->check());}
        @JavascriptInterface public void bluetoothSettings(){main.post(()->startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)));}
        @JavascriptInterface public void pick(int remaining){main.post(()->{
            if(picking)return;
            if(remaining<1){event("toast","照片已满，请先移除一张照片");return;}
            pickLimit=Math.min(12,remaining);picking=true;
            galleryPicker=new GalleryPicker(MainActivity.this,pickLimit,new GalleryPicker.Listener(){
                public void closed(){picking=false;galleryPicker=null;}
                public void photos(ArrayList<Uri> uris){importPhotos(uris,10);}
                public void camera(){if(web!=null)web.evaluateJavascript("window.PhotoCapture&&PhotoCapture.start()",null);}
                public void system(){picking=true;openSystemPhotoPicker();}
            });
            galleryPicker.show();
        });}
        @JavascriptInterface public String cutout(String source){
            if(!cutting.compareAndSet(false,true))return "{\"error\":\"正在处理另一张照片，请稍候\"}";
            new Thread(()->{
                try{JSONObject images=PortraitCutout.process(MainActivity.this,source);event("cutout",new JSONObject().put("source",source).put("images",images));}
                catch(Exception|OutOfMemoryError e){try{event("cutoutError",new JSONObject().put("source",source).put("message","抠图未完成，请使用清晰的人像照片重试"));}catch(Exception ignored){}}
                finally{cutting.set(false);}
            },"liuying-cutout").start();return "{\"ok\":true}";
        }
        @JavascriptInterface public void pickTexture(){main.post(()->{
            if(picking)return;picking=true;
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
            try{startActivityForResult(intent,11);}catch(Exception e){picking=false;event("toast","无法打开图片选择器");}
        });}
        @JavascriptInterface public String print(String base64,String settings){
            try{JSONObject page=new JSONObject(settings).put("base64",base64);return printBatch(new JSONArray().put(page).toString());}
            catch(Exception e){return "{\"error\":\"无法读取打印参数\"}";}
        }
        @JavascriptInterface public String printBatch(String payload){
            try{
                if(!granted())throw new IOException("请先连接打印机");
                synchronized(Store.LOCK){
                    JSONObject previous=Store.read(MainActivity.this,"job.json");
                    if(Store.busy||(previous.has("token")&&!Store.terminal(previous)))throw new IOException("请先处理当前打印任务");
                    if(payload.length()>PrintJobs.MAX_REQUEST_BYTES)throw new IOException("照片数据过大");
                    JSONObject first=PrintJobs.prepare(MainActivity.this,"local",UUID.randomUUID().toString(),payload);
                    Store.write(MainActivity.this,"job.json",first);
                    main.post(()->service("print"));return new JSONObject().put("ok",true).toString();
                }
            }catch(Exception e){try{Store.failure(MainActivity.this,"local-"+UUID.randomUUID(),"local","preparing","尚未提交打印："+(e.getMessage()==null?"照片处理失败":e.getMessage()));return new JSONObject().put("error",e.getMessage()).toString();}catch(Exception ignored){return "{}";}}
        }
        @JavascriptInterface public String reprint(String payload){
            try{if(!granted())throw new IOException("请先连接打印机");JSONObject request=new JSONObject(payload);synchronized(Store.LOCK){JSONObject result=Reprints.submit(MainActivity.this,"local",request.getString("token"),request.getString("requestId"),Boolean.TRUE.equals(request.opt("confirmed")),true);
                if(result.optBoolean("startable")&&PrintJobs.promote(MainActivity.this))main.post(()->service("print"));return result.toString();}
            }catch(Exception e){try{return new JSONObject().put("error",e.getMessage()).toString();}catch(Exception ignored){return "{}";}}
        }
        @JavascriptInterface public void reconcile(){main.post(()->{if(!Store.busy)service("reconcile");});}
        @JavascriptInterface public void cancel(){main.post(()->{
            try{JSONObject own=PrintJobs.state(MainActivity.this,"local").getJSONObject("job");if("queued".equals(own.optString("phase"))){new AlertDialog.Builder(MainActivity.this).setTitle("取消等待中的重印？").setNegativeButton("返回",null).setPositiveButton("取消任务",(d,w)->{try{PrintJobs.cancel(MainActivity.this,"local");}catch(Exception e){event("toast",e.getMessage());}}).show();return;}}catch(Exception ignored){}
            new AlertDialog.Builder(MainActivity.this).setTitle("取消当前打印任务？").setMessage("已开始的机械打印可能无法立即停止。")
                .setNegativeButton("继续打印",null).setPositiveButton("取消任务",(d,w)->{if(Store.busy)Store.cancel=true;else service("cancel");}).show();
        });}
        @JavascriptInterface public void discardPrepared(){
            synchronized(Store.LOCK){JSONObject job=Store.read(MainActivity.this,"job.json");if(!Store.busy&&"prepared".equals(job.optString("phase")))try{job.put("phase","cancelled");job.put("message","已取消尚未提交的任务");Store.write(MainActivity.this,"job.json",job);Store.archive(MainActivity.this,job);PrintJobs.finish(MainActivity.this,job);}catch(Exception ignored){}}
        }
        @JavascriptInterface public void resolveUnknown(){main.post(()->{
            JSONObject current=Store.read(MainActivity.this,"job.json");
            if(Store.busy||!JobRecovery.recoverable(current.optString("phase")))return;
            new AlertDialog.Builder(MainActivity.this).setTitle("结束结果未知的记录？")
                .setMessage("请先确认打印机已停止，并检查是否已经出纸。随后会重新读取设备状态；仅在打印机空闲且队列为空时结束本次记录，不会重新打印。")
                .setNegativeButton("继续检查",null).setPositiveButton("已检查，结束记录",(d,w)->{
                    synchronized(Store.LOCK){JSONObject latest=Store.read(MainActivity.this,"job.json");
                        if(Store.busy||!current.optString("token").equals(latest.optString("token"))||!JobRecovery.recoverable(latest.optString("phase")))return;
                        service("resolve");}
                }).show();
        });}
    }
    private void openSystemPhotoPicker(){
            if(Build.VERSION.SDK_INT>=33){
                Intent picker=new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
                if(pickLimit>1)picker.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX,Math.min(pickLimit,MediaStore.getPickImagesMaxLimit()));
                try{startActivityForResult(picker,10);return;}catch(ActivityNotFoundException ignored){}
            }
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,pickLimit>1);
            try{startActivityForResult(intent,10);event("toast","长按照片可多选，本次最多选择 "+pickLimit+" 张");}
            catch(Exception e){picking=false;event("toast","无法打开照片选择器");}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==14){receiveCapture(result==RESULT_OK,null);return;}
        if(request==13){
            byte[] bytes=pendingProject;pendingProject=null;
            if(bytes==null){savingProject.set(false);return;}
            if(result!=RESULT_OK){savingProject.set(false);try{event("projectSaved",new JSONObject().put("cancelled",true));}catch(Exception ignored){}return;}
            Uri uri=data==null?null:data.getData();
            Thread writer=new Thread(()->{
                try{ProjectFiles.write(MainActivity.this,uri,bytes);event("projectSaved",new JSONObject().put("cancelled",false));}
                catch(Exception error){projectError("作品保存失败，请重新选择保存位置");}
                finally{savingProject.set(false);}
            },"liuying-project-save");
            try{writer.start();}catch(RuntimeException|OutOfMemoryError error){savingProject.set(false);projectError("无法启动作品保存，请重试");}return;
        }
        if(request==12){ValueCallback<Uri[]> callback=textFileCallback;textFileCallback=null;
            Uri uri=result==RESULT_OK&&data!=null&&(data.getClipData()==null||data.getClipData().getItemCount()<=1)?data.getData():null;
            if(callback!=null)callback.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);return;}
        if(request!=10&&request!=11)return;picking=false;
        if(result!=RESULT_OK||data==null)return;
        int limit=request==11?1:pickLimit;
        if(data.getClipData()!=null&&data.getClipData().getItemCount()>limit){event("toast","本次最多选择 "+limit+" 张照片，请重新选择");return;}
        ArrayList<Uri> uris=new ArrayList<>();if(data.getClipData()!=null){for(int i=0;i<data.getClipData().getItemCount();i++)uris.add(data.getClipData().getItemAt(i).getUri());}else if(data.getData()!=null)uris.add(data.getData());
        importPhotos(uris,request);
    }
    private void importPhotos(ArrayList<Uri> uris,int request){
        event("loading",true);
        new Thread(()->{
            JSONArray imported=new JSONArray();
            try{new File(getFilesDir(),"photos").mkdirs();
                for(Uri uri:uris){
                    Bitmap bitmap=ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(),uri),(decoder,info,source)->{
                        decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);int w=info.getSize().getWidth(),h=info.getSize().getHeight();
                        double scale=Math.min(1,2400.0/Math.max(w,h));decoder.setTargetSize(Math.max(1,(int)(w*scale)),Math.max(1,(int)(h*scale)));
                    });
                    String name="photos/"+UUID.randomUUID()+".jpg";
                    try(FileOutputStream out=new FileOutputStream(new File(getFilesDir(),name))){bitmap.compress(Bitmap.CompressFormat.JPEG,97,out);}
                    imported.put(new JSONObject().put("src","/private/"+name).put("width",bitmap.getWidth()).put("height",bitmap.getHeight()).put("faces",request==10?FaceDetector.json(FaceDetector.detect(MainActivity.this,bitmap)):new JSONArray()));bitmap.recycle();
                }
            }catch(Exception e){event("toast","有照片未能读取，请尝试其他图片");android.util.Log.w("LiuyingUI","Import",e);}
            finally{event(request==11?"texture":"photos",imported);event("loading",false);}
        },"liuying-import").start();
    }
    @Override public void onBackPressed(){web.evaluateJavascript("window.goBack?window.goBack():false",value->{if(!"true".equals(value))super.onBackPressed();});}
    @Override protected void onDestroy(){if(galleryPicker!=null)galleryPicker.dismiss();captureWebReady=false;pendingProject=null;savingProject.set(false);if(textFileCallback!=null){textFileCallback.onReceiveValue(null);textFileCallback=null;}if(web!=null){web.removeJavascriptInterface("Studio");web.destroy();web=null;}super.onDestroy();}
}
