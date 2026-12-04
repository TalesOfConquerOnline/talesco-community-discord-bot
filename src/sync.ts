import { ChannelType, Client, DiscordAPIError, Guild, GuildMember, OverwriteType, Role, TextChannel } from 'discord.js';
import { api, Member, ServerObjects, ServerRecord, Sweep } from './api.js';
import { config } from './config.js';

/**
 * Keeps every connected server in step with the game.
 *
 * - Roles: a member whose linked game character is in the server's guild
 *   holds Guild Member; the guild's leader also holds Guild Leader. Anyone
 *   else holding either loses it. Only these two roles are ever touched.
 * - Repair: a role or the webhook deleted by hand is put back. Names are
 *   never changed: a server may rename the channel and the roles. A deleted
 *   CHANNEL disconnects the server (the bot cannot create channels; the
 *   leader connects again with a new one).
 * - Cleanup: a guild that no longer exists in the game, or a server the
 *   bot was removed from, is disconnected (a disconnected guild's chat goes
 *   back to the official server).
 *
 * Runs at start-up, every few minutes, and for single members on events.
 * Every change runs one at a time.
 */

const UNKNOWN_MEMBER = 10007;
const WEBHOOK_NAME = 'Guild chat';

export const MEMBER_ROLE_NAME = 'Guild Member';
export const LEADER_ROLE_NAME = 'Guild Leader';

/** Connected servers by server id, as of the last pass. */
export const servers = new Map<string, ServerRecord>();
/** Guild chat channel id → server id (read by the relay). */
export const channelToServer = new Map<string, string>();

function remember(list: ServerRecord[]): void {
  servers.clear();
  channelToServer.clear();
  for (const record of list) {
    servers.set(record.serverId, record);
    channelToServer.set(record.channelId, record.serverId);
  }
}

export function forget(serverId: string): void {
  const record = servers.get(serverId);
  if (record) channelToServer.delete(record.channelId);
  servers.delete(serverId);
}

export function track(record: ServerRecord): void {
  forget(record.serverId);
  servers.set(record.serverId, record);
  channelToServer.set(record.channelId, record.serverId);
}

let chain: Promise<unknown> = Promise.resolve();

/** Runs `work` after every change queued before it. */
export function serialized<T>(label: string, work: () => Promise<T>): Promise<T | undefined> {
  const run = chain.then(work).catch((error) => {
    console.error(`${label}:`, error);
    return undefined;
  });
  chain = run;
  return run;
}

// ── The channel's permissions ──────────────────────────────────────────

/** The guild chat channel: private to the two roles (and the bot). */
export async function lockChannel(channel: TextChannel, memberRoleId: string, leaderRoleId: string): Promise<void> {
  const allow = { ViewChannel: true, SendMessages: true, ReadMessageHistory: true };
  const me = channel.guild.members.me ?? (await channel.guild.members.fetchMe());
  await channel.permissionOverwrites.edit(me.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, ManageWebhooks: true }, { type: OverwriteType.Member, reason: 'Guild chat' });
  for (const roleId of [memberRoleId, leaderRoleId])
    await channel.permissionOverwrites.edit(roleId, allow, { type: OverwriteType.Role, reason: 'Guild chat' });
  await channel.permissionOverwrites.edit(channel.guild.roles.everyone.id, { ViewChannel: false }, { type: OverwriteType.Role, reason: 'Guild chat is private to the guild' });
}

export async function createRole(guild: Guild, name: string): Promise<Role> {
  return guild.roles.create({ name, mentionable: false, permissions: [], reason: 'TalesCO guild chat' });
}

/** The bot's own webhook in the channel, made if there is none. */
async function ensureWebhook(channel: TextChannel): Promise<{ url: string; created: boolean }> {
  const hooks = await channel.fetchWebhooks();
  const own = hooks.find((hook) => hook.applicationId === config.discord.clientId && hook.token);
  if (own) return { url: own.url, created: false };
  const made = await channel.createWebhook({ name: WEBHOOK_NAME, reason: 'TalesCO guild chat' });
  return { url: made.url, created: true };
}

export async function createWebhook(channel: TextChannel): Promise<string> {
  return (await ensureWebhook(channel)).url;
}

// ── Roles ──────────────────────────────────────────────────────────────

/** Gives or takes the two roles; returns the number of changes. */
async function setRoles(member: GuildMember, record: ServerRecord, isMember: boolean, isLeader: boolean): Promise<number> {
  let changes = 0;
  const want: [string, boolean][] = [
    [record.memberRoleId, isMember],
    [record.leaderRoleId, isMember && isLeader],
  ];
  for (const [roleId, wanted] of want) {
    if (!roleId) continue;
    const has = member.roles.cache.has(roleId);
    if (wanted && !has) {
      await member.roles.add(roleId, 'Linked TalesCO character in this guild');
      changes++;
    } else if (!wanted && has) {
      await member.roles.remove(roleId, 'Linked TalesCO character not in this guild');
      changes++;
    }
  }
  return changes;
}

/** One member of one server, from their state in the game. */
export async function syncMemberIn(guild: Guild, member: Member): Promise<number> {
  const record = servers.get(guild.id);
  if (!record) return 0;
  let discordMember: GuildMember;
  try {
    discordMember = await guild.members.fetch({ user: member.discordId, force: true });
  } catch (error) {
    if (error instanceof DiscordAPIError && error.code === UNKNOWN_MEMBER) return 0;
    throw error;
  }
  const inGuild = member.guild?.id === record.guildId;
  return setRoles(discordMember, record, inGuild, inGuild && member.guild!.leader);
}

/** Every member of one server, against the sweep. */
async function syncServerMembers(guild: Guild, record: ServerRecord, sweep: Sweep): Promise<number> {
  const wanted = new Map(sweep.members.filter((m) => m.guildId === record.guildId).map((m) => [m.discordId, m.leader]));
  const members = await guild.members.fetch();
  let changes = 0;
  for (const member of members.values()) {
    if (member.user.bot) continue;
    const leader = wanted.get(member.id);
    try {
      changes += await setRoles(member, record, leader !== undefined, leader === true);
    } catch (error) {
      console.error(`Roles of a member in server ${guild.id}:`, error);
    }
  }
  return changes;
}

// ── Repair and cleanup ─────────────────────────────────────────────────

/** Removes what the bot made (its webhook and the two roles). The channel
 * stays: it is the server's, with its history. */
export async function dismantle(guild: Guild, record: ServerRecord, note: string | null): Promise<void> {
  const channel = guild.channels.cache.get(record.channelId);
  if (channel?.type === ChannelType.GuildText) {
    const hooks = await channel.fetchWebhooks().catch(() => null);
    for (const hook of hooks?.values() ?? []) if (hook.applicationId === config.discord.clientId) await hook.delete().catch(() => undefined);
    if (note) await channel.send({ content: note, allowedMentions: { parse: [] } }).catch(() => undefined);
  }
  for (const roleId of [record.memberRoleId, record.leaderRoleId]) await guild.roles.cache.get(roleId)?.delete('TalesCO guild chat disconnected').catch(() => undefined);
}

async function repair(guild: Guild, record: ServerRecord): Promise<ServerRecord> {
  let changed = false;
  const next = { ...record };

  for (const [key, name] of [
    ['memberRoleId', MEMBER_ROLE_NAME],
    ['leaderRoleId', LEADER_ROLE_NAME],
  ] as const) {
    if (!next[key] || !guild.roles.cache.has(next[key])) {
      next[key] = (await createRole(guild, name)).id;
      changed = true;
    }
  }

  const text = guild.channels.cache.get(next.channelId) as TextChannel;
  if (changed) await lockChannel(text, next.memberRoleId, next.leaderRoleId);
  const hook = await ensureWebhook(text);
  if (changed || hook.created) {
    const objects: ServerObjects = { channelId: next.channelId, memberRoleId: next.memberRoleId, leaderRoleId: next.leaderRoleId, webhookUrl: hook.url };
    await api.repair(guild.id, objects);
    console.log(`Repaired server ${guild.id}.`);
  }
  return next;
}

async function pass(client: Client): Promise<void> {
  const sweep = await api.sweep();
  remember(sweep.servers);
  let changes = 0;
  for (const record of sweep.servers) {
    const guild = client.guilds.cache.get(record.serverId);
    try {
      if (!guild) {
        // The bot is no longer in that server (removed while offline).
        await api.disconnect(record.serverId);
        forget(record.serverId);
        console.log(`Server ${record.serverId}: bot not there, disconnected.`);
        continue;
      }
      await guild.roles.fetch();
      await guild.channels.fetch();
      if (record.guildName === null) {
        await dismantle(guild, record, 'This guild no longer exists in the game. Guild chat is disconnected.');
        await api.disconnect(record.serverId);
        forget(record.serverId);
        console.log(`Server ${record.serverId}: guild gone, disconnected.`);
        continue;
      }
      if (guild.channels.cache.get(record.channelId)?.type !== ChannelType.GuildText) {
        await dismantle(guild, record, null);
        await api.disconnect(record.serverId);
        forget(record.serverId);
        console.log(`Server ${record.serverId}: channel deleted, disconnected.`);
        continue;
      }
      const fixed = await repair(guild, record);
      track(fixed);
      changes += await syncServerMembers(guild, fixed, sweep);
    } catch (error) {
      console.error(`Sync of server ${record.serverId}:`, error);
    }
  }
  console.log(`Sync: ${sweep.servers.length} server(s), ${sweep.members.length} linked member(s), ${changes} role change(s).`);
}

export function syncAll(client: Client): Promise<void | undefined> {
  return serialized('Sync', () => pass(client));
}

/** One member, in every connected server they are in. */
export function syncMember(client: Client, discordId: string): Promise<void | undefined> {
  return serialized(`Member ${discordId}`, async () => {
    if (servers.size === 0) return;
    const member = await api.member(discordId);
    for (const serverId of servers.keys()) {
      const guild = client.guilds.cache.get(serverId);
      if (guild) await syncMemberIn(guild, member);
    }
  });
}

export function startSync(client: Client): void {
  void syncAll(client);
  setInterval(() => void syncAll(client), config.syncMinutes * 60 * 1000);
}
