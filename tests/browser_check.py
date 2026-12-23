"""Run a real browser against an isolated, in-memory instance of VYRA."""
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
for key in ('SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'VYRA_MODEL', 'N8N_WEBHOOK_URL', 'N8N_TOKEN'):
    os.environ.pop(key, None)
import server

done = threading.Event()
reports = []


class BrowserTest(server.Handler):
    def do_POST(self):
        if self.path != '/__end':
            return super().do_POST()
        print('Received browser report', flush=True)
        reports.append(self.rfile.read(int(self.headers['Content-Length'])).decode())
        done.set()
        self.send({})

    def do_GET(self):
        if self.path == '/__wait':
            done.wait(85)
            return self.send({})
        if self.path != '/':
            return super().do_GET()
        html = (server.PUBLIC / 'index.html').read_text(encoding='utf-8')
        flow = Path(__file__).with_name('browser_flow.js').read_text(encoding='utf-8')
        html = html.replace('<body>', """<body><script>
          window.report=x=>fetch('/__end',{method:'POST',body:String(x)})
          window.onerror=(m,s,l)=>report(m+' '+s+' '+l)
          window.onunhandledrejection=e=>report(e.reason.stack||e.reason)
          </script>""").replace('</body>', """<img hidden src=/__wait><script type=module>
          const wait=t=>new Promise(r=>setTimeout(r,t))
          await wait(320)
          async function run(){
          """ + flow + """
          }
          try {report(await run())} catch(e) {report(e.stack)}
          </script></body>""")
        self.send(html.encode(), mime='text/html;charset=utf-8')


if __name__ == '__main__':
    browser = (os.environ.get('VYRA_BROWSER') or shutil.which('chromium') or
               shutil.which('google-chrome') or
               r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
    if not Path(browser).is_file():
        sys.exit('Set VYRA_BROWSER to the full path of an Edge or Chromium executable.')
    with ThreadingHTTPServer(('127.0.0.1', 0), BrowserTest) as http, tempfile.TemporaryDirectory(dir=ROOT, prefix='browser-qa-', ignore_cleanup_errors=True) as temp:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        try:
            args = [browser, '--headless', '--no-first-run',
                    '--user-data-dir=' + Path(temp).as_posix(), '--window-size=1440,900',
                    '--screenshot=' + (Path(temp) / 'end.png').as_posix(),
                    f'http://127.0.0.1:{http.server_port}/']
            if os.name == 'nt':
                # Use a pipeline to wait for the Windows GUI executable and its streams.
                command = '& ' + ' '.join("'" + a.replace("'", "''") + "'" for a in args)
                args = ['powershell.exe', '-NoProfile', '-Command', command + ' 2>$null | Out-Null']
            subprocess.run(args, timeout=100, check=False)
        finally:
            done.set()
            http.shutdown()
    if not reports or any(not r.startswith('PASS:') for r in reports):
        sys.exit('\n'.join(reports) or 'No browser report received. Check WebGL 2 support.')
    print(reports[0].splitlines()[0])
