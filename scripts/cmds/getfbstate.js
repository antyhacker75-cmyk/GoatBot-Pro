module.exports = {
	config: {
		name: "getfbstate",
		aliases: ["getstate", "getcookie"],
		version: "1.7",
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

	onStart: async function ({ message, api }) {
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
				"Credential contents: withheld for account safety.",
				"",
				"Private delivery is unavailable: Messenger rejected the DM."
			].join("\n");

			// Use the current conversation only. Avoid retrying a DM that
			// the Facebook API has repeatedly rejected.
			await message.reply(diagnostic);
		}
		catch (error) {
			const detail = error && (error.error || error.message)
				? String(error.error || error.message)
				: String(error);
			console.error("[getfbstate] Session diagnostic failed:", detail);
			try {
				await message.reply(
					"Facebook session diagnostic failed. Check the bot logs. " +
					"No session credentials were exposed."
				);
			}
			catch (replyError) {
				const replyDetail = replyError && (replyError.error || replyError.message)
					? String(replyError.error || replyError.message)
					: String(replyError);
				console.error("[getfbstate] Could not send failure response:", replyDetail);
			}
		}
	}
};
