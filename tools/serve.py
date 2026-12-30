"""Preview the site locally: python tools/serve.py, then open http://localhost:4173"""
import http.server, os, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # always show the latest edit
        super().end_headers()
    def log_message(self, *args): pass

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # browsers open many connections at once

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
print(f'http://localhost:{port}')
Server(('127.0.0.1', port), Handler).serve_forever()
