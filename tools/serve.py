"""Preview the site locally: python tools/serve.py, then open http://localhost:4173"""
import http.server, os, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # always show the latest edit
        super().end_headers()
    def do_GET(self):            # sound files are asked for in pieces, as GitHub Pages allows
        want, path = self.headers.get('Range', ''), self.translate_path(self.path)
        if not want.startswith('bytes=') or not os.path.isfile(path): return super().do_GET()
        size = os.path.getsize(path); a, _, b = want[6:].split(',')[0].partition('-'); first = int(a) if a else max(0, size - int(b)); last = min(int(b) if a and b else size - 1, size - 1)
        self.send_response(206); self.send_header('Content-Type', self.guess_type(path)); self.send_header('Accept-Ranges', 'bytes'); self.send_header('Content-Range', f'bytes {first}-{last}/{size}'); self.send_header('Content-Length', str(last - first + 1)); self.end_headers()
        with open(path, 'rb') as f:
            f.seek(first); self.wfile.write(f.read(last - first + 1))
    def log_message(self, *args): pass

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # browsers open many connections at once

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
print(f'http://localhost:{port}')
Server(('127.0.0.1', port), Handler).serve_forever()
