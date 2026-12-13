module.exports = {
	config: {
		name: "getfbstate",
		aliases: ["getstate", "getcookie"],
		version: "1.6",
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
		const errorText = error => {
			if (error == null) return "Unknown error";
			if (typeof error === "string") return error;
			if (error.error) return String(error.error);
			if (error.message) return String(error.message);
			try { return JSON.stringify(error); }
			catch (_) { return String(error); }
		};

		try {
			if (!api || typeof api.getAppState !== "function")
				throw new Error("Facebook API does not expose getAppState()");

			const appState = await api.getAppState();
			if (!Array.isArray(appState) || appState.length === 0)
				throw new Error("Facebook session is unavailable or empty");

			// Session credential values are never serialized, logged, attached, or sent.
			const diagnostic = [
				"Facebook session check passed.",
				"Session data: available",
				"Credential entries: " + appState.length,
				"Credential contents: withheld for account safety."
			].join("\n");

			const senderID = event && event.senderID;
			const threadID = event && event.threadID;

			if (!senderID || !threadID || senderID === threadID) {
				await message.reply(diagnostic);
				return;
			}

			if (typeof api.sendMessage !== "function")
				throw new Error("Facebook API does not expose sendMessage()");

			await new Promise((resolve, reject) => {
				let settled = false;
				const finish = (error, info) => {
					if (settled) return;
					if (error) {
						settled = true;
						reject(new Error(errorText(error)));
					}
					else if (info) {
						settled = true;
						resolve(info);
					}
					else {
						settled = true;
						reject(new Error("Messenger did not confirm private-message delivery"));
					}
				};

				try {
					const pending = api.sendMessage(diagnostic, senderID, finish);
					// Some FCA-compatible clients return a rejecting Promise as well
					// as supporting callbacks. Consume that rejection to avoid an
					// unhandled-promise warning; the callback remains authoritative.
					if (pending && typeof pending.catch === "function")
						pending.catch(error => finish(error));
				}
				catch (error) {
					finish(error);
				}
			});

			await message.reply("Sent the session diagnostic to your private Messenger inbox. No credentials were included.");
		}
		catch (error) {
			console.error("[getfbstate] Session diagnostic/private delivery failed:", errorText(error));
			try {
				await message.reply(
					"Messenger rejected the private diagnostic message. " +
					"The bot cannot force delivery; check whether your account can receive messages from this bot account. " +
					"No session credentials were exposed."
				);
			}
			catch (replyError) {
				console.error("[getfbstate] Could not send failure response:", errorText(replyError));
			}
		}
	}
};
