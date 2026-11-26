#!/usr/bin/env node
import { execFileSync } from 'node:child_process';

const CLOUD_FRONTEND = process.env.TACS_CLOUD_FRONTEND_URL || 'https://sol-not-found.netlify.app';
const CLOUD_BACKEND = process.env.TACS_CLOUD_BACKEND_URL || 'https://tacs-tp-2026-2c.onrender.com';
const LOCAL_BACKEND_PORT = process.env.BACKEND_PORT || '8080';

const DEFAULT_LOCAL_SERVICES = ['backend', 'clima-legacy'];

// En backend buscamos excepciones no manejadas o 5xx; en clima-legacy distinguimos fallas esperadas del binario
const BACKEND_ERROR_PATTERN =
  /\b(NullPointerException|IllegalStateException|Whitelabel Error Page|500 Internal Server Error|OutOfMemoryError|DataAccessResourceFailureException|MongoTimeoutException|ERROR\b.*(?:DispatcherServlet|StandardWrapperValve))\b/;

const args = process.argv.slice(2);
let mode = 'local';
let since = '5m';
let timeoutMs = 45000;
const services = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--cloud') {
    mode = 'cloud';
  } else if (args[i] === '--since' && args[i + 1]) {
    since = args[++i];
  } else if (args[i] === '--timeout' && args[i + 1]) {
    timeoutMs = Number(args[++i]) || 45000;
  } else if (!args[i].startsWith('-')) {
    services.push(args[i]);
  }
}

async function probeUrl(name, url, msTimeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), msTimeout);
  const start = Date.now();
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: 'manual' });
    const ms = Date.now() - start;
    const ok = res.status >= 200 && res.status < 400;
    const body = ok ? (await res.text()).slice(0, 140).replace(/\s+/g, ' ') : '';
    return { name, url, ok, status: res.status, ms, body };
  } catch (err) {
    const ms = Date.now() - start;
    return {
      name,
      url,
      ok: false,
      status: err.name === 'AbortError' ? 'TIMEOUT' : 'DOWN',
      ms,
      body: err.message || '',
    };
  } finally {
    clearTimeout(timer);
  }
}

if (mode === 'cloud') {
  console.log(`=== TACS Cloud Health Check (timeout ${timeoutMs}ms — tolera cold start Render Free) ===`);
  const targets = [
    { name: 'Frontend (Netlify)', url: `${CLOUD_FRONTEND}/` },
    { name: 'Backend /api/health', url: `${CLOUD_BACKEND}/api/health` },
  ];
  let allOk = true;
  for (const t of targets) {
    const r = await probeUrl(t.name, t.url, timeoutMs);
    if (!r.ok) allOk = false;
    const badge = r.ok ? 'OK  ' : 'FAIL';
    console.log(`[${badge}] ${r.name.padEnd(22)} -> ${String(r.status).padEnd(7)} (${r.ms}ms) ${r.url}`);
    if (r.name.includes('health') && r.body) {
      console.log(`       Body: ${r.body}`);
    }
  }
  process.exit(allOk ? 0 : 1);
}

const targetServices = services.length > 0 ? services : DEFAULT_LOCAL_SERVICES;
let hasIssues = false;

console.log(`=== TACS Local Flow Health Check (logs desde hace ${since}) ===`);

const health = await probeUrl('Backend /api/health', `http://localhost:${LOCAL_BACKEND_PORT}/api/health`, 4000);
console.log(
  `[${health.ok ? 'OK  ' : 'FAIL'}] ${health.name.padEnd(22)} -> ${String(health.status).padEnd(7)} (${health.ms}ms) ${health.url}`,
);
if (!health.ok) hasIssues = true;

for (const service of targetServices) {
  try {
    const output = execFileSync(
      'docker',
      ['compose', 'logs', '--since', since, '--no-color', service],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 10 * 1024 * 1024 },
    );

    if (service === 'clima-legacy') {
      const noSession = /no session found|ERROR: No se encontro una sesion OAuth/i.test(output);
      const restored = /session restored/i.test(output);
      if (noSession) {
        hasIssues = true;
        console.log(`[FAIL] ${service.padEnd(22)} -> Detectado fallo de sesión OAuth (revisar token.json).`);
      } else {
        console.log(
          `[OK  ] ${service.padEnd(22)} -> Sin errores de sesión OAuth${restored ? ' (session restored visto en ventana)' : ''}.`,
        );
      }
      continue;
    }

    const lines = output
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0 && BACKEND_ERROR_PATTERN.test(line));

    if (lines.length === 0) {
      console.log(`[OK  ] ${service.padEnd(22)} -> 0 errores críticos / excepciones no manejadas`);
    } else {
      hasIssues = true;
      console.log(`[WARN] ${service.padEnd(22)} -> ${lines.length} línea(s) sospechosa(s):`);
      for (const sample of lines.slice(0, 5)) {
        console.log(`       ${sample.slice(0, 180)}`);
      }
      if (lines.length > 5) {
        console.log(`       ... (${lines.length - 5} línea(s) más)`);
      }
    }
  } catch (err) {
    const msg = (err.stderr || err.message || '').toString().trim().split(/\r?\n/)[0];
    console.log(`[SKIP] ${service.padEnd(22)} -> No se pudo leer logs (${msg})`);
  }
}

process.exit(hasIssues ? 1 : 0);
