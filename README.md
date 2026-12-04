# TalesCO Community Bot

The official **Tales of Conquer** bot for your own Discord server: it links
your community to the game, so what happens in TalesCO shows up where your
players already talk.

**[➕ Add the bot to your server](https://discord.com/oauth2/authorize?client_id=1578482723926843633&scope=bot+applications.commands&permissions=805374976&integration_type=0)**

Open source: read exactly what it does, check it is safe, and help improve it
(see [Contributing](#contributing)).

## Features

| Feature | Status |
|---|---|
| **Guild chat** — your guild's in-game chat in a channel of your server, both ways, with Guild Member and Guild Leader roles that follow the game | Available |
| More game features for your server | Coming |

## Guild chat

Every guild starts with a private guild chat channel in the official TalesCO
Discord server. With this bot, the guild leader can move that chat into the
guild's own server instead — and move it back at any time.

- Every line of guild chat in the game appears in a channel of your server,
  posted under the speaking character's name and face.
- Guild members answer from Discord and their message reaches guild chat in
  the game, under their own character's name.
- Two roles follow the game: **Guild Member** for everyone whose linked
  character is in the guild, **Guild Leader** for the guild leader. Joining,
  leaving or being kicked in the game moves the roles within seconds.

### Set it up for your guild

1. **Link your Discord** to your TalesCO account on the website (your profile,
   Discord tab). Every member who wants to chat from Discord does this once.
2. **[Add the bot](https://discord.com/oauth2/authorize?client_id=1578482723926843633&scope=bot+applications.commands&permissions=805374976&integration_type=0)** to your server. You need the *Manage Server*
   permission in that server.
3. **Pick a channel** for guild chat — any text channel; create one first if
   you like. Then, as the **guild leader** in the game, run:

   ```
   /talesco connect channel:#your-channel
   ```

   and press **Connect**. The channel becomes private to the two roles (and
   your admins), and your guild's channel in the official TalesCO server is
   removed: your guild chat now lives here.

That's it. Rename the channel and the roles as you like: the bot follows
them by id and never renames anything.

### Commands

All commands need the *Manage Server* permission.

| Command | What it does |
|---|---|
| `/talesco connect channel:#x` | Moves your guild chat to this server (guild leader only). Run it again to move to another channel. |
| `/talesco disconnect` | Moves your guild chat back to the official TalesCO server. This channel and its history stay; the two roles are removed. |
| `/talesco status` | Shows the connected guild, channel and roles, and warns about missing permissions. |

### Good to know

- Guild chat lives in one place at a time: the official TalesCO server, or
  your own. One guild per server, one server per guild.
- Your **Discord character** (chosen on your website profile) is the one that
  counts: its guild decides your roles and it speaks for you.
- Only members whose Discord character is in the guild can post into the
  game; others get a short hint that disappears.
- If the bot is removed from your server, or the guild chat channel is
  deleted, your guild chat goes back to the official TalesCO server. Run
  `/talesco connect` again to bring it back here.
- If the guild is disbanded in the game, guild chat is disconnected. Deleted roles or the webhook
  are put back on their own.
- Keep the bot's role **above** Guild Member and Guild Leader in your role
  list, so it can hand them out.

## Permissions

The bot asks for as little as it can. These are what guild chat needs; a new
feature that needs more will say so before you grant it.


| Permission | Why |
|---|---|
| View Channels | Read the guild chat channel. |
| Send Messages | Post the short hints when a message cannot reach the game. |
| Read Message History | Open the channel's history to the guild roles (a bot can only grant what it holds). |
| Manage Roles | Create the two roles, give and take them, and make the channel private to them. |
| Manage Webhooks | Game messages are posted through a webhook in the channel. |

It never creates, renames or deletes channels, and never touches any role
it did not create.

It also uses two privileged gateway intents: **Message Content** (to read
what members type in the guild chat channel, and nothing else) and
**Server Members** (to give the roles when someone joins).

## What it reads and stores

- Messages in the connected guild chat channel only, to relay them to the
  game. Messages elsewhere are ignored.
- Your server's id, the channel id, the two role ids and the webhook, so the
  game knows where to post. Disconnecting removes them.
- Discord user ids, only to look up whether a member's Discord is linked to
  a character in the guild.

## Privacy and safety

- The bot reads **only** the guild chat channel you connect. It never reads
  any other channel, direct messages, or your members' presence.
- It stores no message: each line is passed to the game and forgotten.
- It holds no password and no game account data. Members link their Discord
  on the TalesCO website, never through the bot.
- It can't moderate, kick, ban, or change your server: it only manages its
  own two roles, the connected channel's permissions for them, and its own
  webhook.
- Disconnect or remove the bot at any time: its roles and webhook go away,
  your channel and its history stay.
- All of it is in this repository: what you read here is what runs.

## Contributing

Issues and pull requests are welcome, from bug reports to new features for
community servers. Keep pull requests small and focused, describe what they
change and why, and make sure `yarn typecheck` passes. Never put a token,
host or other secret in a commit: deployment values live only in
`config.json`, which is not tracked.

## Running it yourself (development)

Requires Node.js 22+.

```
cp config.template.json config.json   # fill in your own values
yarn install
yarn build
yarn deploy-commands                  # register the slash commands
yarn invite-url                       # print the install link
yarn start
```

`config.json` holds every secret and endpoint and is never committed. With
Docker, mount it at `/app/config.json`.

## License

MIT
