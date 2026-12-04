import { REST, Routes } from 'discord.js';
import { talescoCommand } from './commands.js';
import { config } from './config.js';

/** Registers the slash commands globally (every server the bot is in). */
const rest = new REST().setToken(config.discord.token);
await rest.put(Routes.applicationCommands(config.discord.clientId), { body: [talescoCommand.toJSON()] });
console.log('Slash commands registered.');
