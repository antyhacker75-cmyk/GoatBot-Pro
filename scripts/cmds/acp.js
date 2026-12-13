const moment = require("moment-timezone");

function normalizeApiResponse(response) {
  if (response && typeof response === "object") {
    // FCA-compatible clients may already return parsed JSON.
    if (typeof response.body === "string") {
      try { return JSON.parse(response.body); }
      catch (_) { return response; }
    }
    return response;
  }
  if (typeof response === "string") {
    return JSON.parse(response);
  }
  throw new Error("Facebook API returned an empty or unsupported response");
}

module.exports = {
  config: {
    name: "accept",
    aliases: ["acp"],
    version: "1.1",
    author: "Loid Butter",
    countDown: 8,
    role: 2,
    shortDescription: "accept users",
    longDescription: "accept users",
    category: "Utility"
  },

  onReply: async function ({ message, Reply, event, api }) {
    const { author, listRequest, messageID } = Reply;
    if (author !== event.senderID) return;

    const args = event.body.trim().toLowerCase().split(/\s+/);
    clearTimeout(Reply.unsendTimeout);

    const action = args[0];
    if (action !== "add" && action !== "del") {
      return message.reply("Please select: add <number|all> or del <number|all>");
    }

    const targets = args[1] === "all"
      ? listRequest.map((_, index) => String(index + 1))
      : args.slice(1);

    if (!targets.length) {
      return message.reply("Please provide a request number or use all.");
    }

    const results = [];
    for (const target of targets) {
      const index = Number.parseInt(target, 10) - 1;
      const user = Number.isInteger(index) && index >= 0 ? listRequest[index] : null;

      if (!user || !user.node || !user.node.id) {
        results.push({ name: String(target), ok: false });
        continue;
      }

      const form = {
        av: api.getCurrentUserID(),
        fb_api_caller_class: "RelayModern",
        fb_api_req_friendly_name: action === "add"
          ? "FriendingCometFriendRequestConfirmMutation"
          : "FriendingCometFriendRequestDeleteMutation",
        doc_id: action === "add" ? "3147613905362928" : "4108254489275063",
        variables: JSON.stringify({
          input: {
            source: "friends_tab",
            actor_id: api.getCurrentUserID(),
            client_mutation_id: Math.random().toString(36).slice(2, 15),
            friend_requester_id: user.node.id
          },
          scale: 3,
          refresh_num: 0
        })
      };

      try {
        const raw = await api.httpPost("https://www.facebook.com/api/graphql/", form);
        const data = normalizeApiResponse(raw);
        results.push({
          name: user.node.name || user.node.id,
          ok: !data.errors
        });
      } catch (error) {
        results.push({
          name: user.node.name || user.node.id,
          ok: false
        });
        console.error("[acp] Request action failed:", error && error.message ? error.message : String(error));
      }
    }

    try { await api.unsendMessage(messageID); } catch (_) {}

    const completed = results.filter(item => item.ok);
    const failed = results.filter(item => !item.ok);
    const label = action === "add" ? "Accepted" : "Deleted";
    let output = completed.length
      ? `✅ ${label}: ${completed.length}\n${completed.map(item => item.name).join("\n")}`
      : "No requests were successfully processed.";

    if (failed.length) {
      output += `\n❌ Failed: ${failed.length}\n${failed.map(item => item.name).join("\n")}`;
    }

    return message.reply(output);
  },

  onStart: async function ({ event, api, commandName, message }) {
    try {
      const form = {
        av: api.getCurrentUserID(),
        fb_api_req_friendly_name: "FriendingCometRootContentQuery",
        fb_api_caller_class: "RelayModern",
        doc_id: "9103543533085580",
        variables: JSON.stringify({ scale: 3 })
      };

      const response = await api.httpPost("https://www.facebook.com/api/graphql/", form);
      const data = normalizeApiResponse(response);
      if (data && Array.isArray(data.errors) && data.errors.length) {
        throw new Error("Facebook GraphQL returned an error: " + data.errors.map(item => item.message || "Unknown GraphQL error").join("; "));
      }

      const listRequest = data?.viewer?.friend_requests?.edges;
      if (!Array.isArray(listRequest)) {
        const safeKeys = value => value && typeof value === "object" ? Object.keys(value).slice(0, 40) : [];
        console.error("[acp] Unexpected response structure:", {
          responseType: typeof response,
          responseKeys: safeKeys(response),
          bodyType: typeof response?.body,
          bodyKeys: safeKeys(response?.body),
          dataType: typeof data,
          dataKeys: safeKeys(data),
          nestedDataKeys: safeKeys(data?.data),
          viewerType: typeof data?.viewer,
          viewerKeys: safeKeys(data?.viewer),
          errors: Array.isArray(data?.errors) ? data.errors.slice(0, 3).map(item => ({
            message: String(item?.message || "Unknown").slice(0, 240),
            code: item?.code ?? null
          })) : []
        });
        return message.reply("Facebook returned an unexpected response structure. Check the safe [acp] diagnostic in Render logs.");
      }

      if (listRequest.length === 0) {
        return message.reply("No pending friend requests found.");
      }

      const now = moment().tz("Asia/Manila").format("DD/MM/YYYY HH:mm:ss");
      const lines = listRequest.map((user, index) => {
        const node = user && user.node || {};
        const url = typeof node.url === "string"
          ? node.url.replace("www.facebook", "fb")
          : "Unavailable";
        return [
          `${index + 1}. Name: ${node.name || "Unknown"}`,
          `ID: ${node.id || "Unavailable"}`,
          `URL: ${url}`,
          `Time: ${now}`
        ].join("\n");
      });

      const sent = await message.reply(
        `${lines.join("\n\n")}\n\nReply with: add <number|all> or del <number|all>`
      );

      if (!sent || !sent.messageID) {
        console.error("[acp] Could not register reply handler: reply message ID missing");
        return;
      }

      global.GoatBot.onReply.set(sent.messageID, {
        commandName,
        messageID: sent.messageID,
        listRequest,
        author: event.senderID,
        unsendTimeout: setTimeout(() => {
          api.unsendMessage(sent.messageID).catch(() => {});
        }, this.config.countDown * 1000)
      });
    } catch (error) {
      console.error("[acp] Failed to retrieve friend requests:",
        error && error.message ? error.message : String(error));
      return message.reply("Error retrieving friend request list. Check the bot logs.");
    }
  }
};
