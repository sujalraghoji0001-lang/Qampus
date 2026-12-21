import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface HostProfileRecord {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
  provider: 'google';
  firstSeenAt: string;
  lastSignInAt: string;
  lastSeenAt: string;
  signInCount: number;
}

export interface HostAuditLogEntry {
  id: string;
  hostId: string;
  hostEmail: string | null;
  action:
    | 'HOST_SIGN_IN'
    | 'HOST_SIGN_OUT'
    | 'ARENA_CREATED'
    | 'ARENA_UPDATED'
    | 'ARENA_CONTROL'
    | 'INTEGRITY_ALERT'
    | 'FORM_CREATED'
    | 'FORM_UPDATED'
    | 'POLL_CREATED'
    | 'POLL_UPDATED';
  resourceType?: 'ARENA' | 'FORM' | 'POLL' | 'SESSION';
  resourceCode?: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
  occurredAt: string;
}

/**
 * Resolves the server-root directory for host profiles and audit logs.
 * Always kept outside `apps/web/public` and the Next.js static web root.
 * Override in production with `HOST_LOGS_ROOT_DIR` (e.g., `/var/lib/qampus/host-root`).
 * When routing host logs/info to a dedicated subdomain, set `HOST_LOGS_SUBDOMAIN_URL`.
 */
export function getHostLogsRootDir(): string {
  const configured = process.env.HOST_LOGS_ROOT_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  const cwd = process.cwd();
  // Default to a sibling `server-root/host-data` directory outside `apps/web`.
  if (path.basename(cwd) === 'web' && path.basename(path.dirname(cwd)) === 'apps') {
    return path.resolve(cwd, '..', '..', 'server-root', 'host-data');
  }
  return path.resolve(cwd, 'server-root', 'host-data');
}

export function getHostLogsSubdomainUrl(): string | null {
  const raw = process.env.HOST_LOGS_SUBDOMAIN_URL?.trim();
  return raw ? raw.replace(/\/+$/, '') : null;
}

function getHostsFilePath(): string {
  return path.join(getHostLogsRootDir(), 'hosts.json');
}

function getAuditLogFilePath(): string {
  return path.join(getHostLogsRootDir(), 'host-audit.jsonl');
}

function ensureRootDir(): string {
  const dir = getHostLogsRootDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function readHostProfilesMap(): Record<string, HostProfileRecord> {
  try {
    const file = getHostsFilePath();
    if (!fs.existsSync(file)) return {};
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, HostProfileRecord>;
    }
  } catch (err) {
    console.error('[host-logs] Failed to read hosts.json:', err);
  }
  return {};
}

function writeHostProfilesMap(map: Record<string, HostProfileRecord>) {
  try {
    ensureRootDir();
    const target = getHostsFilePath();
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(map, null, 2), 'utf8');
    fs.renameSync(tmp, target);
  } catch (err) {
    console.error('[host-logs] Failed to write hosts.json:', err);
  }
}

export function upsertHostProfile(input: {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
  isSignIn?: boolean;
}): HostProfileRecord {
  const now = new Date().toISOString();
  const map = readHostProfilesMap();
  const prev = map[input.id];

  const record: HostProfileRecord = prev
    ? {
        ...prev,
        email: input.email ?? prev.email,
        name: input.name ?? prev.name,
        image: input.image ?? prev.image,
        lastSeenAt: now,
        lastSignInAt: input.isSignIn ? now : prev.lastSignInAt,
        signInCount: input.isSignIn ? prev.signInCount + 1 : prev.signInCount,
      }
    : {
        id: input.id,
        email: input.email,
        name: input.name,
        image: input.image,
        provider: 'google',
        firstSeenAt: now,
        lastSignInAt: now,
        lastSeenAt: now,
        signInCount: 1,
      };

  map[input.id] = record;
  writeHostProfilesMap(map);

  if (!prev || input.isSignIn) {
    appendHostAuditLog({
      hostId: record.id,
      hostEmail: record.email,
      action: 'HOST_SIGN_IN',
      resourceType: 'SESSION',
      summary: `Host signed in via Google (${record.email ?? record.id})`,
    });
  }

  return record;
}

export function getHostProfile(hostId: string): HostProfileRecord | null {
  const map = readHostProfilesMap();
  return map[hostId] ?? null;
}

/**
 * Redacts sensitive keys before writing anything to the server-root audit log.
 */
function sanitizeMetadata(
  meta?: Record<string, string | number | boolean | null>
): Record<string, string | number | boolean | null> | undefined {
  if (!meta) return undefined;
  const blocked = /secret|token|password|cookie|authorization|key/i;
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (blocked.test(k)) continue;
    clean[k] = v;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export function appendHostAuditLog(input: Omit<HostAuditLogEntry, 'id' | 'occurredAt'>): HostAuditLogEntry {
  const entry: HostAuditLogEntry = {
    id: crypto.randomUUID(),
    hostId: input.hostId,
    hostEmail: input.hostEmail,
    action: input.action,
    resourceType: input.resourceType,
    resourceCode: input.resourceCode,
    summary: input.summary,
    metadata: sanitizeMetadata(input.metadata),
    occurredAt: new Date().toISOString(),
  };

  try {
    ensureRootDir();
    fs.appendFileSync(getAuditLogFilePath(), `${JSON.stringify(entry)}\n`, 'utf8');
  } catch (err) {
    console.error('[host-logs] Failed to append host-audit.jsonl:', err);
  }

  // Optional forwarding hook when a dedicated host-logs subdomain endpoint is configured.
  const subdomainUrl = getHostLogsSubdomainUrl();
  const ingestToken = process.env.HOST_LOGS_INGEST_TOKEN?.trim();
  if (subdomainUrl && ingestToken) {
    fetch(`${subdomainUrl}/api/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ingestToken}`,
      },
      body: JSON.stringify(entry),
    }).catch(() => {
      // Non-blocking best-effort mirror; local server-root log remains primary.
    });
  }

  return entry;
}

export function readHostAuditLogs(hostId: string, limit = 100): HostAuditLogEntry[] {
  try {
    const file = getAuditLogFilePath();
    if (!fs.existsSync(file)) return [];
    const lines = fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);
    const entries: HostAuditLogEntry[] = [];
    for (let i = lines.length - 1; i >= 0 && entries.length < limit; i--) {
      try {
        const parsed = JSON.parse(lines[i]!) as HostAuditLogEntry;
        if (parsed.hostId === hostId) {
          entries.push(parsed);
        }
      } catch {
        // skip malformed line
      }
    }
    return entries;
  } catch (err) {
    console.error('[host-logs] Failed to read host-audit.jsonl:', err);
    return [];
  }
}
