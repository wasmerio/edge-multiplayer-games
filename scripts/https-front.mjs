// Puts https in front of a local dev server, for a phone or a second laptop on the same network:
//   node scripts/https-front.mjs <port of the dev server> [port to listen on]
// Browsers give a page its microphone and camera only on https or on localhost. The certificate is
// self-signed: the browser warns once, and "proceed" is the way in. It is for development only.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';

const addresses = () => Object.values(os.networkInterfaces()).flat().filter((each) => each && each.family === 'IPv4' && !each.internal).map((each) => each.address);

// One certificate per set of addresses, kept in the temp directory: never in the repository.
function certificate(ips) {
  const dir = path.join(os.tmpdir(), 'edge-multiplayer-games-dev-cert');
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  const names = path.join(dir, 'names.txt');
  const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => `IP:${ip}`)].join(',');
  if (!fs.existsSync(cert) || !fs.existsSync(key) || !fs.existsSync(names) || fs.readFileSync(names, 'utf8') !== san) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const made = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30', '-subj', '/CN=local dev', '-addext', `subjectAltName=${san}`, '-keyout', key, '-out', cert], { stdio: ['ignore', 'ignore', 'pipe'] });
    if (made.status !== 0) throw new Error(`openssl could not make a certificate: ${made.stderr?.toString().trim() || made.error?.message}`);
    fs.chmodSync(key, 0o600);
    fs.writeFileSync(names, san);
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

// Ends TLS and passes the bytes on, so pages and the signaling WebSocket both go through.
export function front(target, port = target + 1) {
  const ips = addresses();
  const server = tls.createServer(certificate(ips), (socket) => {
    const upstream = net.connect(target, '127.0.0.1');
    socket.pipe(upstream).pipe(socket);
    const end = () => { socket.destroy(); upstream.destroy(); };
    socket.on('error', end);
    upstream.on('error', end);
  });
  server.on('tlsClientError', () => {});
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => resolve({ server, urls: ips.map((ip) => `https://${ip}:${port}`) }));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [target, port] = process.argv.slice(2).map(Number);
  if (!target) {
    console.log('usage: node scripts/https-front.mjs <port of the dev server> [port to listen on]');
    process.exit(1);
  }
  front(target, port || target + 1).then(({ urls }) => {
    console.log(`https in front of http://localhost:${target}:\n${urls.map((url) => `  ${url}`).join('\n')}\nThe certificate is self-signed: accept the browser's warning once.`);
  }, (error) => { console.error(error.message); process.exit(1); });
}
