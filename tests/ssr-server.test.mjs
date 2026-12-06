import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const serverFile = 'dist/floriangubler.ch/server/server.mjs';

async function unusedPort() {
  if (process.env.SSR_TEST_PORT) return Number(process.env.SSR_TEST_PORT);
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function startServer(port, environment = {}) {
  const env = { ...process.env, PORT: String(port), ...environment };
  if (!Object.hasOwn(environment, 'TLS_CERT_DIR')) {
    delete env.TLS_CERT_DIR;
  }
  const child = spawn(process.execPath, [serverFile], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (data) => output += data);
  child.stderr.on('data', (data) => output += data);
  return { child, output: () => output };
}

async function stopServer(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  await exited;
}

async function waitFor(predicate, message) {
  const end = Date.now() + 10_000;
  while (Date.now() < end) {
    if (await predicate()) return;
    await delay(50);
  }
  throw new Error(message);
}

function request(port, secure = false, options = {}) {
  return new Promise((resolve, reject) => {
    const client = secure ? https : http;
    const req = client.get({
      hostname: '127.0.0.1',
      port,
      path: options.path ?? '/',
      headers: options.host ? { host: options.host } : {},
      agent: false,
      rejectUnauthorized: false,
    }, (response) => {
      const fingerprint = secure ? response.socket.getPeerCertificate().fingerprint256 : undefined;
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => body += chunk);
      response.on('end', () => resolve({ status: response.statusCode, fingerprint, body }));
    });
    req.on('error', reject);
  });
}

async function waitForServer(port, secure, server) {
  let result;
  await waitFor(async () => {
    if (server.child.exitCode !== null) {
      throw new Error(`Server exited: ${server.output()}`);
    }
    try {
      result = await request(port, secure);
      return true;
    } catch {
      return false;
    }
  }, `Server did not start: ${server.output()}`);
  return result;
}

function createCertificate(directory, name) {
  const cert = join(directory, `${name}.crt`);
  const key = join(directory, `${name}.key`);
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', key, '-out', cert, '-days', '1',
    '-subj', `/CN=${name}`,
  ], { stdio: 'ignore' });
  return { cert, key };
}

function updateSecret(secret, name, cert, key) {
  const revision = join(secret, name);
  mkdirSync(revision);
  copyFileSync(cert, join(revision, 'tls.crt'));
  copyFileSync(key, join(revision, 'tls.key'));
  symlinkSync(name, join(secret, '..data-next'));
  renameSync(join(secret, '..data-next'), join(secret, '..data'));
}

test('SSR supports local HTTP and fails startup for missing TLS files', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'angular-ssr-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const port = await unusedPort();
  const server = startServer(port);
  t.after(() => stopServer(server.child));
  const home = await waitForServer(port, false, server);
  assert.equal(home.status, 200);
  assert.match(home.body, /<h1[^>]*>Florian Gubler<\/h1>/);
  assert.match(home.body, /href="\/flowers"/);
  const flowers = await request(port, false, { path: '/flowers' });
  assert.equal(flowers.status, 200);
  assert.match(flowers.body, /A colorful bouquet of braille flowers moving in a breeze, with a butterfly nearby/);
  assert.match(flowers.body, /class="flower-art"/);
  assert.match(flowers.body, /class="foliage-art"/);
  assert.doesNotMatch(flowers.body, /class="leaf-art/);
  assert.equal((flowers.body.match(/class="bloom-art(?: bloom-second)?"/g) ?? []).length, 2);
  assert.match(flowers.body, /class="wildflower-art"/);
  assert.match(flowers.body, /⢀⣄⡀/);
  assert.match(flowers.body, /aria-label="Back home"/);
  assert.match(flowers.body, /href="\/"/);
  assert.doesNotMatch(flowers.body, /<canvas/);
  assert.match(home.body, /<title>Florian Gubler<\/title>/);
  assert.match(home.body, /<meta property="og:title" content="Florian Gubler"/);
  assert.match(home.body, /<link rel="icon" type="image\/svg\+xml" href="favicon\.svg"/);
  const favicon = await request(port, false, { path: '/favicon.svg' });
  assert.equal(favicon.status, 200);
  assert.match(favicon.body, />FG<\/text>/);
  const scriptPath = home.body.match(/<script[^>]+src="([^"]+\.js)"/)?.[1];
  assert.ok(scriptPath, 'The rendered page must reference a JavaScript bundle');
  const script = await request(port, false, { path: `/${scriptPath.replace(/^\//, '')}` });
  assert.equal(script.status, 200);
  assert.ok(script.body.length > 0);
  assert.equal((await request(port, false, { host: 'floriangubler.ch' })).status, 200);
  assert.equal((await request(port, false, { host: 'floriangubler-ch-service.apps.svc.cluster.local' })).status, 200);
  assert.equal((await request(port, false, { host: 'untrusted.example' })).status, 400);
  await stopServer(server.child);

  const invalidServer = startServer(await unusedPort(), { TLS_CERT_DIR: directory });
  t.after(() => stopServer(invalidServer.child));
  const exitCode = await new Promise((resolve) => invalidServer.child.once('exit', resolve));
  assert.notEqual(exitCode, 0);
  assert.match(invalidServer.output(), /tls\.crt/);
});

test('HTTPS rotates certificates and retains the valid certificate on reload failure', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'angular-ssr-tls-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const first = createCertificate(directory, 'first');
  const second = createCertificate(directory, 'second');
  const secret = join(directory, 'secret');
  mkdirSync(secret);
  symlinkSync('..data/tls.crt', join(secret, 'tls.crt'));
  symlinkSync('..data/tls.key', join(secret, 'tls.key'));
  updateSecret(secret, '..first', first.cert, first.key);

  const port = await unusedPort();
  const server = startServer(port, { TLS_CERT_DIR: secret, TLS_RELOAD_INTERVAL_MS: '100' });
  t.after(() => stopServer(server.child));
  const initial = await waitForServer(port, true, server);
  assert.equal(initial.status, 200);
  assert.ok(initial.fingerprint);

  updateSecret(secret, '..invalid', second.cert, first.key);
  await waitFor(() => server.output().includes('Failed to reload TLS certificate'), 'Invalid update was not logged');
  assert.equal((await request(port, true)).fingerprint, initial.fingerprint);

  const invalidServer = startServer(await unusedPort(), { TLS_CERT_DIR: secret });
  t.after(() => stopServer(invalidServer.child));
  const exitCode = await new Promise((resolve) => invalidServer.child.once('exit', resolve));
  assert.notEqual(exitCode, 0);
  assert.match(invalidServer.output(), /key values mismatch/i);

  updateSecret(secret, '..second', second.cert, second.key);
  let rotated;
  await waitFor(async () => {
    rotated = await request(port, true);
    return rotated.fingerprint !== initial.fingerprint;
  }, 'Certificate was not reloaded');
  assert.equal(rotated.status, 200);
  assert.match(server.output(), /TLS certificate reloaded/);
});
