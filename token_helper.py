#!/usr/bin/env python3
"""
Telefondan Claude anahtarı almayı kolaylaştırır.

`claude setup-token` komutunu arka planda çalıştırır ve tarayıcınızda basit bir sayfa açar:
  1. Giriş bağlantısı tıklanabilir bir düğme olarak gösterilir.
  2. Claude'un verdiği kod normal bir kutuya yapıştırılır.
  3. Oluşan anahtar "Kopyala" düğmesiyle gösterilir.
"""
import fcntl, html, json, os, pty, re, struct, subprocess, sys, termios, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8765
CMD = os.environ.get('TOKEN_CMD', 'npx --yes @anthropic-ai/claude-code@latest setup-token')
ANSI = re.compile(r'\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[@-Z\\-_]')
URL_RE = re.compile(r'https://claude\.(?:ai|com)/[A-Za-z0-9._~:/?#\[\]@!$&\'()*+,;=%-]+')
TOKEN_RE = re.compile(r'sk-ant-oat[A-Za-z0-9_\-]{20,}')

state = {'url': None, 'token': None, 'done': False, 'error': None, 'sent': False}
raw = []

pid, fd = pty.fork()
if pid == 0:
    env = dict(os.environ, BROWSER='true', COLUMNS='4000', LINES='60')
    env.pop('ANTHROPIC_API_KEY', None)
    os.execvpe('bash', ['bash', '-lc', CMD], env)

# Çok geniş bir terminal: bağlantı satırlara bölünmesin
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 60, 4000, 0, 0))


def reader():
    while True:
        try:
            data = os.read(fd, 65536)
        except OSError:
            break
        if not data:
            break
        sys.stdout.buffer.write(data)
        sys.stdout.flush()
        raw.append(data.decode('utf-8', 'ignore'))
        text = ANSI.sub('', ''.join(raw))
        if not state['url']:
            m = URL_RE.search(text)
            if m:
                state['url'] = m.group(0)
        m = TOKEN_RE.search(text.replace('\r', '').replace('\n', ''))
        if m:
            state['token'] = m.group(0)
    state['done'] = True
    if not state['token']:
        tail = ANSI.sub('', ''.join(raw))[-600:]
        state['error'] = tail.strip() or 'Claude Code beklenmedik şekilde kapandı.'


threading.Thread(target=reader, daemon=True).start()

PAGE = """<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Claude anahtarı</title>
<style>
body{font:17px/1.5 system-ui,sans-serif;background:#14110d;color:#f4ebdd;margin:0;padding:20px;max-width:560px}
h1{font-size:22px}.step{background:#1f1a14;border:1px solid #3a3127;border-radius:14px;padding:16px;margin:14px 0}
.n{color:#e3b45a;font-weight:800}.btn{display:block;width:100%;box-sizing:border-box;text-align:center;background:#e3b45a;
color:#14110d;font-weight:800;padding:15px;border-radius:12px;border:0;font-size:17px;text-decoration:none;margin-top:10px}
input,textarea{width:100%;box-sizing:border-box;font-size:16px;padding:12px;border-radius:10px;border:1px solid #3a3127;background:#0d0a07;color:#fff}
textarea{height:110px;word-break:break-all}.mute{color:#b5a893;font-size:15px}.ok{color:#6cc28a;font-weight:700}.err{color:#e06c5a;white-space:pre-wrap}
</style></head><body>
<h1>Claude anahtarı</h1>
<div id="app" class="mute">Claude Code hazırlanıyor, 10-30 saniye sürebilir…</div>
<script>
let typed = '';
async function tick(){
  const s = await (await fetch('state')).json();
  const app = document.getElementById('app');
  if (s.token) {
    app.innerHTML = `<div class="step"><p class="ok">Anahtar hazır.</p>
      <textarea id="t" readonly>${s.token}</textarea>
      <button class="btn" onclick="copyTok()">Anahtarı kopyala</button>
      <p class="mute">Kopyalayıp telefonunuzun notlarına kaydedin. Kimseyle paylaşmayın. Sonra bu sayfayı kapatabilirsiniz.</p></div>`;
    return;
  }
  if (s.error) { app.innerHTML = `<div class="step err">Bir sorun oldu:\\n${s.error}</div><p class="mute">Terminalde tekrar <b>bash token.sh</b> yazıp deneyin.</p>`; return; }
  if (s.url && !document.getElementById('code')) {
    app.innerHTML = `<div class="step"><span class="n">1.</span> Aşağıdaki düğmeye basın, Claude Pro hesabınızla <b>Authorize</b> deyin.
      <a class="btn" href="${s.url}" target="_blank" rel="noopener">Claude ile giriş yap</a></div>
      <div class="step"><span class="n">2.</span> Claude'un gösterdiği <b>kodu</b> kopyalayın, bu sekmeye dönüp aşağıya yapıştırın.
      <input id="code" placeholder="Kodu buraya yapıştırın" autocomplete="off">
      <button class="btn" id="send" onclick="send()">Gönder</button><p id="msg" class="mute"></p></div>`;
  }
  setTimeout(tick, 1500);
}
async function send(){
  const code = document.getElementById('code').value.trim();
  if (!code) return;
  document.getElementById('send').disabled = true;
  document.getElementById('msg').textContent = 'Gönderildi, anahtar bekleniyor…';
  await fetch('code', {method:'POST', body: code});
}
function copyTok(){
  const t = document.getElementById('t'); t.select();
  (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).catch(()=>document.execCommand('copy'));
  event.target.textContent = 'Kopyalandı';
}
tick();
</script></body></html>"""


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, body, ctype):
        b = body.encode()
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path.startswith('/state'):
            s = {k: (html.escape(v) if isinstance(v, str) else v) for k, v in state.items()}
            self._send(json.dumps(s), 'application/json')
        else:
            self._send(PAGE, 'text/html; charset=utf-8')

    def do_POST(self):
        if self.path.startswith('/code'):
            code = self.rfile.read(int(self.headers.get('Content-Length', 0))).decode().strip()
            code = re.sub(r'\s+', '', code)
            if code:
                os.write(fd, code.encode())
                time.sleep(0.3)
                os.write(fd, b'\r')
                state['sent'] = True
        self._send('{"ok":true}', 'application/json')


server = ThreadingHTTPServer(('127.0.0.1', PORT), H)
threading.Thread(target=server.serve_forever, daemon=True).start()

print(f'\n>>> Tarayıcıda yardımcı sayfa açılıyor. Açılmazsa: alttaki "BAĞLANTI NOKTALARI / PORTS" sekmesinde {PORT} satırındaki küre simgesine dokunun.\n', flush=True)
browser = os.environ.get('BROWSER')
if browser:
    subprocess.Popen([browser, f'http://localhost:{PORT}'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

try:
    while not state['done']:
        time.sleep(0.5)
    if state['token']:
        print('\n>>> Anahtar hazır, tarayıcıdaki sayfadan kopyalayın. Sayfa 15 dakika açık kalır.', flush=True)
        time.sleep(900)
    else:
        time.sleep(30)  # hata sayfada görünsün
except KeyboardInterrupt:
    pass
