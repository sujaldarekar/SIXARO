"""Build from the project venv on Windows x64."""

import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
import zipfile

from pathlib import Path
from PIL import Image, ImageDraw


# ========================================
# PROJECT CONFIGURATION
# ========================================

root = Path(__file__).resolve().parents[1]
os.chdir(root)

version = json.loads(Path('frontend/package.json').read_text(encoding='utf8'))['version']
parts = re.fullmatch(r'(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?', version)
if not parts:
    raise ValueError('Expected a numeric version or an rc.N prerelease')
release_candidate = '--release-candidate' in sys.argv
if release_candidate and not parts[4]:
    raise ValueError('Release candidate builds require an rc.N prerelease')

qa_variant = (
    'Compatibility' if '--compatibility-qa' in sys.argv else
    'Performance' if '--performance-qa' in sys.argv else
    'Optimized'
)
optimized = release_candidate or qa_variant != 'Optimized' or '--optimized-qa' in sys.argv
label = version if release_candidate else f'{qa_variant}-QA'
optimized_setup = Path(f'desktop/SIXARO-Setup-{label}-x64.exe')
if optimized and '--compile' not in sys.argv:
    for output in (optimized_setup, optimized_setup.with_suffix('.exe.sha256')):
        if output.exists():
            raise FileExistsError(output)

cache = Path('desktop/cache')
cache.mkdir(parents=True, exist_ok=True)

lib = Path('venv/Lib/site-packages')
flatbuffers_license = cache / 'FLATBUFFERS_LICENSE.txt'

if '--compile' not in sys.argv:
    if not flatbuffers_license.exists():
        urllib.request.urlretrieve(
            'https://raw.githubusercontent.com/google/flatbuffers/'
            'v25.12.19/LICENSE',
            flatbuffers_license
        )

    if hashlib.sha256(
        flatbuffers_license.read_bytes()
    ).hexdigest() != (
        'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'
    ):
        raise ValueError('FlatBuffers license mismatch')


# ========================================
# REQUIRED FILE VALIDATION
# ========================================

required_files = [
    Path('LICENSE'),
    Path('THIRD_PARTY_NOTICES.md'),
    Path('frontend/node_modules/three/LICENSE'),
    Path('frontend/public/models/batter.glb'),
    Path('runs/detect/runs/sixaro_pen/weights/best.onnx'),
    lib / 'onnxruntime/LICENSE',
    lib / 'onnxruntime/ThirdPartyNotices.txt',
    lib / 'flatbuffers/__init__.py',
    lib / 'google/protobuf/__init__.py',
    lib / 'google/_upb/_message.pyd',
]

if '--compile' not in sys.argv:
    for file in required_files:
        if not file.is_file():
            raise FileNotFoundError(
                f'Required build file missing: {file}'
            )


# ========================================
# DOWNLOAD AND VERIFY ARCHIVES
# ========================================

def fetch(name, url, expected):

    p = cache / (name + '.zip')

    if not p.exists():
        urllib.request.urlretrieve(url, p)

    actual = hashlib.sha256(
        p.read_bytes()
    ).hexdigest()

    if actual != expected:
        raise ValueError(
            'Unexpected archive ' + name
        )

    return zipfile.ZipFile(p)


sdk = fetch(
    'sdk',
    'https://api.nuget.org/v3-flatcontainer/'
    'microsoft.web.webview2/1.0.3537.50/'
    'microsoft.web.webview2.1.0.3537.50.nupkg',
    '5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa'
)

python = fetch(
    'python',
    'https://www.python.org/ftp/python/3.13.9/'
    'python-3.13.9-embed-amd64.zip',
    '91d828c2da3a029b41699e918674a0cb379c02cf20dab9c501306885f837402a'
)


# ========================================
# WEBVIEW2 DLLS
# ========================================

dlls = [
    'Microsoft.Web.WebView2.' + x + '.dll'
    for x in ('Core', 'WinForms')
]

for name in dlls:
    (cache / name).write_bytes(
        sdk.read('lib/net462/' + name)
    )


# ========================================
# SIXARO APPLICATION ICON
# ========================================

icon = Image.new(
    'RGBA',
    (320, 320),
    '#050914'
)

draw = ImageDraw.Draw(icon)

draw.polygon(
    [
        4 * i for i in (
            25, 6, 78, 6, 64, 22,
            29, 22, 24, 30, 59, 30,
            68, 41, 49, 74, 0, 74,
            13, 58, 45, 58, 51, 49,
            17, 49, 7, 37
        )
    ],
    fill='#00e5ff'
)

for x in range(39, 75, 8):
    draw.line(
        (4 * x, 156, 4 * (x + 5), 156),
        'white',
        12
    )

icon.save(
    cache / 'app.ico',
    sizes=[
        (i, i)
        for i in (16, 32, 48, 64, 128, 256)
    ]
)


# ========================================
# C# COMPILER
# ========================================

# Windows uses four numeric fields. Display the full prerelease string in
# Explorer, the game, the installer and the per-user uninstall registration.
numeric_version = '.'.join(parts.groups('0'))
metadata = cache / 'Release.cs'
metadata.write_text(
    'using System.Reflection;\n'
    '[assembly: AssemblyProduct("SIXARO")]\n'
    f'[assembly: AssemblyVersion("{numeric_version}")]\n'
    f'[assembly: AssemblyFileVersion("{numeric_version}")]\n'
    '[assembly: AssemblyInformationalVersion(Release.Version)]\n'
    f'internal static class Release {{ public const string Version = "{version}"; }}\n',
    encoding='ascii'
)

def compile_cs(src, target, *args):

    subprocess.run(
        [
            os.environ['WINDIR']
            + r'\Microsoft.NET\Framework64\v4.0.30319\csc.exe',

            '/nologo',
            '/target:winexe',
            '/platform:x64',
            '/optimize+',

            r'/win32icon:desktop\cache\app.ico',
            r'/win32manifest:desktop\app.manifest',

            '/out:' + str(target),

            *args,
            str(metadata),

            str(
                Path('desktop') / (src + '.cs')
            )
        ],
        check=True
    )


# ========================================
# COMPILE SIXARO HOST
# ========================================

exe = cache / 'SIXARO.exe'

compile_cs(
    'Game',
    exe,
    *[
        '/r:' + str(cache / x)
        for x in dlls
    ]
)

if '--compile' in sys.argv:
    sys.exit()


# ========================================
# BUILD FRONTEND
# ========================================

if '--reuse-web' not in sys.argv:

    subprocess.run(
        ['npm.cmd', 'run', 'build'],
        cwd='frontend',
        check=True
    )


# ========================================
# NODE.JS RUNTIME
# ========================================

node = Path(
    subprocess.check_output(
        ['node', '-p', 'process.execPath'],
        text=True
    ).strip()
)

node_version = subprocess.check_output(
    ['node', '-p', 'process.version+process.arch'],
    text=True
).strip()

if node_version != 'v22.21.0x64':

    raise ValueError(
        'Update pinned Node license and retest '
        'before changing Node versions'
    )


# ========================================
# NODE.JS LICENSE
# ========================================

license_file = cache / 'node-LICENSE.txt'

if optimized and hashlib.sha256(node.read_bytes()).hexdigest() != (
    '47cd67453da180a39cdf5daedb89862667b8e627e60c116607874633450cd30d'
):
    raise ValueError('Revalidate the optimized QA Node binary')

# This CPU wheel implements inference in the Python extension itself.
# Recheck native loading before omitting the separate C API on another build.
if optimized:
    binding = lib / 'onnxruntime/capi/onnxruntime_pybind11_state.pyd'
    if hashlib.sha256(binding.read_bytes()).hexdigest() != (
        '6484e1d8eb43f8c94267f4d2acd09335d2850c7071b464312e93a49e406400f0'
    ):
        raise ValueError('Revalidate the optimized QA ONNX Runtime binding')

if not license_file.exists():

    urllib.request.urlretrieve(
        'https://raw.githubusercontent.com/'
        'nodejs/node/v22.21.0/LICENSE',
        license_file
    )

if hashlib.sha256(
    license_file.read_bytes()
).hexdigest() != (
    'e991d81497a85bb24fc6bffae0a3637a6accd6c6bc5ce1f2c5698bd555cf9d49'
):

    raise ValueError('Node license mismatch')


# ========================================
# MULTIPLAYER AUTHORITY BUILD
# ========================================

subprocess.run(
    [
        node,
        '--input-type=module',
        '-e',
        """
import {rolldown} from 'rolldown'

const build = await rolldown({
    input: 'authority.mjs',
    platform: 'node'
})

await build.write({
    minify: process.argv.includes('compact'),
    format: 'esm',
    file: '../desktop/cache/authority.mjs'
})

await build.close()
""",
        *(['compact'] if optimized else [])
    ],
    cwd='frontend',
    check=True
)


# ========================================
# INSTALLER PAYLOAD
# ========================================

payload = cache / 'payload.zip'

with zipfile.ZipFile(
    payload,
    'w',
    zipfile.ZIP_DEFLATED,
    compresslevel=9 if optimized else 5
) as z:

    def add(p, dest=None):

        z.write(
            p,
            str(dest or p).replace('\\', '/')
        )


    # ====================================
    # APPLICATION AND WEBVIEW2
    # ====================================

    for f in [
        exe,
        *[cache / x for x in dlls]
    ]:

        add(f, f.name)

    z.writestr(
        'WebView2Loader.dll',
        sdk.read(
            'build/native/x64/WebView2Loader.dll'
        )
    )

    z.writestr(
        'licenses/WebView2.txt',
        sdk.read('LICENSE.txt')
    )
    z.writestr('licenses/WebView2-NOTICE.txt', sdk.read('NOTICE.txt'))


    # ====================================
    # EMBEDDED PYTHON RUNTIME
    # ====================================

    for f in python.namelist():

        if (
            f.startswith('pythonw')
            or f.endswith('._pth')
        ):
            continue

        z.writestr(
            'runtime/' + f,
            python.read(f)
        )

    z.writestr(
        'runtime/python313._pth',
        'python313.zip\n.\n..\n'
    )


    # ====================================
    # PYTHON RUNTIME DEPENDENCIES
    # ====================================

    runtime_packages = [
        'numpy',
        'numpy.libs',
        'cv2',
        'onnxruntime',
        'websockets',
        'packaging',
        'flatbuffers',
        'google/protobuf',
        'google/_upb'
    ]

    excluded_directories = {
        '__pycache__',
        'tests',
        'datasets',
        'include',
        'tools',
        'transformers',
        'quantization',
        'backend'
    }

    notice_keywords = (
        'license',
        'notice',
        'copyright',
        'copying'
    )

    for d in runtime_packages:

        for f in (lib / d).rglob('*'):

            rel = f.relative_to(lib)

            if optimized and rel.as_posix() in {
                'onnxruntime/capi/onnxruntime.dll',
                'onnxruntime/capi/convert_npz_to_onnx_adapter.py',
                'cv2/load_config_py2.py',
            }:
                continue

            if (
                '_tests.' in f.name
                or f.name == 'conftest.py'
            ):
                continue

            if not f.is_file():
                continue

            if set(rel.parts) & excluded_directories:
                continue

            if (
                f.suffix.lower() in (
                    '.py',
                    '.pyd',
                    '.dll',
                    '.txt'
                )
                or any(
                    word in f.name.lower()
                    for word in notice_keywords
                )
            ):

                add(
                    f,
                    Path('runtime') / rel
                )


    # ====================================
    # PACKAGE LICENSES AND METADATA
    # ====================================

    license_packages = [
        'numpy',
        'websockets',
        'opencv_python',
        'opencv_contrib_python',
        'packaging',
        'onnxruntime',
        'flatbuffers',
        'protobuf'
    ]

    for name in license_packages:

        for d in lib.glob(
            name + '-*.dist-info'
        ):

            for f in d.rglob('*'):

                if not f.is_file():
                    continue

                relative_name = str(
                    f.relative_to(d)
                ).lower()

                if (
                    any(
                        word in relative_name
                        for word in notice_keywords
                    )
                    or f.name == 'METADATA'
                ):

                    add(
                        f,
                        Path('runtime')
                        / f.relative_to(lib)
                    )


    # ====================================
    # PROJECT AND THIRD-PARTY LICENSES
    # ====================================

    add(
        'frontend/node_modules/three/LICENSE',
        'licenses/three.txt'
    )

    add(
        'LICENSE',
        'licenses/SIXARO-AGPL-3.0.txt'
    )

    add(
        flatbuffers_license,
        'licenses/flatbuffers.txt'
    )

    add(
        lib / 'onnxruntime/LICENSE',
        'licenses/onnxruntime.txt'
    )

    add(
        lib / 'onnxruntime/ThirdPartyNotices.txt',
        'licenses/onnxruntime-third-party.txt'
    )

    add(
        next(
            lib.glob(
                'ultralytics-*.dist-info/licenses/LICENSE'
            )
        ),
        'licenses/AGPL-3.0.txt'
    )

    z.writestr(
        'licenses/model.txt',
        'best.onnx metadata: AGPL-3.0 License '
        '(https://ultralytics.com/license)'
    )


    # ====================================
    # NODE.JS PACKAGING
    # ====================================

    add(
        node,
        'runtime/node.exe'
    )

    add(
        license_file,
        'licenses/node.txt'
    )


    # ====================================
    # MULTIPLAYER WORKER
    # ====================================

    add('frontend/src/main.js')

    worker = (
        cache / 'authority.mjs'
    ).read_text(
        encoding='utf8'
    )

    assert './public/models/batter.glb' in worker

    z.writestr(
        'frontend/authority.mjs',
        worker.replace(
            './public/models/batter.glb',
            '../web/models/batter.glb'
        )
    )


    # ====================================
    # MULTIPLAYER SERVER
    # ====================================

    server = Path(
        'multiplayer_server.py'
    ).read_text(
        encoding='utf8'
    )

    assert server.count(
        "create_subprocess_exec('node',"
    ) == 1

    server = server.replace(
        "create_subprocess_exec('node',",
        "create_subprocess_exec("
        "str(ROOT/'runtime/node.exe'),"
    )

    server = server.replace(
        "stdout=asyncio.subprocess.PIPE,cwd=ROOT)",
        "stdout=asyncio.subprocess.PIPE,"
        "cwd=ROOT,creationflags=0x08000000)"
    )

    z.writestr(
        'multiplayer_server.py',
        server
    )


    # ====================================
    # SIXARO GAME BACKEND
    # ====================================

    for f in [
        'launch.py',
        'webcam_server.py',
        'game/webcam_batting.py',
        'tracking/pen_motion_tracker.py',
        'detection/onnx_swing_detector.py',
        'detection/pen_detector.py',
        'runs/detect/runs/sixaro_pen/weights/best.onnx'
    ]:

        add(f)

    add(
        'desktop/server.py',
        'server.py'
    )

    add('THIRD_PARTY_NOTICES.md')


    # ====================================
    # ORIGINAL SOUNDTRACK VERIFICATION
    # ====================================

    tracks = list(
        Path(
            'frontend/dist/assets'
        ).glob('*.mp3')
    )

    expected_music_hash = (
        '46181fc33a89bf09f015ce0cbcb80bdbc'
        '77d48e6cb927f5845414d08e8ce57d6'
    )

    if (
        len(tracks) != 1
        or hashlib.sha256(
            tracks[0].read_bytes()
        ).hexdigest() != expected_music_hash
    ):

        raise ValueError(
            'Rebuild with the original SIXARO recording'
        )


    # ====================================
    # FRONTEND RUNTIME ASSETS
    # ====================================

    for f in Path(
        'frontend/dist'
    ).rglob('*'):

        if (
            f.is_file()
            and f.suffix in (
                '.svg',
                '.html',
                '.css',
                '.js',
                '.glb',
                '.mp3'
            )
        ):

            add(
                f,
                Path('web')
                / f.relative_to('frontend/dist')
            )


    # ====================================
    # UNINSTALLER
    # ====================================

    (cache / 'files').write_bytes(
        '\n'.join(
            z.namelist()
        ).encode()
    )

    compile_cs(
        'Setup',
        cache / 'Uninstall.exe',
        '/define:REMOVE',
        '/r:System.IO.Compression.dll',
        '/resource:'
        + str(cache / 'files')
        + ',files'
    )

    add(
        cache / 'Uninstall.exe',
        'Uninstall.exe'
    )

    print(
        'Payload bytes',
        sum(
            i.file_size
            for i in z.infolist()
        )
    )


# ========================================
# VALIDATE PAYLOAD
# ========================================

with zipfile.ZipFile(payload, 'r') as z:

    required_payload_files = [
        'licenses/WebView2.txt',
        'licenses/WebView2-NOTICE.txt',
        'licenses/three.txt',
        'licenses/node.txt',
        'runtime/LICENSE.txt',
        'runtime/cv2/LICENSE-3RD-PARTY.txt',
        'runtime/flatbuffers/__init__.py',
        'runtime/google/protobuf/__init__.py',
        'runtime/google/_upb/_message.pyd',
        'licenses/SIXARO-AGPL-3.0.txt',
        'licenses/flatbuffers.txt',
        'licenses/onnxruntime.txt',
        'licenses/onnxruntime-third-party.txt',
        'THIRD_PARTY_NOTICES.md'
    ]

    names = set(z.namelist())

    for name in required_payload_files:

        if name not in names:

            raise RuntimeError(
                'Required payload file missing: '
                + name
            )

    if len(names) != len(z.namelist()):

        raise RuntimeError(
            'Duplicate payload entries detected'
        )

    bad_file = z.testzip()

    if bad_file is not None:

        raise RuntimeError(
            'Corrupted payload file: ' + bad_file
        )

    print('Payload validation PASSED')


# ========================================
# BUILD SEPARATE LICENSING TEST INSTALLER
# ========================================

qa_isolated = '--qa-isolated' in sys.argv
setup = optimized_setup if optimized else Path(
    'desktop/SIXARO-Setup-Isolated-QA-x64.exe'
    if qa_isolated
    else 'desktop/SIXARO-Setup-Licensing-Test-x64.exe'
)

if qa_isolated and setup.exists():
    raise FileExistsError(
        'Refusing to overwrite an existing isolated QA installer'
    )

compile_cs(
    'Setup',
    setup,
    '/r:System.IO.Compression.dll',
    '/r:System.IO.Compression.FileSystem.dll',
    '/resource:' + str(payload) + ',payload'
)

payload.unlink()

print(
    'Setup bytes',
    setup.stat().st_size
)


# ========================================
# INSTALLER SHA-256 CHECKSUM
# ========================================

with setup.open('rb') as stream:

    digest = hashlib.file_digest(
        stream,
        'sha256'
    ).hexdigest()

setup.with_suffix(
    '.exe.sha256'
).write_text(
    digest + '  ' + setup.name + '\n',
    encoding='ascii'
)

print('Installer:', setup)
print('SHA-256:', digest)
print('SIXARO build completed')
