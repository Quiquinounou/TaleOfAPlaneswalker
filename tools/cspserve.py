import os
import http.server, functools
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'")
        super().end_headers()
    def log_message(self,*a): pass
http.server.ThreadingHTTPServer(('',8765), functools.partial(H, directory=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game'))).serve_forever()
