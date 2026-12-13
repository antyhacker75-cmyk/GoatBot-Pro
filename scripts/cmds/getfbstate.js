const fs = require("fs-extra");
const path = require("path");

module.exports = {
  config: {
    name: "getfbstate",
    aliases: ["getstate", "getcookie"],
    version: "1.3",
    author: "NTKhang",
    countDown: 5,
    role: 2,
    description: {
      vi: "Lấy fbstate hiện tại",
      en: "Get current fbstate"
    },
    category: "owner",
    guide: {
      en: "   {pn}: get fbstate (appState)\n"
        + "   {pn} [cookies|cookie|c]: get fbstate with cookies format\n"
        + "   {pn} [string|str|s]: get fbstate with string format\n",
      vi: "   {pn}: get fbstate (appState)\n"
        + "   {pn} [cookies|cookie|c]: get fbstate dạng cookies\n"
        + "   {pn} [string|str|s]: get fbstate dạng string\n"
    }
  },

  langs: {
    vi: {
      success: "Đã gửi fbstate đến bạn, vui lòng kiểm tra tin nhắn riêng của bot",
      dmFailed: "Không thể gửi tin nhắn riêng. Đã gửi fbstate vào nhóm này thay thế.",
      completelyFailed: "Không thể gửi fbstate. Vui lòng thử lại hoặc kiểm tra quyền riêng tư của bot."
    },
    en: {
      success: "Sent fbstate to you, please check bot's private message",
      dmFailed: "Could not send a private message. Sent the fbstate to this group instead.",
      completelyFailed: "Failed to send fbstate. Please try again or check the bot's privacy settings."
    }
  },

  onStart: async function ({ message, api, event, args, getLang }) {
    let fbstate;
    let fileName;

    if (["cookie", "cookies", "c"].includes(args[0])) {
      fbstate = JSON.stringify(api.getAppState().map(e => ({
        name: e.key,
        value: e.value
      })), null, 2);
      fileName = "cookies.json";
    } else if (["string", "str", "s"].includes(args[0])) {
      fbstate = api.getAppState().map(e => `${e.key}=${e.value}`).join("; ");
      fileName = "cookiesString.txt";
    } else {
      fbstate = JSON.stringify(api.getAppState(), null, 2);
      fileName = "appState.json";
    }

    // 1. Make sure the tmp directory exists
    const tmpDir = path.join(__dirname, "tmp");
    fs.ensureDirSync(tmpDir);
    const pathSave = path.join(tmpDir, fileName);

    fs.writeFileSync(pathSave, fbstate);

    // 2. Try to DM the user first
    const sendToDM = () => {
      return new Promise((resolve, reject) => {
        api.sendMessage({
          body: fbstate,
          attachment: fs.createReadStream(pathSave)
        }, event.senderID, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    };

    try {
      await sendToDM();

      // DM succeeded
      if (event.senderID !== event.threadID) {
        message.reply(getLang("success"));
      }
      // The callback will clean up the file
      fs.unlinkSync(pathSave);
    } catch (dmError) {
      // DM failed — try the current thread if it's a group
      if (event.senderID !== event.threadID) {
        try {
          await new Promise((resolve, reject) => {
            api.sendMessage({
              body: fbstate,
              attachment: fs.createReadStream(pathSave)
            }, event.threadID, (err) => {
              if (err) reject(err);
              else resolve();
            });
          });

          message.reply(getLang("dmFailed"));
          fs.unlinkSync(pathSave);
        } catch (groupError) {
          // Both DM and group send failed
          message.reply(getLang("completelyFailed"));
          fs.unlinkSync(pathSave);
        }
      } else {
        // The command was used in a DM, and the DM itself is blocked
        message.reply(getLang("completelyFailed"));
        fs.unlinkSync(pathSave);
      }
    }
  }
};
