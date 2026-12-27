// LOCAL TEST ONLY: captures auth e-mails so tests can follow verification and reset links.
import net from 'node:net';
import fs from 'node:fs';
const OUT = process.env.MAIL_DIR || '/tmp/stack/mail';
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
let n = 0;
net.createServer((s) => {
  let buf = '', data = false, to = '';
  s.write('220 sink\r\n');
  s.on('data', (d) => {
    buf += d.toString();
    if (data) {
      const end = buf.indexOf('\r\n.\r\n');
      if (end >= 0) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/${Date.now()}-${n++}.eml`, `X-To: ${to}\n` + buf.slice(0, end)); buf = ''; data = false; s.write('250 ok\r\n'); }
      return;
    }
    let i;
    while (!data && (i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      const cmd = line.slice(0, 4).toUpperCase();
      if (cmd === 'DATA') { data = true; s.write('354 go\r\n'); }
      else if (cmd === 'QUIT') { s.end('221 bye\r\n'); }
      else { if (cmd === 'RCPT') to = line.replace(/.*<(.*)>.*/, '$1'); s.write('250 ok\r\n'); }
    }
  });
  s.on('error', () => {});
}).listen(2525, '127.0.0.1');
