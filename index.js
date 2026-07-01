require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  SlashCommandBuilder,
} = require("discord.js");

const PREFIX = ">check";
const usePrefixCommand = process.env.ENABLE_PREFIX_COMMAND === "true";

function toCheckedName(currentName) {
  let base = currentName;

  if (base.startsWith("❌")) {
    base = base.slice("❌".length);
  } else if (base.startsWith("✅")) {
    base = base.slice("✅".length);
  }

  return `✅${base}`;
}

async function markChannelChecked(channel, userTag, respond) {
  const newName = toCheckedName(channel.name);

  if (newName === channel.name) {
    await respond("This channel is already marked as checked.");
    return;
  }

  try {
    await channel.setName(newName, `Marked checked by ${userTag}`);
    await respond(`Renamed channel to **${newName}**`, true);
  } catch (error) {
    console.error("Failed to rename channel:", error);
    await respond(
      "Could not rename this channel. Make sure the bot has **Manage Channels** permission."
    );
  }
}

const intents = [GatewayIntentBits.Guilds];
if (usePrefixCommand) {
  intents.push(
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  );
}

const client = new Client({ intents });

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);

  const commands = [
    new SlashCommandBuilder()
      .setName("check")
      .setDescription("Mark this channel as checked (✅channel-name)"),
  ].map((command) => command.toJSON());

  const rest = new REST().setToken(process.env.DISCORD_TOKEN);

  try {
    await rest.put(Routes.applicationCommands(readyClient.user.id), {
      body: commands,
    });
    console.log("Registered /check command.");
  } catch (error) {
    console.error("Failed to register slash commands:", error);
  }

  if (usePrefixCommand) {
    console.log("Prefix command >check is enabled.");
  } else {
    console.log("Use /check in chat (or set ENABLE_PREFIX_COMMAND=true for >check).");
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "check") {
    return;
  }

  if (!interaction.guild || !interaction.channel) {
    await interaction.reply({
      content: "This command only works in server channels.",
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  await markChannelChecked(
    interaction.channel,
    interaction.user.tag,
    async (message, success) => {
      await interaction.editReply({
        content: success ? `✅ ${message}` : message,
      });
    }
  );
});

if (usePrefixCommand) {
  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot) return;
    if (!message.content.trim().toLowerCase().startsWith(PREFIX)) return;
    if (!message.guild || !message.channel.isTextBased()) return;

    await markChannelChecked(
      message.channel,
      message.author.tag,
      async (text, success) => {
        if (success) {
          await message.react("✅");
        } else {
          await message.reply(text);
        }
      }
    );
  });
}

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error("Missing DISCORD_TOKEN in .env");
  process.exit(1);
}

client.login(token);
