from __future__ import annotations

import base64
import os
import subprocess
import sys
import threading
from pathlib import Path
from tkinter import Tk, filedialog
from typing import Any

from flask import Flask, jsonify, request, send_from_directory
from imageio_ffmpeg import get_ffmpeg_exe
import webview
from werkzeug.serving import make_server


class HostApi:
    def __init__(self, app_root: Path) -> None:
        self.app_root = app_root

    @staticmethod
    def _pick_directory(title: str) -> str | None:
        root = Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        selected = filedialog.askdirectory(title=title)
        root.destroy()
        return selected or None

    def select_input_directory(self) -> str | None:
        return self._pick_directory("Selecione a pasta de ENTRADA (MP3/WAV)")

    def select_output_directory(self) -> str | None:
        return self._pick_directory("Selecione a pasta de SAIDA")

    def list_audio_files(self, input_path: str) -> list[str]:
        source = Path(input_path)
        if not source.exists() or not source.is_dir():
            return []

        audio_ext = {".mp3", ".wav"}
        files = [
            path.name
            for path in source.iterdir()
            if path.is_file() and path.suffix.lower() in audio_ext
        ]
        return sorted(files, key=lambda item: item.lower())

    def read_audio_file(self, input_path: str, filename: str) -> dict[str, Any]:
        try:
            source = Path(input_path) / filename
            data = source.read_bytes()
            mime_type = "audio/wav" if source.suffix.lower() == ".wav" else "audio/mpeg"
            return {
                "ok": True,
                "data": base64.b64encode(data).decode("ascii"),
                "mimeType": mime_type,
            }
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": str(exc)}

    @staticmethod
    def _is_mp3(payload: bytes) -> bool:
        if len(payload) < 3:
            return False
        if payload[:3] == b"ID3":
            return True
        return payload[0] == 0xFF and (payload[1] & 0xE0) == 0xE0

    @staticmethod
    def _convert_to_mp3(payload: bytes) -> bytes:
        ffmpeg = get_ffmpeg_exe()
        cmd = [
            ffmpeg,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            "pipe:0",
            "-vn",
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "192k",
            "-f",
            "mp3",
            "pipe:1",
        ]
        proc = subprocess.run(
            cmd,
            input=payload,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
        if proc.returncode != 0:
            stderr = proc.stderr.decode("utf-8", errors="ignore")
            raise RuntimeError(f"Falha ao converter para MP3: {stderr}")
        if not proc.stdout:
            raise RuntimeError("Falha ao converter para MP3: saída vazia")
        return proc.stdout

    def save_output_file(
        self,
        output_path: str,
        out_name: str,
        base64_data: str,
        mime_type: str = "audio/wav",
    ) -> dict[str, Any]:
        try:
            if not output_path:
                raise ValueError("Pasta de saida invalida")

            target_dir = Path(output_path)
            target_dir.mkdir(parents=True, exist_ok=True)

            safe_name = (out_name or "saida.mp3").strip()
            if not safe_name.lower().endswith(".mp3"):
                safe_name = f"{Path(safe_name).stem}.mp3"

            target = target_dir / safe_name
            payload = base64.b64decode(base64_data)

            if mime_type == "audio/mpeg" and self._is_mp3(payload):
                mp3_bytes = payload
            else:
                mp3_bytes = self._convert_to_mp3(payload)

            target.write_bytes(mp3_bytes)
            return {"ok": True, "path": str(target)}
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": str(exc)}

    def log_error(self, message: str) -> bool:
        try:
            log_path = self.app_root / "error.log"
            with log_path.open("a", encoding="utf-8") as fh:
                fh.write(f"{message}\n")
            return True
        except Exception:  # noqa: BLE001
            return False


def resolve_app_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS"))
    return Path(__file__).resolve().parent


def create_server(app_root: Path) -> Flask:
    app = Flask(__name__, static_folder=None)
    api = HostApi(app_root)

    @app.get("/")
    def index() -> Any:
        return send_from_directory(app_root, "ajusteAudios.html")

    @app.get("/css/<path:filename>")
    def css_file(filename: str) -> Any:
        return send_from_directory(app_root / "css", filename)

    @app.get("/js/<path:filename>")
    def js_file(filename: str) -> Any:
        return send_from_directory(app_root / "js", filename)

    @app.post("/api/select-input")
    def select_input() -> Any:
        return jsonify({"path": api.select_input_directory()})

    @app.post("/api/select-output")
    def select_output() -> Any:
        return jsonify({"path": api.select_output_directory()})

    @app.get("/api/list-audio-files")
    def list_audio_files() -> Any:
        input_path = request.args.get("inputPath", "")
        files = api.list_audio_files(input_path)
        return jsonify({"files": files})

    @app.get("/api/read-audio-file")
    def read_audio_file() -> Any:
        input_path = request.args.get("inputPath", "")
        filename = request.args.get("filename", "")
        return jsonify(api.read_audio_file(input_path, filename))

    @app.post("/api/save-output-file")
    def save_output_file() -> Any:
        payload = request.get_json(silent=True) or {}
        return jsonify(
            api.save_output_file(
                payload.get("outputPath", ""),
                payload.get("outName", ""),
                payload.get("base64Data", ""),
                payload.get("mimeType", "audio/wav"),
            ),
        )

    @app.post("/api/log-error")
    def log_error() -> Any:
        payload = request.get_json(silent=True) or {}
        message = payload.get("message", "")
        return jsonify({"ok": api.log_error(message)})

    return app


class LocalServerThread(threading.Thread):
    def __init__(self, app: Flask, host: str, port: int) -> None:
        super().__init__(name="ajusteaudios-server", daemon=True)
        self._server = make_server(host, port, app, threaded=True)
        self.host = host
        self.port = self._server.server_port

    @property
    def url(self) -> str:
        return f"http://{self.host}:{self.port}"

    def run(self) -> None:
        self._server.serve_forever()

    def shutdown(self) -> None:
        self._server.shutdown()
        self._server.server_close()


def main() -> None:
    app_root = resolve_app_root()
    index_html = app_root / "ajusteAudios.html"
    if not index_html.exists():
        raise FileNotFoundError(f"Arquivo nao encontrado: {index_html}")

    host = "127.0.0.1"
    port = int(os.getenv("AJUSTE_AUDIOS_PORT", "8765"))
    host_api = HostApi(app_root)
    server = create_server(app_root)
    server_thread = LocalServerThread(server, host, port)
    server_thread.start()

    webview.create_window(
        "uarConversor",
        url=server_thread.url,
        js_api=host_api,
        width=1200,
        height=860,
        min_size=(960, 680),
    )

    try:
        webview.start()
    finally:
        server_thread.shutdown()
        server_thread.join(timeout=5)


if __name__ == "__main__":
    main()
