/**
 * Contact form relay for jacksonkao97.github.io.
 *
 * Runs as a Google Apps Script web app on Jackson's Google account. After the
 * site's contact form has sent its message through Web3Forms, the browser also
 * POSTs it here, and this script:
 *   1. posts it to a Discord channel through a webhook, and
 *   2. sends the visitor a short auto-reply from Jackson's Gmail.
 *
 * The Discord webhook URL is kept in Script Properties (DISCORD_WEBHOOK_URL),
 * never in the site's code. Setup steps are in README.md next to this file.
 *
 * The web app URL is public (it ships in the site's JavaScript), so anyone can
 * call it. To stop it being used to spam strangers or the Discord channel:
 *   - the auto-reply never repeats what the visitor wrote (only a plain first
 *     name), so it can't carry someone else's text to a stranger;
 *   - each address gets at most one auto-reply a day;
 *   - there are daily caps on auto-replies and on Discord posts;
 *   - Discord mentions (@everyone, @here, users, roles) are switched off.
 */

// ---- Settings you may want to change ---------------------------------------

const SENDER_NAME = "Jackson Kao";
const SITE_URL = "https://jacksonkao97.github.io";
const AUTO_REPLY_SUBJECT = "Thanks for getting in touch";
const AUTO_REPLY_TEXT = [
  "Thanks for your message. This is an automatic reply to let you know it reached me, and I'll get back to you as soon as I can.",
  "",
  "If you need to add anything, just reply to this email.",
];

// Gmail lets a personal Apps Script send to about 100 recipients a day.
const MAX_AUTO_REPLIES_PER_DAY = 50;
const MAX_DISCORD_POSTS_PER_DAY = 100;

// Must match src/constants/contact.js on the site.
const REASONS = [
  "Job opportunity",
  "Freelance or project work",
  "Collaboration",
  "Just saying hi",
  "Other",
];

// ---- Web app ---------------------------------------------------------------

function doPost(e) {
  try {
    const submission = parseSubmission(e);
    if (submission) handleSubmission(submission);
  } catch (err) {
    console.error(err);
  }
  // Always answer the same way, so a caller learns nothing from the reply.
  return ContentService.createTextOutput("ok");
}

function doGet() {
  return ContentService.createTextOutput("Contact relay is running.");
}

// Returns the cleaned submission, or null when it should be ignored.
function parseSubmission(e) {
  const data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  if (data.botcheck) return null; // honeypot ticked: a bot

  const submission = {
    name: clean(data.name, 100),
    email: clean(data.email, 254).toLowerCase(),
    reason: clean(data.reason, 50),
    message: clean(data.message, 3500),
  };
  if (
    !submission.name ||
    !submission.message ||
    !REASONS.includes(submission.reason) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submission.email)
  ) {
    return null;
  }
  return submission;
}

function handleSubmission(submission) {
  // One request at a time, so the daily counters stay correct.
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const usage = loadUsage();

    if (usage.discord < MAX_DISCORD_POSTS_PER_DAY) {
      usage.discord++;
      postToDiscord(submission);
    }

    if (
      usage.replies < MAX_AUTO_REPLIES_PER_DAY &&
      !usage.repliedTo.includes(submission.email)
    ) {
      usage.replies++;
      usage.repliedTo.push(submission.email);
      saveUsage(usage); // count it even if sending throws
      sendAutoReply(submission);
    }

    saveUsage(usage);
  } finally {
    lock.releaseLock();
  }
}

// ---- Discord ---------------------------------------------------------------

// Returns a short description of what happened, for testRelay's log.
function postToDiscord({ name, email, reason, message }) {
  // Trim: a pasted URL often brings a space or line break with it.
  const url = (
    PropertiesService.getScriptProperties().getProperty(
      "DISCORD_WEBHOOK_URL"
    ) || ""
  ).trim();
  if (!url) {
    const problem =
      "DISCORD_WEBHOOK_URL is not set. Add it under Project Settings > Script Properties, spelled exactly like that.";
    console.warn(problem);
    return problem;
  }
  if (
    !/^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\//.test(
      url
    )
  ) {
    const problem =
      "DISCORD_WEBHOOK_URL doesn't look like a Discord webhook URL. It should start with https://discord.com/api/webhooks/";
    console.warn(problem);
    return problem;
  }

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    muteHttpExceptions: true,
    payload: JSON.stringify({
      username: "Portfolio contact form",
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: reason,
          description: message,
          color: 0x111111,
          fields: [
            { name: "Name", value: name, inline: true },
            { name: "Email", value: email, inline: true },
          ],
          timestamp: new Date().toISOString(),
        },
      ],
    }),
  });

  const status = response.getResponseCode();
  if (status >= 300) {
    const problem = `Discord answered ${status}: ${response.getContentText().slice(0, 500)}`;
    console.error(problem);
    return problem;
  }
  return `Posted to Discord (status ${status}).`;
}

// ---- Auto-reply ------------------------------------------------------------

function sendAutoReply({ name, email }) {
  const greeting = firstName(name) ? `Hi ${firstName(name)},` : "Hi,";
  const body = [
    greeting,
    "",
    ...AUTO_REPLY_TEXT,
    "",
    SENDER_NAME,
    SITE_URL,
  ].join("\n");

  MailApp.sendEmail({
    to: email,
    subject: AUTO_REPLY_SUBJECT,
    body,
    name: SENDER_NAME,
  });
}

// The first word of the name, only when it looks like a name (letters,
// apostrophes and hyphens, at most 30 characters). Anything else, such as a
// link or a sentence typed into the name field, gets a plain "Hi,".
function firstName(name) {
  const first = String(name).trim().split(/\s+/)[0] || "";
  return /^[\p{L}\p{M}'’-]{1,30}$/u.test(first) ? first : "";
}

// ---- Daily usage, kept in Script Properties --------------------------------

function today() {
  return Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    "yyyy-MM-dd"
  );
}

function loadUsage() {
  const saved = PropertiesService.getScriptProperties().getProperty("usage");
  const usage = saved ? JSON.parse(saved) : null;
  if (usage && usage.day === today()) return usage;
  return { day: today(), discord: 0, replies: 0, repliedTo: [] };
}

function saveUsage(usage) {
  PropertiesService.getScriptProperties().setProperty(
    "usage",
    JSON.stringify(usage)
  );
}

// ---- Helpers ---------------------------------------------------------------

function clean(value, maxLength) {
  return String(value == null ? "" : value)
    .trim()
    .slice(0, maxLength);
}

// Run this from the editor (select it, then Run) to grant permissions and
// check that Discord and the auto-reply work. It skips the daily limits, sends
// the auto-reply to your own address, and prints what happened in the
// Execution log at the bottom of the editor.
function testRelay() {
  const sample = {
    name: "Test",
    email: Session.getEffectiveUser().getEmail(),
    reason: "Just saying hi",
    message: "This is a test from the Apps Script editor.",
  };
  console.log(`Discord: ${postToDiscord(sample)}`);
  try {
    sendAutoReply(sample);
    console.log(`Auto-reply: sent to ${sample.email}.`);
  } catch (err) {
    console.error(`Auto-reply failed: ${err}`);
  }
}
