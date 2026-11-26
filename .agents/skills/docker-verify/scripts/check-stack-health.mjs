#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createConnection } from 'node:net';

const backendPort = process.env.BACKEND_PORT || '8080';
const timeoutMs = Number(process.argv[2] || 3000);

const HTTP_ENDPOINTS = [
  { name: 'frontend (Nginx)', url: 'http://localhost:80/' },
  { name: 'backend (/api/health)', url: `http://localhost:${backendPort}/api/health` },
  { name: 'otel-collector (/metrics)', url: 'http://localhost:8889/metrics' },
  { name: 'jaeger UI', url: 'http://localhost:16686/' },
  { name: 'prometheus (/-/ready)', url: 'http://localhost:9090/-/ready' },
  { name: 'grafana (/api/health)', url: 'http://localhost:3000/api/health' },
];

function probeTcp(name, host, port) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = createConnection({ host, port });
    let settled = false;
    const finish = (ok, status) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ name, url: `tcp://${host}:${port}`, ok, status, ms: Date.now() - start });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true, 'OPEN'));
    socket.once('timeout', () => finish(false, 'TIMEOUT'));
    socket.once('error', () => finish(false, 'DOWN'));
  });
}

async function probeHttp(target) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(target.url, { signal: controller.signal, redirect: 'manual' });
    const ms = Date.now() - start;
    const ok = res.status >= 200 && res.status < 400;
    return { ...target, ok, status: res.status, ms };
  } catch (err) {
    const ms = Date.now() - start;
    return { ...target, ok: false, status: err.name === 'AbortError' ? 'TIMEOUT' : 'DOWN', ms };
  } finally {
    clearTimeout(timer);
  }
}

function probeClimaLegacyContainer() {
  const start = Date.now();
  try {
    const psOut = execFileSync(
      'docker',
      ['compose', 'ps', '--format', '{{.Service}}|{{.State}}|{{.Health}}|{{.Publishers}}', 'clima-legacy'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();
    const ms = Date.now() - start;
    if (!psOut) {
      return {
        name: 'clima-legacy (privado)',
        url: 'internal://clima-legacy:9978',
        ok: false,
        status: 'STOPPED',
        ms,
      };
    }
    const [, state = '', health = '', publishers = ''] = psOut.split('|');
    const hasPublishedHostPort = /->/.test(publishers);
    const logs = execFileSync('docker', ['compose', 'logs', '--tail=40', '--no-color', 'clima-legacy'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const sessionOk = /session restored|Sesion cargada/i.test(logs) && !/no session found/i.test(logs);
    const running = state.toLowerCase() === 'running';
    const ok = running && !hasPublishedHostPort && sessionOk;
    let status = health || state.toUpperCase();
    if (hasPublishedHostPort) status = 'EXPOSED!';
    else if (!sessionOk) status = 'NO_AUTH';
    return { name: 'clima-legacy (privado)', url: 'internal://clima-legacy:9978', ok, status, ms };
  } catch {
    return {
      name: 'clima-legacy (privado)',
      url: 'internal://clima-legacy:9978',
      ok: false,
      status: 'NO_DOCKER',
      ms: Date.now() - start,
    };
  }
}

const results = [
  await probeTcp('mongodb', '127.0.0.1', 27017),
  probeClimaLegacyContainer(),
  ...(await Promise.all(HTTP_ENDPOINTS.map(probeHttp))),
];

let healthy = 0;
console.log('=== TACS Stack Health Check (8 servicios) ===');
for (const r of results) {
  if (r.ok) healthy++;
  const badge = r.ok ? 'OK  ' : 'FAIL';
  console.log(`[${badge}] ${r.name.padEnd(26)} -> ${String(r.status).padEnd(9)} (${r.ms}ms) ${r.url}`);
}
console.log(`\nResumen: ${healthy}/${results.length} servicios respondiendo correctamente.`);
process.exit(healthy === results.length ? 0 : 1);
