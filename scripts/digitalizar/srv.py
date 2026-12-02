import http.server,os
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory='www',**k)
    def log_message(s,*a): pass
    def do_POST(s):
        d=s.rfile.read(int(s.headers['Content-Length']));open('out/'+os.path.basename(s.path),'wb').write(d);s.send_response(200);s.end_headers()
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.wasm':'application/wasm','.mjs':'text/javascript'}
http.server.ThreadingHTTPServer(('127.0.0.1',8791),H).serve_forever()
