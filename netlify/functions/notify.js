// Netlify function — sends a push notification via ntfy.sh
// Called from the app (URL-callable). Must NOT have a schedule: scheduled
// functions can't be invoked by URL. The 8pm Evening Review lives in evening-checkin.js.

const { checkAccess } = require("../lib/access");

const { sendNtfy } = require("../lib/ntfy");
exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }

  const access = await checkAccess(event);
  if (!access.ok) {
    return { statusCode: access.status, body: JSON.stringify({ error: access.error }) };
  }

  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    body = { title: "G.R.E.M.L.I.N.", message: "You have a reminder." };
  }

  const title = body.title || "G.R.E.M.L.I.N.";
  const message = body.message || "Tap to open your dashboard.";
  const priority = body.priority || "default"; // min, low, default, high, urgent
  const tags = body.tags || ["bell"];
  const clickUrl = body.url || "https://sprightly-bublanina-852280.netlify.app";

  try {
    const topic = await sendNtfy({ title, message, priority, tags, click: clickUrl });
    return {
      statusCode: 200,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ ok: true, topic }),
    };
  } catch (e) {
    console.error("notify failed:", e.message);
    return {
      statusCode: 500,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ error: e.message }),
    };
  }
};
