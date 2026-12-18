# -*- coding: utf-8 -*-
"""
Сборка Android-приложения БЕЗ Gradle — одними инструментами SDK (aapt2, javac, d8, zipalign, apksigner).
Годится для приложений на Java без библиотек (Activity + WebView и т. п.); ничего не скачивает.

Запуск:
  python build_apk.py --project C:\\RecipeBook --package com.recipebook.app --out "C:\\RecipeBook\\out\\app.apk"
                      [--min 29] [--target 34] [--version-code 1] [--version-name 1.0] [--debuggable]
                      [--keystore C:\\RecipeBook\\signing\\key.jks] [--sdk C:\\Android\\Sdk] [--jdk <папка JDK 17>]

Раскладка проекта — как у Gradle: <project>/app/src/main/{AndroidManifest.xml, java, res, assets}.
Ключ подписи создаётся при первой сборке и лежит в проекте: обновление ставится поверх старой версии
(и данные приложения сохраняются), только если подписано ТЕМ ЖЕ ключом — не удалять и не пересоздавать его.
"""
import argparse, glob, os, re, shutil, subprocess, sys, zipfile

def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)
    if r.returncode != 0:
        sys.exit('ОШИБКА: ' + ' '.join(map(str, cmd[:3])) + ' …\n' + (r.stdout or '') + (r.stderr or ''))
    return (r.stdout or '') + (r.stderr or '')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--project', required=True)
    ap.add_argument('--package', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--min', type=int, default=29)
    ap.add_argument('--target', type=int, default=34)
    ap.add_argument('--version-code', type=int, default=1)
    ap.add_argument('--version-name', default='1.0')
    ap.add_argument('--debuggable', action='store_true')
    ap.add_argument('--keystore')
    ap.add_argument('--sdk', default=r'C:\Android\Sdk')
    ap.add_argument('--jdk', default=r'C:\Program Files\Eclipse Adoptium\jdk-17.0.1.12-hotspot')
    a = ap.parse_args()

    main_dir = os.path.join(a.project, 'app', 'src', 'main')
    build = os.path.join(a.project, 'build')
    bt = sorted(glob.glob(os.path.join(a.sdk, 'build-tools', '*')))[-1]
    platform = os.path.join(a.sdk, 'platforms', f'android-{a.target}')
    if not os.path.isdir(platform):
        platform = sorted(glob.glob(os.path.join(a.sdk, 'platforms', 'android-*')))[-1]
    android_jar = os.path.join(platform, 'android.jar')
    java, javac, keytool = (os.path.join(a.jdk, 'bin', x + '.exe') for x in ('java', 'javac', 'keytool'))
    aapt2, zipalign = os.path.join(bt, 'aapt2.exe'), os.path.join(bt, 'zipalign.exe')

    shutil.rmtree(build, ignore_errors=True)
    for d in ('gen', 'classes', 'dex'):
        os.makedirs(os.path.join(build, d))

    # 1. манифест: aapt2 требует package="…" (Gradle подставляет его из namespace) и умеет ставить debuggable
    manifest = open(os.path.join(main_dir, 'AndroidManifest.xml'), encoding='utf-8').read()
    if 'package=' not in manifest.split('>', 2)[1]:
        manifest = re.sub(r'<manifest\b', f'<manifest package="{a.package}"', manifest, count=1)
    if a.debuggable and 'android:debuggable' not in manifest:
        manifest = re.sub(r'<application\b', '<application android:debuggable="true"', manifest, count=1)
    built_manifest = os.path.join(build, 'AndroidManifest.xml')
    open(built_manifest, 'w', encoding='utf-8', newline='\n').write(manifest)

    # 2. ресурсы → APK без кода
    res_zip = os.path.join(build, 'res.zip')
    run([aapt2, 'compile', '--dir', os.path.join(main_dir, 'res'), '-o', res_zip])
    unsigned = os.path.join(build, 'unsigned.apk')
    link = [aapt2, 'link', '-o', unsigned, '-I', android_jar, '--manifest', built_manifest, '--java', os.path.join(build, 'gen'),
            '--min-sdk-version', str(a.min), '--target-sdk-version', str(a.target),
            '--version-code', str(a.version_code), '--version-name', a.version_name, res_zip]
    assets = os.path.join(main_dir, 'assets')
    if os.path.isdir(assets):
        link += ['-A', assets]
    run(link)

    # 3. Java → class → dex
    sources = glob.glob(os.path.join(main_dir, 'java', '**', '*.java'), recursive=True) + \
              glob.glob(os.path.join(build, 'gen', '**', '*.java'), recursive=True)
    argfile = os.path.join(build, 'sources.txt')
    open(argfile, 'w', encoding='utf-8').write('\n'.join('"' + s.replace('\\', '/') + '"' for s in sources))
    run([javac, '-encoding', 'UTF-8', '-source', '11', '-target', '11', '-Xlint:-options', '-classpath', android_jar,
         '-d', os.path.join(build, 'classes'), '@' + argfile])
    classes = glob.glob(os.path.join(build, 'classes', '**', '*.class'), recursive=True)
    run([java, '-cp', os.path.join(bt, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', '--lib', android_jar,
         '--min-api', str(a.min), '--output', os.path.join(build, 'dex')] + (['--debug'] if a.debuggable else ['--release']) + classes)

    # 4. dex внутрь APK, выравнивание, подпись
    with zipfile.ZipFile(unsigned, 'a', zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(build, 'dex', 'classes.dex'), 'classes.dex')
    aligned = os.path.join(build, 'aligned.apk')
    run([zipalign, '-f', '-p', '4', unsigned, aligned])
    ks = a.keystore or os.path.join(a.project, 'signing', 'key.jks')
    if not os.path.exists(ks):
        os.makedirs(os.path.dirname(ks), exist_ok=True)
        run([keytool, '-genkeypair', '-keystore', ks, '-storepass', 'android', '-keypass', 'android', '-alias', 'app',
             '-keyalg', 'RSA', '-keysize', '2048', '-validity', '36500', '-dname', 'CN=' + a.package])
        print('создан ключ подписи:', ks, '— НЕ удалять, иначе обновления не встанут поверх старой версии')
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    apksigner = [java, '-jar', os.path.join(bt, 'lib', 'apksigner.jar')]
    run(apksigner + ['sign', '--ks', ks, '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--ks-key-alias', 'app', '--out', a.out, aligned])
    print(run(apksigner + ['verify', '--verbose', '--print-certs', a.out]).strip().splitlines()[0])
    print('готово:', a.out, f'({os.path.getsize(a.out) / 1024:.0f} КБ)')

if __name__ == '__main__':
    main()
