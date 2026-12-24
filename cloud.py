"""Public demo on Render. No external integrations. Expiring, isolated sessions."""
import os
for name in ('SUPABASE_URL','SUPABASE_SECRET_KEY','N8N_WEBHOOK_URL','N8N_TOKEN','VYRA_MODEL'):
    os.environ.pop(name, None)

import contextvars
import secrets
import threading
import time
from collections import OrderedDict
from http.cookies import SimpleCookie, CookieError
from urllib.parse import urlsplit
import server

current = contextvars.ContextVar('visitor')
sessions = OrderedDict()
guard = threading.Lock()
capacity = threading.BoundedSemaphore(12)
MAX_SESSIONS = 80
IDLE_SECONDS = 3600
COOKIE = '__Host-vyra'


class IsolatedStore:
    def __setattr__(self, name, value):
        setattr(current.get(),name,value)

    def __getattr__(self, name):
        return getattr(current.get(),name)


def identify(raw):
    cookie = SimpleCookie()
    try:
        cookie.load(raw)
    except CookieError:
        pass
    item = cookie.get(COOKIE)
    key = item.value if item else ''
    now = time.monotonic()
    with guard:
        while sessions and now - next(iter(sessions.values()))[0] > IDLE_SECONDS:
            sessions.popitem(last=False)
        if key in sessions:
            _, repo = sessions.pop(key)
            sessions[key] = (now,repo)
            return repo, None
        if len(sessions) >= MAX_SESSIONS:
            sessions.popitem(last=False)
        repo = server.Repository()
        key = secrets.token_urlsafe(32)
        sessions[key] = (now,repo)
        return repo, key


class Hosted(server.Handler):
    hosted = True
    issue = None

    def end_headers(self):
        if self.issue:
            self.send_header('Set-Cookie', f'{COOKIE}={self.issue}; Path=/; Secure; HttpOnly; SameSite=Lax')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        super().end_headers()

    def handle_api(self):
        path = urlsplit(self.path).path
        if path == '/healthz':
            return self.send({'status':'ok','fleet':len(server.FLEET),'release':os.getenv('RENDER_GIT_COMMIT','local')[:12]})
        if not path.startswith('/api/'):
            return super().handle_api()
        if not capacity.acquire(blocking=False):
            return self.send({'error':'Busy. Please retry in a moment.'},429)
        try:
            repo, self.issue = identify(self.headers.get('Cookie',''))
            token = current.set(repo)
            try:
                if self.issue and self.command == 'POST':
                    return self.send({'error':'Session expired. Reload the fleet.'},409)
                return super().handle_api()
            finally:
                current.reset(token)
        finally:
            capacity.release()

    do_GET = do_POST = handle_api


def application(address):
    server.repo = IsolatedStore()
    return server.ThreadingHTTPServer(address,Hosted)


if __name__ == '__main__':
    with application(('0.0.0.0',int(os.environ.get('PORT','10000')))) as app:
        print('VYRA hosted simulation ready',flush=True)
        app.serve_forever()
