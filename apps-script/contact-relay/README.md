# Contact form relay (Google Apps Script)

Free relay for the contact form's Discord notifications and auto-reply.
Web3Forms offers both only on its paid Pro plan.

The contact form sends each message to Web3Forms first (the email to
Jackson, as before). When that succeeds, the browser also posts the message
to this Apps Script web app, which:

- posts it to a Discord channel through a webhook, and
- emails the visitor a short auto-reply from Jackson's Gmail.

The site works the same without it: if `VITE_CONTACT_RELAY_URL` isn't set
at build time, the form skips this step.

`Code.gs` is the whole script. It does not deploy from this repo. Paste it
into the Apps Script editor; after any change here, paste it again and
redeploy (step 4).

## Costs and limits

- Apps Script, Gmail and Discord webhooks are free.
- Gmail lets a personal Apps Script send to about 100 recipients a day. The
  script caps auto-replies at 50 a day and Discord posts at 100 a day.
- Each address gets at most one auto-reply a day, and the auto-reply never
  repeats what the visitor wrote. This keeps the public web app URL from
  being used to send spam from your Gmail.

## Setup

1. **Discord webhook.** In Discord, open the channel's settings, then
   Integrations > Webhooks > New Webhook. Name it (for example "Portfolio"),
   then Copy Webhook URL. Treat this URL like a password: anyone with it can
   post to the channel.
2. **Create the script.** Go to https://script.google.com, signed in as the
   Gmail account that should send the auto-replies, and click New project.
   Name it "Portfolio contact relay". Replace everything in `Code.gs` with
   this folder's `Code.gs`, then save.
3. **Add the webhook URL.** Click Project Settings (the gear), scroll to
   Script Properties, then Add script property:
   - Property: `DISCORD_WEBHOOK_URL`
   - Value: the URL from step 1

   Save script properties.

4. **Deploy.** Click Deploy > New deployment. Click the gear next to "Select
   type" and pick Web app. Set:
   - Execute as: **Me**
   - Who has access: **Anyone**

   Click Deploy and allow the permissions Google asks for. It asks to send
   email as you and to connect to an external service (Discord). Google may
   warn that the app isn't verified: click Advanced, then Go to Portfolio
   contact relay. Copy the **Web app URL** (it ends in `/exec`).

5. **Test.** Back in the editor, pick `testRelay` in the function menu and
   click Run. The Execution log at the bottom says what happened to each
   part, and you should see a message in Discord and get the auto-reply in
   your own inbox. The test skips the daily limits, so you can run it again.
6. **Connect the site.** Add the Web app URL as a GitHub Actions variable
   named `VITE_CONTACT_RELAY_URL` (repo Settings > Secrets and variables >
   Actions > Variables > New repository variable). It is a variable, not a
   secret, because the URL is public in the site's JavaScript anyway. The
   next deploy picks it up. For local builds, put it in `.env.local`.

## Updating the script

Edit `Code.gs` here, paste it into the editor, then Deploy > Manage
deployments > edit (pencil) > Version: New version > Deploy. The URL stays
the same. Saving alone does not change what the live web app runs.

## If something goes wrong

The editor's Executions page lists every run with its logs. Common causes:

- Nothing in Discord: run `testRelay` and read its log. It says whether
  `DISCORD_WEBHOOK_URL` is missing or isn't a webhook URL, or what Discord
  answered (a 404 means the webhook was deleted).
- Changes to `Code.gs` don't reach the live web app until you redeploy
  (see "Updating the script"). `testRelay` always runs the saved code.
- Discord answers 429: Discord sometimes rate-limits Google's shared
  servers. It usually clears on its own.
- No auto-reply: that address already got one today, the daily cap was
  reached, or Gmail's daily sending limit was hit.
