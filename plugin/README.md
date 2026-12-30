# Inbox Warden — Claude Code plugin

Lets Claude search, read, sort and draft email in one mailbox over IMAP and SMTP (Gmail, GMX, Web.de, IONOS, iCloud
or your own mail server) and adds three skills: `inbox-triage`, `reply-drafting`, `mailbox-cleanup`.

## Install

Requires [Node.js](https://nodejs.org) 20.19 or newer.

    claude plugin marketplace add max-achleitner/inbox-warden
    claude plugin install inbox-warden@achleitner

Then run `/plugin`, open **Installed**, select **Inbox Warden** and choose **Configure**. Only the email address and
the password are required (Gmail, iCloud and Yahoo need an app password).

By default Claude may read and sort mail and create drafts. Sending and moving mail to the Trash are off until you
switch them on, and nothing is ever deleted permanently.

Microsoft 365 or Google Workspace sign-in, several mailboxes, or a self-signed server certificate: use the
[command-line version](https://github.com/max-achleitner/inbox-warden#readme) instead of this plugin.

## What the plugin runs, sends and stores

- **Runs** the open-source npm package [`inbox-warden`](https://www.npmjs.com/package/inbox-warden) on your computer
  with `npx`, pinned to the exact version of this plugin. npm downloads it and its dependencies on the first start.
- **Connects** to your mail provider's IMAP and SMTP servers with the address and password you enter. For an address
  it does not know, it looks up the servers online first: DNS, `autoconfig.<your domain>` (receives your email address)
  and Mozilla's `autoconfig.thunderbird.net` (receives only the domain). **Advanced: don't look up servers online**
  switches that off.
- **Sends** no data to the author: no telemetry, no analytics. The mail Claude reads becomes part of your conversation
  with Claude.
- **Stores** the password in Claude Code's credential store and a local audit log (metadata, no message text) in
  `~/.imap-mcp`.

[User guide](https://github.com/max-achleitner/inbox-warden/blob/master/docs/guide/en/README.md) ·
[Privacy](https://github.com/max-achleitner/inbox-warden/blob/master/PRIVACY.md) ·
[Security](https://github.com/max-achleitner/inbox-warden/blob/master/SECURITY.md) ·
[Support](https://github.com/max-achleitner/inbox-warden/issues)
