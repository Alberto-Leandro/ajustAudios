"""
Testes de sanidade das dependências Python.
Garante que todos os módulos necessários estão instalados no ambiente
antes de rodar o app ou gerar o executável.

Uso: .venv/Scripts/python.exe __tests__/test_python_deps.py
"""
import importlib
import os
import sys
import unittest


class TestPythonDependencies(unittest.TestCase):

    def test_flask_importable(self):
        """Flask deve estar instalado e importável."""
        import importlib.metadata
        version = importlib.metadata.version("flask")
        self.assertIsNotNone(version, "flask não encontrado nos metadados do pacote")

    def test_flask_version(self):
        """Flask deve estar na versão 3.x ou superior."""
        import importlib.metadata
        version = importlib.metadata.version("flask")
        major = int(version.split(".")[0])
        self.assertGreaterEqual(major, 3, f"Flask versão mínima 3.x esperada, encontrado {version}")

    def test_imageio_ffmpeg_importable(self):
        """imageio_ffmpeg deve estar instalado e importável."""
        mod = importlib.import_module("imageio_ffmpeg")
        self.assertIsNotNone(mod)

    def test_ffmpeg_binary_exists(self):
        """imageio_ffmpeg deve conseguir localizar o binário do ffmpeg."""
        from imageio_ffmpeg import get_ffmpeg_exe
        ffmpeg_path = get_ffmpeg_exe()
        self.assertTrue(
            os.path.exists(ffmpeg_path),
            f"Binário ffmpeg não encontrado em: {ffmpeg_path}",
        )

    def test_tkinter_importable(self):
        """tkinter (stdlib) deve estar disponível para os diálogos de pasta."""
        mod = importlib.import_module("tkinter")
        self.assertIsNotNone(mod)

    def test_pyinstaller_importable(self):
        """PyInstaller deve estar instalado para geração do .exe."""
        mod = importlib.import_module("PyInstaller")
        self.assertIsNotNone(mod.__version__, "PyInstaller.__version__ não encontrado")

    def test_pywebview_importable(self):
        """pywebview deve estar instalado para abrir a interface em janela dedicada."""
        mod = importlib.import_module("webview")
        self.assertIsNotNone(mod)

    def test_python_version(self):
        """Python deve ser 3.10 ou superior."""
        major, minor = sys.version_info[:2]
        self.assertGreaterEqual(
            (major, minor),
            (3, 10),
            f"Python 3.10+ necessário, encontrado {major}.{minor}",
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
