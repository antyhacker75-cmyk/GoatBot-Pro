module.exports = {
	config: {
		name: "getfbstate",
		aliases: ["getstate", "getcookie"],
		version: "1.3",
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
		const reply = async (text) => {
			try {
				await message.reply(text);
			}
			catch (error) {
				console.error("[getfbstate] Could not send command response:", error?.message || error);
			}
		};

		try {
			if (!api || typeof api.getAppState !== "function")
				throw new Error("Facebook API does not expose getAppState()");

			const appState = api.getAppState();
			if (!Array.isArray(appState) || appState.length === 0)
				throw new Error("Facebook session is unavailable or empty");

			// Never serialize, log, attach, or transmit appState/cookie values.
			const diagnostic = [
				"Facebook session check passed.",
				"Session data: available",
				"Credential entries: " + appState.length,
				"Credential contents: withheld for account safety."
			].join("\n");

			// In a group, send only the non-sensitive diagnostic to the command user.
			if (String(event.senderID) !== String(event.threadID)) {
				await new Promise((resolve, reject) => {
					let settled = false;
					const finish = (error) => {
						if (settled) return;
						settled = true;
						if (error) reject(error);
						else resolve();
					};

					try {
						const result = api.sendMessage(
							{ body: diagnostic },
							event.senderID,
							(error) => finish(error)
						);
						if (result && typeof result.then === "function")
							result.then(() => finish(), finish);
					}
					catch (error) {
						finish(error);
					}
				});

				await reply("Session check completed. A non-sensitive diagnostic was sent to your private chat.");
			}
			else {
				await reply(diagnostic);
			}
		}
		catch (error) {
			console.error("[getfbstate] Session diagnostic failed:", error?.message || error);
			await reply("Facebook session check failed. The session may be unavailable, expired, or the message could not be delivered. Check the bot logs for the error details. No session credentials were exposed.");
		}
	}
};
