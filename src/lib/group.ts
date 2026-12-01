import { z } from 'zod';
import type { Catalog } from './catalog';
import type { Availability } from './types';
import { pick, type Rng } from './rng';

/**
 * Group movie nights work with no accounts and no server. A session is a small JSON document that can be shared as a
 * link (the state is in the URL fragment, which is never sent to any server). Votes are anonymous: results show counts,
 * not who voted what. For multi-device use, each participant exports a "vote code" which the host merges.
 */
export const VoteSchema = z.enum(['like', 'dislike', 'veto']);
export type Vote = z.infer<typeof VoteSchema>;

export const GroupSessionSchema = z.object({
  v: z.literal(1),
  id: z.string(),
  name: z.string().max(80),
  createdAt: z.string(),
  participants: z.array(z.object({ id: z.string(), name: z.string().max(40) })).max(24),
  suggestions: z.array(z.string()).max(60),
  /** participantId -> titleId -> vote */
  votes: z.record(z.string(), z.record(z.string(), VoteSchema)),
  maxMinutes: z.number().optional(),
  services: z.array(z.string()).default([]),
});
export type GroupSession = z.infer<typeof GroupSessionSchema>;

export function newSession(name: string, id: string, now = new Date()): GroupSession {
  return { v: 1, id, name, createdAt: now.toISOString(), participants: [], suggestions: [], votes: {}, services: [] };
}

export const addParticipant = (s: GroupSession, id: string, name: string): GroupSession =>
  s.participants.some((p) => p.id === id) ? s : { ...s, participants: [...s.participants, { id, name: name.trim() || `Guest ${s.participants.length + 1}` }] };

export const suggest = (s: GroupSession, titleId: string): GroupSession => (s.suggestions.includes(titleId) ? s : { ...s, suggestions: [...s.suggestions, titleId] });

export function castVote(s: GroupSession, participantId: string, titleId: string, vote: Vote | null): GroupSession {
  const mine = { ...(s.votes[participantId] ?? {}) };
  if (vote === null) delete mine[titleId]; else mine[titleId] = vote;
  return { ...s, votes: { ...s.votes, [participantId]: mine } };
}

export interface GroupRow { titleId: string; likes: number; dislikes: number; vetoes: number; unvoted: number; score: number; eligible: boolean; reasons: string[] }

export interface GroupConstraints { maxMinutes?: number; services?: string[]; availability?: Map<string, Availability> }

/**
 * Ranked group matches. Score = likes - 2*dislikes; any veto makes a title ineligible. Runtime and streaming constraints
 * are hard filters; titles with unknown availability pass but carry a note (we never claim availability we do not know).
 */
export function rankGroup(s: GroupSession, catalog: Pick<Catalog, 'get'>, c: GroupConstraints = {}): GroupRow[] {
  const n = s.participants.length;
  const rows: GroupRow[] = s.suggestions.map((titleId) => {
    const vs = s.participants.map((p) => s.votes[p.id]?.[titleId]);
    const likes = vs.filter((v) => v === 'like').length, dislikes = vs.filter((v) => v === 'dislike').length, vetoes = vs.filter((v) => v === 'veto').length;
    const reasons: string[] = [];
    let eligible = vetoes === 0;
    if (vetoes) reasons.push('Vetoed');
    const t = catalog.get(titleId);
    const limit = c.maxMinutes ?? s.maxMinutes;
    if (limit && t?.runtime) { if (t.runtime > limit) { eligible = false; reasons.push(`Runs ${t.runtime} min (limit ${limit})`); } }
    else if (limit && t && !t.runtime) reasons.push('Runtime unknown');
    const services = c.services ?? s.services;
    if (services.length && c.availability) {
      const a = c.availability.get(titleId);
      if (!a) reasons.push('Availability unknown');
      else if (!a.offers.some((o) => services.includes(o.service) && ['subscription', 'free', 'ads'].includes(o.type))) { eligible = false; reasons.push('Not on the selected services'); }
    }
    return { titleId, likes, dislikes, vetoes, unvoted: n - (likes + dislikes + vetoes), score: likes - 2 * dislikes, eligible, reasons };
  });
  return rows.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score || a.unvoted - b.unvoted || a.titleId.localeCompare(b.titleId));
}

/** 'no-objections': nobody disliked/vetoed and at least one like. 'unanimous': everyone liked it. */
export function mutuallyAccepted(rows: GroupRow[], s: GroupSession, mode: 'no-objections' | 'unanimous' = 'no-objections'): GroupRow[] {
  return rows.filter((r) => r.eligible && r.dislikes === 0 && (mode === 'unanimous' ? s.participants.length > 0 && r.likes === s.participants.length : r.likes > 0));
}

export const randomAccepted = (rows: GroupRow[], s: GroupSession, rng: Rng = Math.random, mode: 'no-objections' | 'unanimous' = 'no-objections') =>
  pick(mutuallyAccepted(rows, s, mode), rng);

// ---- link and code sharing (no server) ----

const b64 = {
  enc: (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))),
};

/** The shareable session carries suggestions and settings but not individual votes, which stay anonymous until merged. */
export const encodeSession = (s: GroupSession) => b64.enc(JSON.stringify({ ...s, votes: {}, participants: [] }));
export function decodeSession(code: string): GroupSession | null {
  try { const r = GroupSessionSchema.safeParse(JSON.parse(b64.dec(code))); return r.success ? r.data : null; } catch { return null; }
}

export const encodeVotes = (sessionId: string, participantId: string, name: string, votes: Record<string, Vote>) =>
  b64.enc(JSON.stringify({ sessionId, participantId, name, votes }));

const VoteCodeSchema = z.object({ sessionId: z.string(), participantId: z.string(), name: z.string().max(40), votes: z.record(z.string(), VoteSchema) });

export function mergeVotes(s: GroupSession, code: string): { session: GroupSession; error?: string } {
  try {
    const r = VoteCodeSchema.safeParse(JSON.parse(b64.dec(code.trim())));
    if (!r.success) return { session: s, error: 'That vote code is not valid.' };
    if (r.data.sessionId !== s.id) return { session: s, error: 'That vote code belongs to a different session.' };
    const withP = addParticipant(s, r.data.participantId, r.data.name);
    const valid = Object.fromEntries(Object.entries(r.data.votes).filter(([id]) => withP.suggestions.includes(id)));
    return { session: { ...withP, votes: { ...withP.votes, [r.data.participantId]: valid } } };
  } catch { return { session: s, error: 'That vote code could not be read.' }; }
}
