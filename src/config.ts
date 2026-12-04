import { readFileSync } from 'node:fs';

/**
 * Everything specific to a deployment — the bot token, the API host, its
 * token and every API path — lives in config.json, which is never committed.
 * config.template.json shows the shape with placeholder values.
 *
 * The file is read from CONFIG_PATH, or ./config.json.
 */

export interface Config {
  discord: { token: string; clientId: string };
  api: {
    baseUrl: string;
    tokenHeader: string;
    token: string;
    paths: {
      events: string;
      sweep: string;
      member: string;
      server: string;
      eligibility: string;
      guildChat: string;
    };
  };
  links: { website: string; linkDiscord: string };
  syncMinutes: number;
}

function fail(message: string): never {
  console.error(`Configuration: ${message}`);
  process.exit(1);
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(`"${name}" is missing.`);
  return value;
}

function load(): Config {
  const path = process.env.CONFIG_PATH ?? 'config.json';
  let raw: any;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    fail(`cannot read ${path} (copy config.template.json and fill it in).`);
  }
  const paths = raw?.api?.paths ?? {};
  return {
    discord: {
      token: text(raw?.discord?.token, 'discord.token'),
      clientId: text(raw?.discord?.clientId, 'discord.clientId'),
    },
    api: {
      baseUrl: text(raw?.api?.baseUrl, 'api.baseUrl').replace(/\/+$/, ''),
      tokenHeader: text(raw?.api?.tokenHeader, 'api.tokenHeader'),
      token: text(raw?.api?.token, 'api.token'),
      paths: {
        events: text(paths.events, 'api.paths.events'),
        sweep: text(paths.sweep, 'api.paths.sweep'),
        member: text(paths.member, 'api.paths.member'),
        server: text(paths.server, 'api.paths.server'),
        eligibility: text(paths.eligibility, 'api.paths.eligibility'),
        guildChat: text(paths.guildChat, 'api.paths.guildChat'),
      },
    },
    links: {
      website: text(raw?.links?.website, 'links.website'),
      linkDiscord: text(raw?.links?.linkDiscord, 'links.linkDiscord'),
    },
    syncMinutes: Number.isFinite(raw?.syncMinutes) && raw.syncMinutes >= 1 ? raw.syncMinutes : 5,
  };
}

export const config = load();
