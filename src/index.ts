import { Client, Events, GatewayIntentBits } from 'discord.js';
import { api, ApiError } from './api.js';
import { handleCommand } from './commands.js';
import { config } from './config.js';
import { startEvents } from './events.js';
import { startRelay } from './relay.js';
import { forget, servers, startSync, syncMemberIn } from './sync.js';

/**
 * Intents: Guilds (servers, channels, roles), Guild Messages + Message
 * Content (read what members type in the guild chat channel), Guild
 * Members (give the roles the moment someone joins, and list members for
 * the periodic role check). Nothing else.
 */
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers],
});

client.once(Events.ClientReady, (ready) => {
  console.log(`Logged in as ${ready.user.tag}, in ${ready.guilds.cache.size} server(s).`);
  startSync(client);
  startEvents(client);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  try {
    await handleCommand(interaction);
  } catch (error) {
    console.error('Command:', error);
  }
});

// Someone joined a connected server: their roles at once.
client.on(Events.GuildMemberAdd, async (member) => {
  if (member.user.bot || !servers.has(member.guild.id)) return;
  try {
    await syncMemberIn(member.guild, await api.member(member.id));
  } catch (error) {
    console.error(error instanceof ApiError ? error.message : error);
  }
});

// The bot was removed from a server: its guild chat is disconnected.
client.on(Events.GuildDelete, async (guild) => {
  if (!servers.has(guild.id)) return;
  try {
    await api.disconnect(guild.id);
    forget(guild.id);
    console.log(`Removed from server ${guild.id}: disconnected.`);
  } catch (error) {
    console.error(error instanceof ApiError ? error.message : error);
  }
});

startRelay(client);
void client.login(config.discord.token);
