import { config } from './config.js';

/**
 * The game's API. Errors name the call, never the host, the path or the
 * token, so nothing deployment-specific reaches a log.
 */

type PathKey = keyof typeof config.api.paths;

export class ApiError extends Error {
  constructor(
    readonly call: PathKey,
    readonly status: number,
  ) {
    super(`API ${call} answered ${status}`);
  }
}

export function apiUrl(key: PathKey, params: Record<string, string> = {}): string {
  let path = config.api.paths[key];
  for (const [name, value] of Object.entries(params)) path = path.replace(`{${name}}`, encodeURIComponent(value));
  return config.api.baseUrl + path;
}

export function apiHeaders(): Record<string, string> {
  return { [config.api.tokenHeader]: config.api.token };
}

async function call<T>(key: PathKey, method: string, params: Record<string, string>, body?: unknown, allow404 = false): Promise<T | null> {
  let response: Response;
  try {
    response = await fetch(apiUrl(key, params), {
      method,
      headers: { ...apiHeaders(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(key, 0);
  }
  if (allow404 && response.status === 404) return null;
  if (!response.ok) throw new ApiError(key, response.status);
  return (await response.json()) as T;
}

// ── Shapes ─────────────────────────────────────────────────────────────

export interface GameGuild {
  id: number;
  name: string;
  leader: boolean;
}

export interface Member {
  discordId: string;
  linked: boolean;
  character: string | null;
  guild: GameGuild | null;
}

export interface ServerRecord {
  serverId: string;
  guildId: number;
  /** null = the guild no longer exists in the game. */
  guildName: string | null;
  channelId: string;
  memberRoleId: string;
  leaderRoleId: string;
}

export interface Sweep {
  servers: ServerRecord[];
  members: { discordId: string; guildId: number; leader: boolean }[];
}

export type Refusal = 'not_linked' | 'no_character' | 'no_guild' | 'not_leader' | 'guild_elsewhere' | 'server_taken' | 'official_channel';

export type Eligibility = { ok: true; guild: { id: number; name: string }; reconnect: boolean } | { ok: false; reason: Refusal };

export interface ServerObjects {
  channelId: string;
  memberRoleId: string;
  leaderRoleId: string;
  webhookUrl: string;
}

export type RelayResult =
  | { ok: true }
  | { ok: false; reason: 'not_a_guild_channel' | 'not_linked' | 'no_character' | 'not_in_guild' | 'banned' | 'empty' | 'game_unavailable' };

// ── Calls ──────────────────────────────────────────────────────────────

export const api = {
  sweep: () => call<Sweep>('sweep', 'GET', {}) as Promise<Sweep>,
  member: (discordId: string) => call<Member>('member', 'GET', { discordId }) as Promise<Member>,
  server: (serverId: string) => call<ServerRecord>('server', 'GET', { serverId }, undefined, true),
  eligibility: (serverId: string, discordId: string) => call<Eligibility>('eligibility', 'POST', { serverId }, { discordId }) as Promise<Eligibility>,
  connect: (serverId: string, discordId: string, objects: ServerObjects) =>
    call<Eligibility>('server', 'PUT', { serverId }, { discordId, ...objects }) as Promise<Eligibility>,
  repair: (serverId: string, objects: ServerObjects) => call<{ ok: boolean }>('server', 'PATCH', { serverId }, objects),
  disconnect: (serverId: string) => call<{ ok: boolean }>('server', 'DELETE', { serverId }),
  guildChat: (discordId: string, channelId: string, text: string) =>
    call<RelayResult>('guildChat', 'POST', {}, { discordId, channelId, text }) as Promise<RelayResult>,
};
