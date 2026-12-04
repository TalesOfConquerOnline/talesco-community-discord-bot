import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ChatInputCommandInteraction,
  ComponentType,
  Guild,
  MessageFlags,
  PermissionFlagsBits,
  Role,
  SlashCommandBuilder,
  TextChannel,
} from 'discord.js';
import { api, ApiError, Refusal, ServerRecord } from './api.js';
import { config } from './config.js';
import { missing } from './permissions.js';
import { createRole, createWebhook, dismantle, forget, LEADER_ROLE_NAME, lockChannel, MEMBER_ROLE_NAME, servers, syncAll, track } from './sync.js';

/**
 * /talesco connect | disconnect | status — for server managers only
 * (Manage Server). Connecting also needs the caller to be the in-game
 * leader of the guild their linked Discord character is in; the game's
 * API checks that, the bot only checks the Discord side.
 */

export const talescoCommand = new SlashCommandBuilder()
  .setName('talesco')
  .setDescription('Tales of Conquer in this server: guild chat and more.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .setContexts(0) // servers only
  .addSubcommand((sub) =>
    sub
      .setName('connect')
      .setDescription('Move your guild chat to a channel here (guild leader only).')
      .addChannelOption((option) =>
        option.setName('channel').setDescription('The channel for guild chat (it becomes private to the guild).').addChannelTypes(ChannelType.GuildText).setRequired(true),
      ),
  )
  .addSubcommand((sub) => sub.setName('disconnect').setDescription('Move your guild chat back to the official TalesCO server.'))
  .addSubcommand((sub) => sub.setName('status').setDescription('Show what is connected here.'));

const REFUSALS: Record<Refusal, () => string> = {
  not_linked: () => `Link your Discord to your TalesCO account first: ${config.links.linkDiscord}`,
  no_character: () => 'Create a character in the game first.',
  no_guild: () => `Your Discord character is not in a guild. You can change your Discord character at ${config.links.linkDiscord}`,
  not_leader: () => 'Only the guild leader can connect a guild.',
  guild_elsewhere: () => 'Your guild is already connected to another Discord server. Run `/talesco disconnect` there first.',
  server_taken: () => 'This server is already connected to another guild.',
};

const UNAVAILABLE = 'The game server cannot be reached right now. Please try again later.';

function apiTrouble(error: unknown): string {
  if (error instanceof ApiError) {
    console.error(error.message);
    return UNAVAILABLE;
  }
  console.error('Command failed:', error);
  return 'Something went wrong. Please try again later.';
}

/** Problems that stop the bot from working in this server. */
function setupProblems(guild: Guild, record: Pick<ServerRecord, 'memberRoleId' | 'leaderRoleId'> | null): string[] {
  const me = guild.members.me;
  const problems: string[] = [];
  const lacking = missing(me?.permissions);
  if (lacking.length) problems.push(`The bot is missing: ${lacking.join(', ')}.`);
  if (record && me) {
    const top = me.roles.highest.position;
    for (const roleId of [record.memberRoleId, record.leaderRoleId]) {
      const role = guild.roles.cache.get(roleId);
      if (role && role.position >= top) problems.push(`Move the bot's role above ${role} so it can give that role.`);
    }
  }
  return problems;
}

async function connect(interaction: ChatInputCommandInteraction<'cached'>): Promise<void> {
  const guild = interaction.guild;
  const channel = interaction.options.getChannel('channel', true);
  if (channel.type !== ChannelType.GuildText) {
    await interaction.editReply('Pick a text channel.');
    return;
  }
  const lacking = setupProblems(guild, null);
  if (lacking.length) {
    await interaction.editReply(lacking.join('\n'));
    return;
  }

  let verdict;
  try {
    verdict = await api.eligibility(guild.id, interaction.user.id);
  } catch (error) {
    await interaction.editReply(apiTrouble(error));
    return;
  }
  if (!verdict.ok) {
    await interaction.editReply(REFUSALS[verdict.reason]());
    return;
  }

  const confirm = new ButtonBuilder().setCustomId('talesco-connect-yes').setLabel(`Connect ${verdict.guild.name}`).setStyle(ButtonStyle.Primary);
  const cancel = new ButtonBuilder().setCustomId('talesco-connect-no').setLabel('Cancel').setStyle(ButtonStyle.Secondary);
  const prompt = await interaction.editReply({
    content:
      `Move **${verdict.guild.name}** guild chat to ${channel}?\n` +
      `• Guild chat from the game is posted there, and members can answer from Discord.\n` +
      `• The guild's channel in the official TalesCO server is removed. \`/talesco disconnect\` brings it back.\n` +
      `• ${channel} becomes private: only the **${MEMBER_ROLE_NAME}** and **${LEADER_ROLE_NAME}** roles (and admins) can see it.\n` +
      `• Members get the roles when their Discord is linked to a character in the guild.`,
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(confirm, cancel)],
  });

  let click;
  try {
    click = await prompt.awaitMessageComponent({ componentType: ComponentType.Button, time: 120_000, filter: (i) => i.user.id === interaction.user.id });
  } catch {
    await interaction.editReply({ content: 'Not connected (no answer).', components: [] });
    return;
  }
  await click.update({ content: 'Connecting…', components: [] });
  if (click.customId !== 'talesco-connect-yes') {
    await interaction.editReply('Not connected.');
    return;
  }

  // Reconnecting keeps the roles that still exist.
  const previous = servers.get(guild.id) ?? (await api.server(guild.id).catch(() => null));
  const made: Role[] = [];
  const reuse = (roleId: string | undefined) => (roleId ? guild.roles.cache.get(roleId) : undefined);
  try {
    const memberRole = reuse(previous?.memberRoleId) ?? made[made.push(await createRole(guild, MEMBER_ROLE_NAME)) - 1];
    const leaderRole = reuse(previous?.leaderRoleId) ?? made[made.push(await createRole(guild, LEADER_ROLE_NAME)) - 1];
    await lockChannel(channel as TextChannel, memberRole.id, leaderRole.id);
    const webhookUrl = await createWebhook(channel as TextChannel);
    const result = await api.connect(guild.id, interaction.user.id, { channelId: channel.id, memberRoleId: memberRole.id, leaderRoleId: leaderRole.id, webhookUrl });
    if (!result.ok) {
      for (const role of made) await role.delete('TalesCO guild chat not connected').catch(() => undefined);
      await interaction.editReply(REFUSALS[result.reason]());
      return;
    }
    // A reconnect to another channel: the old channel's webhook goes.
    if (previous && previous.channelId !== channel.id) await dismantle(guild, { ...previous, memberRoleId: '', leaderRoleId: '' }, null);
    track({ serverId: guild.id, guildId: result.guild.id, guildName: result.guild.name, channelId: channel.id, memberRoleId: memberRole.id, leaderRoleId: leaderRole.id });
    await interaction.editReply(`**${result.guild.name}** guild chat is now in ${channel}. Members get their roles within a minute.`);
    void syncAll(interaction.client);
  } catch (error) {
    for (const role of made) await role.delete('TalesCO guild chat not connected').catch(() => undefined);
    await interaction.editReply(
      error instanceof ApiError ? apiTrouble(error) : `Could not set up ${channel}. Check that the bot can see it and that its role is high enough. (${apiTrouble(error)})`,
    );
  }
}

async function disconnect(interaction: ChatInputCommandInteraction<'cached'>): Promise<void> {
  const guild = interaction.guild;
  try {
    const record = await api.server(guild.id);
    if (!record) {
      await interaction.editReply('Nothing is connected in this server.');
      return;
    }
    await dismantle(guild, record, 'Guild chat moved back to the official TalesCO server.');
    await api.disconnect(guild.id);
    forget(guild.id);
    await interaction.editReply('Guild chat is back in the official TalesCO server. This channel stays, with its history; the two guild roles were removed.');
  } catch (error) {
    await interaction.editReply(apiTrouble(error));
  }
}

async function status(interaction: ChatInputCommandInteraction<'cached'>): Promise<void> {
  const guild = interaction.guild;
  try {
    const record = await api.server(guild.id);
    const problems = setupProblems(guild, record);
    const lines = record
      ? [
          `Connected to **${record.guildName ?? 'a guild that no longer exists'}**.`,
          `Channel: <#${record.channelId}>`,
          `Roles: <@&${record.memberRoleId}>, <@&${record.leaderRoleId}>`,
        ]
      : ['Nothing is connected: this guild chat lives in the official TalesCO server. The guild leader can run `/talesco connect`.'];
    if (problems.length) lines.push('', ...problems.map((p) => `⚠️ ${p}`));
    await interaction.editReply({ content: lines.join('\n'), allowedMentions: { parse: [] } });
  } catch (error) {
    await interaction.editReply(apiTrouble(error));
  }
}

export async function handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  if (interaction.commandName !== 'talesco') return;
  if (!interaction.inCachedGuild()) {
    await interaction.reply({ content: 'Use this in a server.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
    await interaction.editReply('You need the Manage Server permission.');
    return;
  }
  const sub = interaction.options.getSubcommand();
  if (sub === 'connect') await connect(interaction);
  else if (sub === 'disconnect') await disconnect(interaction);
  else await status(interaction);
}
