"""Serve only the local portal's public assets on this computer."""
from argparse import ArgumentParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
ASSETS = {
    "index.html", "logo.svg", "styles.css", "editor.css",
    "markdown-it.min.js", "markdown-it.LICENSE.txt", "post-tags.js",
    "data.js", "art.js", "store.js", "editor.js", "views.js", "portal.js", "cover-worker.js",
}
COVERS = ROOT.parent / "nr-game-covers" / "covers"
COVER_FILES = {
    "/assets/game-covers/" + path.name: path for path in COVERS.glob("*")
    if path.suffix in {".jpg", ".png", ".webp"} and path.is_file()
    and path.resolve() == path
}


class PortalHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def translate_path(self, path):
        cover = COVER_FILES.get(urlsplit(path).path)
        return str(cover) if cover else super().translate_path(path)

    def send_head(self):
        path = urlsplit(self.path).path
        if path == "/":
            self.path = "/index.html"
        elif path in COVER_FILES:
            cover = COVER_FILES[path]
            if not cover.is_file() or cover.resolve() != cover:
                self.send_error(404)
                return None
        elif path[1:] not in ASSETS:
            self.send_error(404)
            return None
        return super().send_head()

    def send_response(self, code, message=None):
        super().send_response(code, message)
        request = urlsplit(getattr(self, "path", ""))
        versioned = request.path in COVER_FILES and re.fullmatch(r"v=[a-f0-9]{40}", request.query)
        cache = "private, max-age=31536000, immutable" if versioned and code in (200, 304) else "no-store"
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8173)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), PortalHandler) as server:
        print(f"本地预览 http://127.0.0.1:{server.server_port}/  按 Ctrl+C 退出", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
