# Installing the TalesCO Community Bot

Guild chat in your own Discord server, set up in 5 steps (about 5 minutes).
Back to the [README](../README.md).

## Before you start

| You need | Where |
|---|---|
| A TalesCO account on the website | [talesco.net](https://talesco.net) |
| To be the **guild leader** in the game | in the game |
| A Discord server where you have **Manage Server** (or are the owner) | Discord |

## Step 1: Link your Discord to your TalesCO account

1. Sign in on [talesco.net](https://talesco.net) and open your **[profile](https://talesco.net/profile)**.
2. Open the **Discord** tab and press **Link Discord**. Sign in to Discord
   and allow it.
3. On the same tab, set your **Discord character** to the character that
   **leads your guild**. That character is the one the bot checks.

## Step 2: Add the bot to your server

1. Open the install link: **[➕ Add the TalesCO Community Bot](https://discord.com/oauth2/authorize?client_id=1578482723926843633&scope=bot+applications.commands&permissions=805374976&integration_type=0)**
2. Pick your server in the list and press **Continue**.
3. Leave every permission checked and press **Authorize**.

![Discord's add-app window: pick your server and press Continue](images/1-add-bot.png)

The bot now shows in your server's member list.

## Step 3: Create the guild chat channel

In your server, create a **text channel** for guild chat, for example
`#guild-chat`. You do not need to set any permission on it: the bot makes it
private in the next step.

## Step 4: Connect your guild

1. In any channel of your server, type:

   ```
   /talesco connect channel:#guild-chat
   ```

   Typing `/talesco` shows the bot's commands. Pick **connect**:

   ![The /talesco commands](images/2-commands.png)

   Then pick your channel from the list Discord shows:

   ![/talesco connect with the channel picked](images/3-connect.png)
2. The bot shows what will happen. Press **Connect &lt;your guild&gt;**.
3. You get: *"&lt;your guild&gt; guild chat is now in #guild-chat."*

What just happened:

- Two roles were created: **Guild Member** and **Guild Leader**.
- `#guild-chat` became private to those two roles (and your admins).
- Your guild's channel in the official TalesCO server was removed: your
  guild chat now lives here.

## Step 5: Check it works

1. Run `/talesco status`. It shows your guild, the channel and the two
   roles, with no ⚠️ warning.
2. Say something in guild chat in the game: it appears in `#guild-chat`.
3. Type in `#guild-chat`: it appears in guild chat in the game.

![The private #guild-chat channel with the two roles, a line from the game and a line from Discord](images/4-guild-chat.png)

Lines from the game are posted under the character's name (tagged APP);
lines typed in Discord show under the member's Discord name.

## For your guild members

Each member who wants to chat from Discord does this once:

1. **Join your Discord server.**
2. On [talesco.net](https://talesco.net) → **[profile](https://talesco.net/profile)** → **Discord** tab:
   link their Discord and set their **Discord character** to their character
   in your guild.

They get the **Guild Member** role on their own within a minute, and lose it
if they leave the guild in the game. Nobody hands out roles by hand.

## If something goes wrong

| The bot says | What to do |
|---|---|
| *Link your Discord to your TalesCO account first* | Do [Step 1](#step-1-link-your-discord-to-your-talesco-account). |
| *Your Discord character is not in a guild* | On your profile's Discord tab, pick the character that is in the guild. |
| *Only the guild leader can connect a guild* | Your Discord character must be the guild **leader**. Pick that character on your profile. |
| *Your guild is already connected to another Discord server* | Run `/talesco disconnect` in that other server first. |
| *This server is already connected to another guild* | One guild per server: use another server, or disconnect the other guild here. |
| *The bot is missing: …* | Re-add the bot with the [install link](https://discord.com/oauth2/authorize?client_id=1578482723926843633&scope=bot+applications.commands&permissions=805374976&integration_type=0) and keep every permission checked. |
| *Move the bot's role above …* | Server Settings → Roles: drag the bot's role **above** Guild Member and Guild Leader. |
| `/talesco` does not show up | Wait a minute and restart Discord. You also need **Manage Server**. |
| Members do not get the role | Check they did the [member steps](#for-your-guild-members) with a character that is in the guild. |

To move your guild chat back to the official TalesCO server at any time, run
`/talesco disconnect`. Your channel and its history stay here.

Rename the channel and the roles as you like: the bot follows them by id
and never renames anything.
