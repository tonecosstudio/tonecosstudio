/**
 * RLS Security Tests — PROVA REAL (convertida em 2026-12-15, frente SITE-RLS-SUITE-REAL)
 *
 * Antes desta conversão, cada teste definia o objeto `policy` como literal
 * dentro do próprio teste e afirmava substrings dele mesmo: a suíte não lia
 * as migrations, não importava nada do repo e passaria idêntica com as
 * policies reais apagadas (diagnóstico: SITE-RLS-PROVA-2026-12-15.md).
 *
 * Agora a suíte lê os arquivos REAIS de `supabase/migrations/*.sql`, aplica
 * os eventos em ordem de stream (CREATE/DROP/ALTER POLICY, ENABLE/DISABLE
 * RLS, GRANT/REVOKE — inclusive statements multi-tabela —, CREATE/DROP
 * TABLE, CREATE TYPE / ADD VALUE de enums) e afirma sobre o ESTADO FINAL
 * resultante: policies vigentes, grants vigentes, checks, enums e corpos
 * das RPCs. Os 21 cenários antigos viraram a LISTA DE EXIGÊNCIAS; cada um é
 * afirmado contra o mecanismo real vigente:
 *
 * - Onde a propriedade de segurança se sustenta em forma real (mesmo que
 *   mais forte ou por outro caminho — RPC no lugar de policy, view no
 *   lugar de policy pública), o teste afirma a forma real e o comentário
 *   do cenário registra a mudança de forma.
 * - Onde a exigência NÃO se sustenta em forma nenhuma, o teste usa
 *   `it.fails` nomeando o achado (F-xx): a exigência continua visível e o
 *   teste só "passa" enquanto o gap existir — se o gap for corrigido, ele
 *   fica vermelho e força a revisão. NENHUMA exigência foi enfraquecida em
 *   silêncio. Achados: ver SITE-RLS-SUITE-REAL-2026-12-15.md.
 *
 * Achados nomeados:
 * - F-01 (divergência de forma, sem buraco): a leitura pública de cycles
 *   não é mais uma policy pública na tabela — migrou para a view
 *   `public_cycles` (migration 20260623050526) e o grant direto de anon na
 *   tabela foi revogado na reconciliação (20261114155000).
 * - F-02: não existe operação de cliente para "selecionar o personagem do
 *   bônus enquanto pending" — bonus_pieces não tem coluna de personagem no
 *   schema final e só há RPCs admin_* de bônus. A proteção (ninguém altera
 *   bônus direto) se sustenta; a permissão, não.
 * - F-03: `plan_type` não tem constraint nenhuma no banco (coluna text
 *   livre; planos vivem em subscription_plans via plan_id) e a lista
 *   canônica do app (src/config/constants.ts) é mais ampla que
 *   {trimestral, semestral}.
 * - F-04: 'closed' NÃO é valor do enum cycle_status. Valores reais:
 *   sales, production, shipping, completed, cancelled + open, active
 *   (adicionados pela migration 20260525080000). Os terminais são
 *   'completed'/'cancelled'.
 *
 * Mecanismo de admin real do repo (os literais antigos
 * `auth.jwt() ->> 'role' = 'admin'` não são o mecanismo vigente):
 * private_api.is_current_admin() nas policies finais,
 * public.has_role(auth.uid(), 'admin') em policies intermediárias e
 * public.assert_admin_access() nas RPCs administrativas.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Motor de linhagem: aplica as migrations em ordem e produz o estado final.
// ---------------------------------------------------------------------------

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, '..', '..', '..', '..', '..', 'supabase', 'migrations');
const migrationFiles = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const rawSql = migrationFiles
  .map((f) => readFileSync(path.join(migrationsDir, f), 'utf8'))
  .join('\n');

interface Policy {
  name: string;
  cmd: string; // all | select | insert | update | delete
  roles: string[]; // vazio = default do Postgres (PUBLIC)
  using: string | null;
  check: string | null;
}

const policies = new Map<string, Map<string, Policy>>();
const grants = new Map<string, Map<string, Set<string>>>();
const rlsEnabled = new Map<string, boolean>();
const createBlock = new Map<string, string>();
const enumValues = new Map<string, Set<string>>();

const ALL_PRIVS = ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'];

function stripDollarQuoted(s: string): string {
  return s.replace(/\$[a-zA-Z_0-9]*\$[\s\S]*?\$[a-zA-Z_0-9]*\$/g, " '' ");
}
function stripComments(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}
function balanced(text: string, openIdx: number): { inner: string; end: number } {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return { inner: text.slice(openIdx + 1, i), end: i };
    }
  }
  return { inner: text.slice(openIdx + 1), end: text.length };
}
function literals(list: string): string[] {
  const out: string[] = [];
  const re = /'([^']*)'/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(list))) out.push(m[1].toLowerCase());
  return out;
}

interface Ev {
  idx: number;
  kind: string;
  m: RegExpExecArray;
  fileText: string;
}

function collectEvents(text: string): Ev[] {
  const evs: Ev[] = [];
  const push = (kind: string, re: RegExp) => {
    let m: RegExpExecArray | null;
    re.lastIndex = 0;
    while ((m = re.exec(text))) evs.push({ idx: m.index, kind, m, fileText: text });
  };
  push('createPolicy', /create\s+policy\s+(?:if\s+not\s+exists\s+)?"?([\w]+)"?\s+on\s+(?:public\.)?"?([\w]+)"?/gi);
  push('dropPolicy', /drop\s+policy\s+(?:if\s+exists\s+)?"?([\w]+)"?\s+on\s+(?:public\.)?"?([\w]+)"?/gi);
  push('alterPolicy', /alter\s+policy\s+"?([\w]+)"?\s+on\s+(?:public\.)?"?([\w]+)"?/gi);
  push('rls', /alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?"?([\w]+)"?\s+(enable|disable)\s+row\s+level\s+security/gi);
  push('grant', /(grant|revoke)\s+([^;]*?)\s+on\s+(table\s+)?([a-zA-Z0-9_.,\s"]+?)\s+(to|from)\s+([^;]+?);/gi);
  push('createTable', /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([\w]+)"?\s*\(/gi);
  push('dropTable', /drop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?"?([\w]+)"?/gi);
  push('createType', /create\s+type\s+(?:public\.)?"?([\w]+)"?\s+as\s+enum\s*\(/gi);
  push('addValue', /alter\s+type\s+(?:public\.)?"?([\w]+)"?\s+add\s+value\s+(?:if\s+not\s+exists\s+)?'([^']+)'/gi);
  return evs.sort((a, b) => a.idx - b.idx);
}

function parsePolicyTail(tail: string): Omit<Policy, 'name'> {
  const cmdM = /for\s+(all|select|insert|update|delete)/i.exec(tail);
  const cmd = cmdM ? cmdM[1].toLowerCase() : 'all';
  let roles: string[] = [];
  const toM = /\bto\s+([\s\S]*?)(?=\s+using\b|\s+with\s+check\b|$)/i.exec(tail);
  if (toM) {
    roles = toM[1]
      .split(',')
      .map((r) => r.replace(/["()]/g, '').trim().toLowerCase())
      .filter(Boolean);
  }
  let using: string | null = null;
  let check: string | null = null;
  const uM = /\busing\s*\(/i.exec(tail);
  if (uM) using = balanced(tail, uM.index + uM[0].length - 1).inner;
  const cM = /\bwith\s+check\s*\(/i.exec(tail);
  if (cM) check = balanced(tail, cM.index + cM[0].length - 1).inner;
  return { cmd, roles, using, check };
}

function applyGrant(ev: Ev) {
  const verb = ev.m[1].toLowerCase();
  const preRaw = ev.m[2];
  const firstWord = ev.m[4].trim().split(/[\s,]+/)[0].toLowerCase();
  if (['function', 'procedure', 'sequence', 'database', 'schema', 'type', 'domain', 'language', 'all'].includes(firstWord)) return;
  const isGrant = verb === 'grant';
  const pre = preRaw.replace(/grant\s+option\s+for/gi, ' ').replace(/\([^)]*\)/g, ' ');
  let privs = pre
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (privs.some((p) => p === 'all' || p === 'all privileges')) privs = [...ALL_PRIVS];
  privs = privs.filter((p) => [...ALL_PRIVS, 'execute', 'usage', 'create', 'connect', 'temporary', 'temp'].includes(p));
  if (privs.length === 0) return;
  const tables = ev.m[4]
    .split(',')
    .map((t) => t.replace(/["\s]/g, '').replace(/^public\./i, '').toLowerCase())
    .filter(Boolean);
  const roles = ev.m[6]
    .split(',')
    .map((r) => r.replace(/["\s]/g, '').toLowerCase())
    .filter(Boolean);
  for (const table of tables) {
    if (!grants.has(table)) grants.set(table, new Map());
    const byRole = grants.get(table)!;
    for (const role of roles) {
      if (!byRole.has(role)) byRole.set(role, new Set());
      const set = byRole.get(role)!;
      for (const p of privs) {
        if (isGrant) set.add(p);
        else set.delete(p);
      }
    }
  }
}

function buildState() {
  for (const file of migrationFiles) {
    const text = stripComments(stripDollarQuoted(readFileSync(path.join(migrationsDir, file), 'utf8')));
    const evs = collectEvents(text);
    for (const ev of evs) {
      const m = ev.m;
      switch (ev.kind) {
        case 'createPolicy': {
          const name = m[1].toLowerCase();
          const table = m[2].toLowerCase();
          const tail = text.slice(m.index + m[0].length, text.indexOf(';', m.index + m[0].length));
          if (!policies.has(table)) policies.set(table, new Map());
          policies.get(table)!.set(name, { name, ...parsePolicyTail(tail) });
          break;
        }
        case 'dropPolicy': {
          policies.get(m[2].toLowerCase())?.delete(m[1].toLowerCase());
          break;
        }
        case 'alterPolicy': {
          const p = policies.get(m[2].toLowerCase())?.get(m[1].toLowerCase());
          if (p) {
            const tail = text.slice(m.index + m[0].length, text.indexOf(';', m.index + m[0].length));
            const parsed = parsePolicyTail(tail);
            if (parsed.using !== null) p.using = parsed.using;
            if (parsed.check !== null) p.check = parsed.check;
          }
          break;
        }
        case 'rls': {
          rlsEnabled.set(m[1].toLowerCase(), m[2].toLowerCase() === 'enable');
          break;
        }
        case 'grant': {
          applyGrant(ev);
          break;
        }
        case 'createTable': {
          const table = m[1].toLowerCase();
          const openIdx = m.index + m[0].length - 1;
          createBlock.set(table, balanced(text, openIdx).inner);
          break;
        }
        case 'dropTable': {
          const table = m[1].toLowerCase();
          policies.delete(table);
          grants.delete(table);
          rlsEnabled.delete(table);
          createBlock.delete(table);
          break;
        }
        case 'createType': {
          const type = m[1].toLowerCase();
          const openIdx = m.index + m[0].length - 1;
          const inner = balanced(text, openIdx).inner;
          if (!enumValues.has(type)) enumValues.set(type, new Set());
          for (const v of literals(inner)) enumValues.get(type)!.add(v);
          break;
        }
        case 'addValue': {
          const type = m[1].toLowerCase();
          if (!enumValues.has(type)) enumValues.set(type, new Set());
          enumValues.get(type)!.add(m[2].toLowerCase());
          break;
        }
      }
    }
    // ADD VALUE dinâmico: FOREACH ... IN ARRAY ARRAY[...] com o tipo nomeado
    // no mesmo arquivo (to_regtype('public.<tipo>') / ALTER TYPE <tipo>).
    const mentions: { idx: number; type: string }[] = [];
    const menRe = /to_regtype\(\s*'public\.([\w]+)'\s*\)|alter\s+type\s+(?:public\.)?([\w]+)/gi;
    let mm: RegExpExecArray | null;
    while ((mm = menRe.exec(text))) mentions.push({ idx: mm.index, type: (mm[1] || mm[2]).toLowerCase() });
    const forRe = /foreach\s+\w+\s+in\s+array\s+array\s*\[([^\]]*)\]/gi;
    let fm: RegExpExecArray | null;
    while ((fm = forRe.exec(text))) {
      const before = mentions.filter((x) => x.idx < fm!.index).pop();
      if (!before) continue;
      if (!enumValues.has(before.type)) enumValues.set(before.type, new Set());
      for (const v of literals(fm[1])) enumValues.get(before.type)!.add(v);
    }
  }
}
buildState();

// ---------------------------------------------------------------------------
// Predicados sobre o estado final
// ---------------------------------------------------------------------------

const norm = (e: string | null | undefined) => (e ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const isTrueE = (e: string | null | undefined) => /^\(?\s*true\s*\)?$/.test(norm(e));
const isFalseE = (e: string | null | undefined) => /^\(?\s*false\s*\)?$/.test(norm(e));
const hasAdminE = (e: string | null | undefined) => {
  const n = norm(e);
  return (
    /is_current_admin\s*\(\)/.test(n) ||
    /has_role\s*\(\s*(?:select\s+)?auth\.uid\(\)\s*,\s*'admin'\s*\)/.test(n) ||
    /auth\.jwt\(\)\s*->>\s*'role'\s*=\s*'admin'/.test(n) ||
    /assert_admin_access/.test(n)
  );
};
const hasOwnE = (e: string | null | undefined) => {
  const n = norm(e);
  return /user_id\s*=\s*\(?\s*(?:select\s+)?auth\.uid\(\)/.test(n) || /auth\.uid\(\)\s*=\s*[\w.]*user_id/.test(n);
};

function pols(table: string, cmd: string): Policy[] {
  const byName = policies.get(table);
  if (!byName) return [];
  return [...byName.values()].filter((p) => p.cmd === cmd || p.cmd === 'all');
}
function applicable(p: Policy, role: string): boolean {
  return p.roles.length === 0 || p.roles.includes('public') || p.roles.includes(role);
}
function exprFor(p: Policy, cmd: string): string | null {
  return cmd === 'insert' ? (p.check ?? p.using) : (p.using ?? p.check);
}
function grantHas(table: string, priv: string, role: string): boolean {
  const byRole = grants.get(table);
  if (!byRole) return false;
  return Boolean(byRole.get(role)?.has(priv) || byRole.get('public')?.has(priv));
}
function anyPolicyWhere(table: string, cmd: string, role: string, pred: (e: string | null) => boolean): boolean {
  return pols(table, cmd).some((p) => applicable(p, role) && pred(exprFor(p, cmd)));
}
/** Acesso direto negado = sem grant, ou sem policy aplicável, ou toda policy aplicável é falsa. */
function directDenied(table: string, cmd: string, role: string): boolean {
  if (!grantHas(table, cmd, role)) return true;
  const ps = pols(table, cmd).filter((p) => applicable(p, role));
  if (ps.length === 0) return true;
  return ps.every((p) => isFalseE(exprFor(p, cmd)));
}
/** Existe policy de SELECT que expõe linhas além do predicado permitido (dono/admin)? */
function exposedBeyond(table: string, role: string, allowed: (e: string | null) => boolean): boolean {
  if (!grantHas(table, 'select', role)) return false;
  return pols(table, 'select').some((p) => applicable(p, role) && !isFalseE(p.using) && !allowed(p.using));
}
/** Corpo de uma função no SQL bruto concatenado (da criação até a próxima função). */
function functionBody(name: string): string {
  const lower = rawSql.toLowerCase();
  const start = lower.indexOf(`function public.${name.toLowerCase()}`);
  const start2 = lower.indexOf(`function ${name.toLowerCase()}`);
  const s = start >= 0 ? start : start2;
  if (s < 0) return '';
  const next = lower.indexOf('create or replace function', s + 20);
  return rawSql.slice(s, next > s ? next : s + 20000);
}

// ---------------------------------------------------------------------------
// Cenários (a lista de exigências é a da suíte antiga; a prova é o SQL real)
// ---------------------------------------------------------------------------

describe('RLS Policies - Delivery Cycles', () => {
  it('should have RLS enabled on cycles [base]', () => {
    expect(rlsEnabled.get('cycles')).toBe(true);
  });

  it('should allow public read access to cycles', () => {
    // FORMA REAL (F-01): a leitura pública não é mais policy pública na
    // tabela cycles — é a view public_cycles (20260623050526), e o grant
    // direto de anon na tabela foi revogado na reconciliação (20261114155000).
    const viewM = /create\s+(?:or\s+replace\s+)?view\s+(?:public\.)?public_cycles\b/i.exec(rawSql);
    expect(viewM, 'a view public_cycles deve existir nas migrations').not.toBeNull();
    const viewDef = rawSql.slice(viewM!.index, rawSql.indexOf(';', viewM!.index));
    expect(/from\s+(?:public\.)?cycles\b/i.test(viewDef), 'a view public_cycles deve ler de cycles').toBe(true);
    expect(grantHas('public_cycles', 'select', 'anon'), 'anon deve ter SELECT na view public_cycles').toBe(true);
    // E a forma antiga NÃO existe mais (registrado, não escondido):
    expect(anyPolicyWhere('cycles', 'select', 'anon', () => true)).toBe(false);
  });

  it('should only allow admins to insert cycles', () => {
    // FORMA REAL: não há policy de INSERT e os papéis de browser não têm
    // grant — a negação é total (mais forte que o literal antigo). A escrita
    // acontece server-side (service_role) e por RPCs administrativas.
    expect(pols('cycles', 'insert')).toHaveLength(0);
    expect(directDenied('cycles', 'insert', 'anon')).toBe(true);
    expect(directDenied('cycles', 'insert', 'authenticated')).toBe(true);
    expect(grantHas('cycles', 'insert', 'service_role')).toBe(true);
  });

  it('should only allow admins to update cycles', () => {
    expect(pols('cycles', 'update')).toHaveLength(0);
    expect(directDenied('cycles', 'update', 'anon')).toBe(true);
    expect(directDenied('cycles', 'update', 'authenticated')).toBe(true);
    expect(grantHas('cycles', 'update', 'service_role')).toBe(true);
  });

  it('should prevent deletion of cycles', () => {
    // FORMA REAL: papéis de browser não apagam (sem policy e sem grant).
    // service_role mantém o grant por desenho (server-side confiável).
    expect(directDenied('cycles', 'delete', 'anon')).toBe(true);
    expect(directDenied('cycles', 'delete', 'authenticated')).toBe(true);
  });
});

describe('RLS Policies - Subscriptions', () => {
  it('should allow users to view their own subscriptions', () => {
    // Forma quase literal: policy final tonart_subscriptions_read_owner_admin
    // (user_id = auth.uid() OR private_api.is_current_admin()).
    expect(
      anyPolicyWhere('subscriptions', 'select', 'authenticated', (e) => hasOwnE(e) && hasAdminE(e)),
    ).toBe(true);
    expect(
      exposedBeyond('subscriptions', 'authenticated', (e) => hasOwnE(e) || hasAdminE(e)),
    ).toBe(false);
    expect(directDenied('subscriptions', 'select', 'anon')).toBe(true);
  });

  it('should prevent users from creating subscriptions for others', () => {
    // FORMA REAL: criação direta não existe para nenhum papel de browser
    // (sem policy de INSERT e sem grant) — a criação é via RPCs de checkout.
    expect(pols('subscriptions', 'insert')).toHaveLength(0);
    expect(directDenied('subscriptions', 'insert', 'authenticated')).toBe(true);
    expect(directDenied('subscriptions', 'insert', 'anon')).toBe(true);
  });

  it('should prevent users from modifying other users subscriptions', () => {
    // FORMA REAL: UPDATE direto negado para todos os papéis de browser,
    // inclusive o dono — mutações acontecem por RPCs com guarda própria.
    expect(directDenied('subscriptions', 'update', 'authenticated')).toBe(true);
    expect(directDenied('subscriptions', 'update', 'anon')).toBe(true);
  });

  it('should only allow admins to delete subscriptions', () => {
    expect(directDenied('subscriptions', 'delete', 'authenticated')).toBe(true);
    expect(directDenied('subscriptions', 'delete', 'anon')).toBe(true);
    expect(grantHas('subscriptions', 'delete', 'service_role')).toBe(true);
  });
});

describe('RLS Policies - Subscription Deliveries', () => {
  it('should allow users to view deliveries from their subscriptions', () => {
    // Forma quase literal: policy final
    // tonart_subscription_deliveries_read_owner_admin (EXISTS sobre
    // subscriptions do dono OR private_api.is_current_admin()).
    expect(
      anyPolicyWhere('subscription_deliveries', 'select', 'authenticated', (e) => hasOwnE(e) && hasAdminE(e)),
    ).toBe(true);
    expect(
      exposedBeyond('subscription_deliveries', 'authenticated', (e) => hasOwnE(e) || hasAdminE(e)),
    ).toBe(false);
    expect(directDenied('subscription_deliveries', 'select', 'anon')).toBe(true);
  });

  it('should only allow admins and service role to create deliveries', () => {
    // FORMA REAL: sem policy de INSERT e sem grant para papéis de browser;
    // a criação é das RPCs administrativas/agendamento (service_role).
    expect(pols('subscription_deliveries', 'insert')).toHaveLength(0);
    expect(directDenied('subscription_deliveries', 'insert', 'authenticated')).toBe(true);
    expect(directDenied('subscription_deliveries', 'insert', 'anon')).toBe(true);
    expect(grantHas('subscription_deliveries', 'insert', 'service_role')).toBe(true);
  });

  it('should allow users to update character selection before production cutoff', () => {
    // FORMA REAL: a operação vive na RPC change_delivery_character_for_
    // current_user (20260525080000), SECURITY DEFINER, com guarda de
    // propriedade (subscription do chamador) e guarda de ciclo
    // (status IN ('open','active','sales'); fora disso, exceção
    // 'Character changes are not allowed for this cycle').
    const body = functionBody('change_delivery_character_for_current_user');
    expect(body, 'a RPC change_delivery_character_for_current_user deve existir').not.toBe('');
    const lower = body.toLowerCase();
    expect(
      /subscription_user_id\s*<>\s*auth\.uid\(\)/.test(lower) ||
        /user_id\s*=\s*\(?\s*(?:select\s+)?auth\.uid\(\)/.test(lower),
      'a RPC deve barrar quem não é dono da subscription',
    ).toBe(true);
    expect(/not\s+in\s*\(\s*'open'/.test(lower), 'a RPC deve exigir ciclo aberto para trocar o personagem').toBe(true);
    expect(lower).toContain('character changes are not allowed');
    // E o UPDATE direto na tabela segue fechado:
    expect(directDenied('subscription_deliveries', 'update', 'authenticated')).toBe(true);
  });
});

describe('RLS Policies - Bonus Pieces', () => {
  it('should allow users to view bonus pieces from their subscriptions', () => {
    expect(
      anyPolicyWhere('bonus_pieces', 'select', 'authenticated', (e) => hasOwnE(e) && hasAdminE(e)),
    ).toBe(true);
    expect(
      exposedBeyond('bonus_pieces', 'authenticated', (e) => hasOwnE(e) || hasAdminE(e)),
    ).toBe(false);
    expect(directDenied('bonus_pieces', 'select', 'anon')).toBe(true);
  });

  it('should only allow service role to create bonus pieces', () => {
    expect(pols('bonus_pieces', 'insert')).toHaveLength(0);
    expect(directDenied('bonus_pieces', 'insert', 'authenticated')).toBe(true);
    expect(directDenied('bonus_pieces', 'insert', 'anon')).toBe(true);
    expect(grantHas('bonus_pieces', 'insert', 'service_role')).toBe(true);
  });

  it.fails('should allow users to select character for bonus piece while pending [F-02]', () => {
    // ACHADO F-02: a operação NÃO existe no schema final — bonus_pieces
    // não tem coluna de personagem e só há RPCs admin_* de bônus. Este
    // teste afirma a exigência original; ele só "passa" (como it.fails)
    // enquanto o gap existir. Se um caminho de cliente for criado, o teste
    // fica vermelho e força a revisão desta suíte.
    const fnNames = [...rawSql.matchAll(/function\s+(?:public\.)?([\w]*bonus[\w]*)/gi)].map((x) => x[1].toLowerCase());
    const customerRpc = fnNames.some((n) => n.includes('current_user'));
    const policyPath = pols('bonus_pieces', 'update').some((p) => applicable(p, 'authenticated'));
    expect(customerRpc || policyPath).toBe(true);
  });

  it('should prevent users from updating other users bonus pieces [forma real]', () => {
    // A metade de PROTEÇÃO do cenário 14 se sustenta na forma mais forte:
    // UPDATE direto negado para todos os papéis de browser.
    expect(directDenied('bonus_pieces', 'update', 'authenticated')).toBe(true);
    expect(directDenied('bonus_pieces', 'update', 'anon')).toBe(true);
  });
});

describe('RLS Policies - Holidays', () => {
  it('should allow public read access to holidays', () => {
    // LITERAL: holidays_select_public FOR SELECT TO public USING (true),
    // com grant de SELECT para anon (20260525081000).
    expect(anyPolicyWhere('holidays', 'select', 'anon', (e) => isTrueE(e))).toBe(true);
    expect(grantHas('holidays', 'select', 'anon')).toBe(true);
  });

  it('should only allow admins to manage holidays', () => {
    // FORMA REAL: mutação direta negada aos papéis de browser; a gestão é
    // pelas RPCs admin_*_holiday, cada uma com assert_admin_access().
    for (const cmd of ['insert', 'update', 'delete'] as const) {
      expect(directDenied('holidays', cmd, 'authenticated')).toBe(true);
      expect(directDenied('holidays', cmd, 'anon')).toBe(true);
    }
    for (const fn of ['admin_add_holiday', 'admin_update_holiday', 'admin_delete_holiday']) {
      const body = functionBody(fn);
      expect(body, `a RPC ${fn} deve existir`).not.toBe('');
      expect(body.toLowerCase(), `a RPC ${fn} deve chamar assert_admin_access()`).toContain('assert_admin_access');
    }
  });
});

describe('Input Validation', () => {
  it('should validate cycle numbers are positive', () => {
    // FORMA REAL (mais forte): a definição final de cycles traz
    // CHECK (cycle_number IN (1, 2)) — subconjunto dos positivos; o toy
    // antigo aceitaria 3, o banco rejeita.
    const block = createBlock.get('cycles') ?? '';
    expect(
      /cycle_number[^;]*?check\s*\(\s*cycle_number\s*(?:in\s*\(\s*1\s*,\s*2\s*\)|>\s*0|>=\s*1)/i.test(block),
      'cycles.cycle_number deve ter CHECK restrito a valores positivos',
    ).toBe(true);
  });

  it.fails('should validate plan types [F-03]', () => {
    // ACHADO F-03: plan_type é text livre, sem CHECK no banco (os planos
    // vivem em subscription_plans, ligados por plan_id), e a lista do app
    // é mais ampla que {trimestral, semestral}. A exigência original só se
    // sustenta se uma constraint aparecer nas migrations.
    const block = createBlock.get('subscriptions') ?? '';
    const constrained =
      /check\s*\([^)]*plan_type/i.test(block) || /plan_type[^,]*\bin\s*\(/i.test(block);
    expect(constrained).toBe(true);
  });

  it.fails('should validate cycle status values [F-04]', () => {
    // ACHADO F-04: 'closed' não pertence ao enum cycle_status (os
    // terminais reais são 'completed'/'cancelled'). A exigência original
    // listava {open, production, shipping, closed}.
    const vals = enumValues.get('cycle_status') ?? new Set<string>();
    expect(
      ['open', 'production', 'shipping', 'closed'].every((v) => vals.has(v)),
      `cycle_status real: ${[...vals].sort().join(', ')}`,
    ).toBe(true);
  });

  it('should accept the real cycle status values and reject unknown ones [forma real]', () => {
    const vals = enumValues.get('cycle_status') ?? new Set<string>();
    for (const v of ['open', 'production', 'shipping', 'sales', 'completed', 'cancelled', 'active']) {
      expect(vals.has(v), `cycle_status deve conter '${v}'`).toBe(true);
    }
    expect(vals.has('invalid_status')).toBe(false);
  });

  it('should validate date formats', () => {
    // FORMA REAL: o formato é imposto pelo TIPO da coluna no Postgres
    // (date / timestamptz), não por regex de aplicação.
    const block = createBlock.get('cycles') ?? '';
    expect(/sales_start_date\s+date\b/i.test(block)).toBe(true);
    expect(/production_start_date\s+date\b/i.test(block)).toBe(true);
    expect(/production_start\s+timestamptz/i.test(block)).toBe(true);
    expect(/created_at\s+timestamptz/i.test(block)).toBe(true);
  });

  it('should prevent SQL injection in user inputs', async () => {
    // FORMA REAL: exercita as funções REAIS de src/lib/security/
    // input-sanitizer.ts (a suíte antiga usava uma função toy inline).
    const mod = await import('@/lib/security/input-sanitizer');
    expect(mod.detectSQLInjection('Normal Name')).toBe(false);
    expect(mod.detectSQLInjection("'; DROP TABLE users; --")).toBe(true);
    expect(mod.detectSQLInjection('SELECT * FROM users')).toBe(true);
    expect(mod.sanitizeSearchQuery('SELECT * FROM users')).toBe('');
    expect(mod.sanitizeSearchQuery('Normal Name')).toBe('Normal Name');
  });
});
