import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PROJECT_AREAS = ['backend', 'frontend'];

export async function readStdinJson() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function writeJson(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

export function getWorkspaceRoot(payload) {
  if (Array.isArray(payload.workspacePaths) && payload.workspacePaths.length > 0) {
    return payload.workspacePaths[0];
  }
  if (typeof payload.cwd === 'string' && payload.cwd.length > 0) {
    return payload.cwd;
  }
  return path.resolve(process.cwd(), '..');
}

export function getStateFilePath(conversationId) {
  const safeId = String(conversationId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(os.tmpdir(), `tacs-harness-${safeId}.json`);
}

export function readSessionState(conversationId) {
  const filePath = getStateFilePath(conversationId);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // Ignore corrupt state and start fresh
  }
  return {
    dirtyAreas: [],
    pendingWarnings: [],
    lastCodeEditAt: 0,
    lastVerifiedAt: 0,
  };
}

export function writeSessionState(conversationId, state) {
  const filePath = getStateFilePath(conversationId);
  try {
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-fatal: never break agent loop on temp write issues
  }
}

export function extractTargetPath(args) {
  if (!args || typeof args !== 'object') return '';
  return (
    args.Path ||
    args.TargetFile ||
    args.AbsolutePath ||
    args.filePath ||
    args.path ||
    ''
  );
}

export function extractWrittenContent(args) {
  if (!args || typeof args !== 'object') return '';
  const parts = [];
  if (typeof args.Content === 'string') parts.push(args.Content);
  if (typeof args.Replacement === 'string') parts.push(args.Replacement);
  if (typeof args.CodeContent === 'string') parts.push(args.CodeContent);
  if (typeof args.ReplacementContent === 'string') parts.push(args.ReplacementContent);
  if (Array.isArray(args.ReplacementChunks)) {
    for (const chunk of args.ReplacementChunks) {
      if (chunk && typeof chunk.ReplacementContent === 'string') {
        parts.push(chunk.ReplacementContent);
      }
    }
  }
  return parts.join('\n');
}

export function extractCommandLine(args) {
  if (!args || typeof args !== 'object') return '';
  return args.CommandLine || args.commandLine || args.command || '';
}

export function detectAreaFromPath(filePath, workspaceRoot) {
  if (!filePath) return null;
  const rel = path.relative(workspaceRoot, filePath).replace(/\\/g, '/');
  if (rel.startsWith('..')) return null;
  const firstSegment = rel.split('/')[0];
  return PROJECT_AREAS.includes(firstSegment) ? firstSegment : null;
}
