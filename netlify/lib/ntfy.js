// Push notifications via ntfy.sh, shared by every function that sends one.
//
// Anyone who knows an ntfy topic can read it and post to it, so the topic is a secret. The app
// creates a random one in Settings and it lives in the JSONBin record as `ntfyTopic`, never in
// this (public) repo.
const crypto = require("crypto");
const { readRecord } = require("./access");

// Used only until a private topic is created. Public, so never fall back to it on an error.
const OLD_PUBLIC_TOPIC = "tony-jarvis-2026-abc123";
const SITE_URL = "https://sprightly-bublanina-852280.netlify.app";

const topicFor = record => record?.ntfyTopic || process.env.NTFY_TOPIC || OLD_PUBLIC_TOPIC;
const createTopic = () => "gremlin-" + crypto.randomBytes(12).toString("hex");

// JSON publishing: titles/messages can carry emoji. (Header-based publishing crashed fetch,
// since HTTP headers can't hold non-Latin characters.)
const NTFY_PRIORITY = { min: 1, low: 2, default: 3, high: 4, urgent: 5 };
// record: the JSONBin record if already loaded; otherwise it's read here to find the topic.
// Throws without sending if the record can't be read. Returns the topic used.
async function sendNtfy({ title, message, priority = "default", tags = ["bell"], click = SITE_URL }, record) {
  const topic = topicFor(record || await readRecord());
  const res = await fetch("https://ntfy.sh/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, title, message, priority: NTFY_PRIORITY[priority] || 3, tags, click }),
  });
  if (!res.ok) throw new Error(`ntfy ${res.status}: ${await res.text()}`);
  return topic;
}

module.exports = { sendNtfy, createTopic };
