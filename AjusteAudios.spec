# -*- mode: python ; coding: utf-8 -*-

from pathlib import Path

root = Path.cwd()


a = Analysis(
    ['app.py'],
    pathex=[],
    binaries=[],
    datas=[
        (str(root / 'ajusteAudios.html'), '.'),
        (str(root / 'css'), 'css'),
        (str(root / 'js'), 'js'),
        (str(root / 'entrada'), 'entrada'),
        (str(root / 'saida'), 'saida'),
    ],
    hiddenimports=['webview'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='AjusteAudios',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
