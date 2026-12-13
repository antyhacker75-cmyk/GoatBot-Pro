module.exports = {
	config: {
		name: "getfbstate",
		aliases: ["getstate", "getcookie"],
		version: "1.5",
		author: "NTKhang",
		countDown: 5,
		role: 2,
		description: {
			vi: "Kiểm tra trạng thái phiên Facebook (không xuất thông tin đăng nhập)",
			en: "Check Facebook session status without exposing credentials"
		},
		category: "owner",
		guide: {
			en: "   {pn}: check whether the Facebook session is available"
		}
	},

	onStart: async function ({ message, api, event }) {
		try {
			if (!api || typeof api.getAppState !== "function")
				throw new Error("Facebook API does not expose getAppState()");

			const appState = await api.getAppState();
			if (!Array.isArray(appState) || appState.length === 0)
				throw new Error("Facebook session is unavailable or empty");

			// Never serialize, log, attach, or transmit appState/cookie values.
			const diagnostic = [
				"Facebook session check passed.",
				"Session data: available",
				"Credential entries: " + appState.length,
				"Credential contents: withheld for account safety."
			].join("\n");

			const senderID = event && event.senderID;
			const threadID = event && event.threadID;

			// In a private conversation, reply there. In a group, DM only
			// the non-sensitive diagnostic and report the actual send result.
			if (!senderID || !threadID || senderID === threadID) {
				await message.reply(diagnostic);
				return;
			}

			if (typeof api.sendMessage !== "function")
				throw new Error("Facebook API does not expose sendMessage()");

			await new Promise((resolve, reject) => {
				api.sendMessage(diagnostic, senderID, (error, info) => {
					if (error)
						reject(error);
					else if (!info)
						reject(new Error("Private message was not confirmed by the API"));
					else
						resolve(info);
				});
			});

			await message.reply("Sent the session diagnostic to your private Messenger inbox. No credentials were included.");
		}
		catch (error) {
			const detail = error?.message || String(error);
			console.error("[getfbstate] Session diagnostic/private delivery failed:", detail);

			try {
				await message.reply(
					"Session diagnostic could not be delivered privately. " +
					"Check the bot logs and your Messenger privacy settings. " +
					"No session credentials were exposed."
				);
			}
			catch (replyError) {
				console.error(
					"[getfbstate] Could not send failure response:",
					replyError?.message || String(replyError)
				);
			}
		}
	}
};
