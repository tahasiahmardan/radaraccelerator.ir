import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Security audit 8.1a: every route declares who may call it. A route is either @Public(), guarded by
 * @RequireCapability (on the method or the class), or on the short list below of routes that only
 * ever touch the signed-in user's own data (the global session guard still requires a session).
 */
const SELF_ONLY = new Set([
  'access/me.controller.ts#me',
  'access/me.controller.ts#navigation',
  'access/me.controller.ts#preferences',
  'identity/auth.controller.ts#logout',
  'identity/auth.controller.ts#passwordStatus',
  'identity/auth.controller.ts#changeAdminMfa',
  'identity/auth.controller.ts#requestSetupCode',
  'identity/auth.controller.ts#verifySetupCode',
  'identity/auth.controller.ts#setPassword',
  'notifications/notifications.controller.ts#page',
  'notifications/notifications.controller.ts#summary',
  'notifications/notifications.controller.ts#readAll',
  'notifications/notifications.controller.ts#read',
]);

const MODULES = path.join(import.meta.dirname, '../src/modules');

function controllers(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return controllers(p);
    return p.endsWith('.controller.ts') ? [p] : [];
  });
}

const GUARD = /@(RequireCapability|Public)\(/;
const ROUTE = /@(Get|Post|Put|Patch|Delete)\(/;

function unguarded(file: string): string[] {
  const src = readFileSync(file, 'utf8');
  const out: string[] = [];
  // Each class with the decorators written right above it, up to the next class.
  const classes = [...src.matchAll(/((?:@\w+\((?:[^()]|\([^()]*\))*\)\s*)*)export class /g)];
  classes.forEach((c, i) => {
    const classGuarded = GUARD.test(c[1] ?? '');
    const body = src.slice(c.index! + c[0].length, classes[i + 1]?.index ?? src.length);
    const methods = /((?:\s*@\w+\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+)\s*(?:async\s+)?(\w+)\(/g;
    for (const m of body.matchAll(methods)) {
      const decorators = m[1]!;
      if (!ROUTE.test(decorators) || classGuarded || GUARD.test(decorators)) continue;
      out.push(`${path.relative(MODULES, file).split(path.sep).join('/')}#${m[2]}`);
    }
  });
  return out;
}

describe('route access declarations (8.1a)', () => {
  it('every route is public, capability-guarded or limited to the signed-in user', () => {
    const found = controllers(MODULES).flatMap(unguarded);
    expect(found.filter((r) => !SELF_ONLY.has(r))).toEqual([]);
    // The allow-list must not go stale either.
    expect([...SELF_ONLY].filter((r) => !found.includes(r))).toEqual([]);
  });
});
