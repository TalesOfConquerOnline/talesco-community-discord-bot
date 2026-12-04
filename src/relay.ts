import { Client, Events, Message } from 'discord.js';
import { api, ApiError } from './api.js';
import { config } from './config.js';
import { channelToServer } from './sync.js';

/**
 * Discord → game: a message in a connected guild chat channel goes to the
 * game, which checks the author's linked character is in that guild. The
 * game's own lines arrive through a webhook and are skipped, as are bots,
 * so nothing echoes. A refused line gets a short hint that deletes itself.
 */

const HINT_MS = 15_000;

const HINTS: Record<string, () => string> = {
  not_linked: () => `<@{id}> link your Discord to your TalesCO account to chat with your guild: ${config.links.linkDiscord}`,
  no_character: () => '<@{id}> create a character in the game first: it speaks for you in guild chat.',
  not_in_guild: () => `<@{id}> your Discord character is not in this guild. You can change it at ${config.links.linkDiscord}`,
  game_unavailable: () => '<@{id}> the game server cannot be reached right now: your message did not reach the game.',
};

async function hint(message: Message, reason: string): Promise<void> {
  const line = HINTS[reason];
  if (!line || !message.channel.isSendable()) return;
  const sent = await message.channel.send({
    content: line().replace('{id}', message.author.id),
    allowedMentions: { users: [message.author.id] },
  });
  setTimeout(() => void sent.delete().catch(() => undefined), HINT_MS);
}

export function startRelay(client: Client): void {
  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot || message.webhookId || !message.inGuild()) return;
    if (!channelToServer.has(message.channelId)) return;
    // cleanContent turns mentions and custom emoji into plain :name: text.
    const text = message.cleanContent.trim();
    if (!text) return; // attachments only: the game cannot show them
    try {
      const result = await api.guildChat(message.author.id, message.channelId, text);
      if (!result.ok) await hint(message, result.reason);
    } catch (error) {
      console.error(error instanceof ApiError ? error.message : error);
      await hint(message, 'game_unavailable').catch(() => undefined);
    }
  });
}
