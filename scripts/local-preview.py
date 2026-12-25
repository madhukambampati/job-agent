"""Serve a AspirantsForYou build on loopback for local QA."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def preview_headers(directory):
    config = directory / "_headers"
    if not config.is_file():
        return {}
    lines = config.read_text(encoding="utf-8").splitlines()
    if not lines or lines[0] != "/*":
        return {}
    headers = {}
    for line in lines[1:]:
        if not line.startswith((" ", "\t")):
            break
        name, _, value = line.strip().partition(":")
        if name.lower() != "cache-control":
            headers[name] = value.strip()
    return headers


def worker_headers(directory, path):
    # Reproduce the one constrained reader's separate response policy.
    config = directory / "_headers"
    if not config.is_file():
        return {}
    block = config.read_text(encoding="utf-8").partition("\n" + path + "\n")[2]
    for line in block.splitlines():
        if line.startswith("  Content-Security-Policy:"):
            return {"Content-Security-Policy": line.split(":", 1)[1].strip()}
    return {}


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, headers, **kwargs):
        self.preview_headers = headers
        super().__init__(*args, **kwargs)

    def send_head(self):
        # Emulate generated literal redirects, without forwarding query data.
        redirects = Path(self.directory) / "_redirects"
        if redirects.is_file():
            for rule in redirects.read_text(encoding="utf-8").splitlines():
                parts = rule.split()
                if (len(parts) == 3 and parts[0] == self.path.partition("?")[0]
                        and parts[1].startswith("/") and not parts[1].startswith("//")
                        and parts[2] == "302"):
                    self.send_response(302)
                    self.send_header("Location", parts[1])
                    self.end_headers()
                    return None
        return super().send_head()

    def end_headers(self):
        headers = self.preview_headers
        if self.path.startswith("/assets/greenhouse-worker-"):
            headers = {**headers, **worker_headers(Path(self.directory), self.path)}
        for name, value in headers.items():
            self.send_header(name, value)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_error(self, code, message=None, explain=None):
        if code == 404:
            page = Path(self.directory) / "404.html"
            if page.is_file():
                body = page.read_bytes()
                self.send_response(404)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)
                return
        super().send_error(code, message, explain)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=3004)
    parser.add_argument("--directory", default="dist")
    options = parser.parse_args()
    directory = Path(options.directory).resolve()
    if not (directory / "index.html").is_file():
        parser.error("Open a terminal next to the extracted dist folder.")
    with ThreadingHTTPServer(("127.0.0.1", options.port), partial(PreviewHandler, directory=directory, headers=preview_headers(directory))) as server:
        print(f"AspirantsForYou preview: http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
