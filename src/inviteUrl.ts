import { OAuth2Scopes } from 'discord.js';
import { config } from './config.js';
import { REQUIRED_BITS } from './permissions.js';

/** Prints the install link with exactly the permissions the bot needs. */
const params = new URLSearchParams({
  client_id: config.discord.clientId,
  scope: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands].join(' '),
  permissions: REQUIRED_BITS.bitfield.toString(),
  integration_type: '0',
});
console.log(`Permissions integer: ${REQUIRED_BITS.bitfield}`);
console.log(`https://discord.com/oauth2/authorize?${params}`);
