import { Client } from 'discord.js';
import { apiHeaders, apiUrl } from './api.js';
import { syncAll, syncMember } from './sync.js';

/**
 * Live updates from the game (server-sent events): a linked member joined
 * or left a guild, switched their Discord character, a guild was
 * disbanded, or a guild's chat moved between servers. The periodic sync is the safety net for anything missed while
 * the stream was down; one runs after every reconnect.
 */

type GameEvent = { type: 'member.sync'; discordId: string } | { type: 'guild.gone'; guildId: number } | { type: string };

const IDLE_MS = 60_000; // the API pings every 25 s
const RETRY_MIN_MS = 1_000;
const RETRY_MAX_MS = 60_000;

function handle(client: Client, event: GameEvent): void {
  if (event.type === 'member.sync' && 'discordId' in event) void syncMember(client, event.discordId);
  else if (event.type === 'guild.gone' || event.type === 'guild.moved') void syncAll(client);
}

async function readStream(client: Client, body: ReadableStream<Uint8Array>, abort: AbortController): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let idle = setTimeout(() => abort.abort(), IDLE_MS);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      clearTimeout(idle);
      idle = setTimeout(() => abort.abort(), IDLE_MS);
      buffer += decoder.decode(value, { stream: true });
      let end = buffer.indexOf('\n\n');
      while (end >= 0) {
        const data = buffer
          .slice(0, end)
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        buffer = buffer.slice(end + 2);
        if (data) {
          try {
            handle(client, JSON.parse(data) as GameEvent);
          } catch {
            console.warn('Events: unreadable frame.');
          }
        }
        end = buffer.indexOf('\n\n');
      }
    }
  } finally {
    clearTimeout(idle);
  }
}

async function listen(client: Client): Promise<void> {
  let retry = RETRY_MIN_MS;
  let connectedBefore = false;
  for (;;) {
    const abort = new AbortController();
    try {
      const connecting = setTimeout(() => abort.abort(), 10_000);
      const response = await fetch(apiUrl('events'), { headers: { ...apiHeaders(), accept: 'text/event-stream' }, signal: abort.signal });
      clearTimeout(connecting);
      if (!response.ok || !response.body) throw new Error(`answered ${response.status}`);
      console.log('Events: listening.');
      retry = RETRY_MIN_MS;
      if (connectedBefore) void syncAll(client);
      connectedBefore = true;
      await readStream(client, response.body, abort);
      console.warn('Events: stream ended.');
    } catch (error) {
      console.warn(`Events: stream lost (${error instanceof Error ? error.message : 'error'}).`);
    }
    await new Promise((resolve) => setTimeout(resolve, retry));
    retry = Math.min(retry * 2, RETRY_MAX_MS);
  }
}

export function startEvents(client: Client): void {
  void listen(client);
}
