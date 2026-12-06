#!/usr/bin/env python3
"""Build the Android app with the local SDK."""
import os
import argparse
from build_assets import stage_assets
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile
import shutil
ROOT=Path(__file__).resolve().parent
SDK=Path(os.environ.get('ANDROID_HOME',str(Path.home()/'Library/Android/sdk')))
JDK=Path(os.environ.get('JAVA_HOME','/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home'))
TOOLS=SDK/'build-tools/37.0.0'
ANDROID=SDK/'platforms/android-36/android.jar'
BUILD=ROOT/'build'
def run(*cmd):
    subprocess.run(list(map(str,cmd)),check=True,env={**os.environ,'JAVA_HOME':str(JDK)})
ABIS=('arm64-v8a','armeabi-v7a','x86','x86_64')

def selected_libraries(names, abi=None):
    selected=[name for name in names if name.startswith('jni/') and name.endswith('.so') and len(name.split('/'))==3 and name.split('/')[1] in ABIS and (abi is None or name.split('/')[1]==abi)]
    required={abi} if abi else set(ABIS)
    if {name.split('/')[1] for name in selected} != required:raise RuntimeError('Missing runtime architecture')
    return selected

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--abi',choices=ABIS,help='Build for one architecture; default includes all four')
    parser.add_argument('--release-keystore',type=Path,help='Sign a non-debuggable APK with a release key (LIUYING_KEYSTORE_PASSWORD)')
    args=parser.parse_args(argv)
    if args.release_keystore and (not args.release_keystore.is_file() or not os.environ.get('LIUYING_KEYSTORE_PASSWORD')):
        parser.error('Release signing requires a keystore and LIUYING_KEYSTORE_PASSWORD')
    staged_assets=stage_assets(ROOT,BUILD/'assets')
    for name in ('classes','dex','generated','onnxruntime'):
        shutil.rmtree(BUILD/name,ignore_errors=True)
        (BUILD/name).mkdir(parents=True,exist_ok=True)
    policy=BUILD/'asset-policy';policy.mkdir(exist_ok=True)
    run(JDK/'bin/javac','-d',policy,ROOT/'src/AssetPolicy.java',ROOT/'tests/AssetPolicyTest.java')
    run(JDK/'bin/java','-cp',policy,'local.liuying.studio.AssetPolicyTest',ROOT/'assets')
    for name,checksum in json.loads((ROOT/'deps/checksums.json').read_text()).items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=checksum:raise RuntimeError('Dependency checksum mismatch: '+name)
    runtime=BUILD/'onnxruntime';runtime.mkdir(exist_ok=True)
    with zipfile.ZipFile(ROOT/'deps/onnxruntime-android-1.23.2.aar') as archive:
        archive.extract('classes.jar',runtime)
        for name in selected_libraries(archive.namelist(),args.abi):archive.extract(name,runtime)
    runtime_jar=runtime/'classes.jar'
    run(TOOLS/'aapt2','compile','--dir',ROOT/'res','-o',BUILD/'resources.zip')
    debug_flags=[] if args.release_keystore else ['--debug-mode']
    run(TOOLS/'aapt2','link',*debug_flags,'-I',ANDROID,'--manifest',ROOT/'AndroidManifest.xml','-A',staged_assets,'--java',BUILD/'generated','-o',BUILD/'unsigned.apk',BUILD/'resources.zip')
    run(JDK/'bin/javac','-source','8','-target','8','-classpath',str(ANDROID)+os.pathsep+str(runtime_jar),'-d',BUILD/'classes',*sorted((ROOT/'src').glob('*.java')),*sorted((BUILD/'generated').rglob('*.java')))
    run(TOOLS/'d8','--lib',ANDROID,'--min-api','31','--output',BUILD/'dex',*sorted((BUILD/'classes').rglob('*.class')),runtime_jar)
    with zipfile.ZipFile(BUILD/'unsigned.apk','a') as z:
        for dex in (BUILD/'dex').glob('*.dex'):z.write(dex,dex.name)
        for library in (runtime/'jni').rglob('*.so'):z.write(library,'lib/'+str(library.relative_to(runtime/'jni')),compress_type=zipfile.ZIP_DEFLATED)
    run(TOOLS/'zipalign','-f','4',BUILD/'unsigned.apk',BUILD/'aligned.apk')
    if args.release_keystore:
        key,password=args.release_keystore,'env:LIUYING_KEYSTORE_PASSWORD'
        output=BUILD/'liuying-studio-release.apk'
    else:
        key,password=BUILD/'debug.keystore','pass:android'
        if not key.exists():run(JDK/'bin/keytool','-genkeypair','-keystore',key,'-storepass','android','-keypass','android','-alias','androiddebugkey','-keyalg','RSA','-keysize','2048','-validity','3650','-dname','CN=Liuying Local App')
        output=BUILD/'liuying-studio.apk'
    run(TOOLS/'apksigner','sign','--ks',key,'--ks-pass',password,'--out',output,BUILD/'aligned.apk')
    run(TOOLS/'apksigner','verify',output)
    print(output)
if __name__=='__main__':main()
