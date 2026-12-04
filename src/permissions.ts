import { PermissionFlagsBits, PermissionsBitField } from 'discord.js';

/**
 * The least the bot asks for. It never creates or renames channels: a
 * server admin picks the channel. It needs:
 * - View Channels, Send Messages, Read Message History: to read the guild
 *   chat channel, post short hints there, and open the channel's history to
 *   the guild roles (a bot can only grant what it holds itself).
 * - Manage Roles: to create the Guild Member and Guild Leader roles, give
 *   and take them, and set the channel's permissions for them.
 * - Manage Webhooks: the game posts each guild chat line through a webhook
 *   in the channel, under the speaking character's name.
 */
export const REQUIRED = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageWebhooks,
] as const;

export const REQUIRED_BITS = new PermissionsBitField([...REQUIRED]);

export const NAMES: Record<string, string> = {
  ViewChannel: 'View Channels',
  SendMessages: 'Send Messages',
  ReadMessageHistory: 'Read Message History',
  ManageRoles: 'Manage Roles',
  ManageWebhooks: 'Manage Webhooks',
};

/** The required permissions `have` lacks, by name. */
export function missing(have: Readonly<PermissionsBitField> | null | undefined): string[] {
  return REQUIRED_BITS.toArray()
    .filter((flag) => !have?.has(PermissionFlagsBits[flag]))
    .map((flag) => NAMES[flag] ?? flag);
}
