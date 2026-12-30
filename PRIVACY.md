# Privacy notice — Inbox Warden

*Last updated: 2026-12-30*

Inbox Warden is software that runs on your own computer (or on your own server, if you host the HTTP version). It is not a service: the author does not operate servers for it and receives no data from it.

## What the software accesses

- **Your mailbox**, through the IMAP and SMTP servers you configure, with the permissions you grant (read, write, send, delete).
- **Your credentials**: a password or app password is stored encrypted by Claude Desktop (extension) or in your operating system's keychain (command-line version). Microsoft 365 and Google Workspace sign-ins store a refresh token in the operating system's keychain.
- **Files** only in folders you explicitly allow for attachments.

## Network connections

- Your IMAP and SMTP servers.
- Microsoft's or Google's sign-in endpoints, only when you use that sign-in method.
- **Server detection**, only when the server fields are empty and Inbox Warden does not already know your provider: a DNS lookup of your domain's mail servers and, if that does not identify the provider, requests to `autoconfig.<your domain>`, which receives your full email address, and then, if needed, to Mozilla's `autoconfig.thunderbird.net`, which receives only your email domain. None of them receives your password or your mail. Turn on "Advanced: don't look up servers online" (or set `IMAP_MCP_NO_AUTOCONFIG=1`) and enter the servers yourself to avoid them.

## Where email content goes

When Claude uses a tool, the requested email content (for example a search result or a message body) is passed to the AI application you are using — for Claude, that is Anthropic. Anthropic's handling of that data is governed by your agreement with Anthropic (see https://www.anthropic.com/legal). Inbox Warden itself sends email content nowhere else.

## What is stored locally

- Configuration (`~/.imap-mcp/config.json`, no passwords).
- An audit log of actions that change or send mail (time, account, action, folder, message IDs, recipients). It contains no message bodies or attachments.
- Rate-limit counters.
- While the server runs: keyed hashes of the email addresses and domains that appeared in mail Claude read, for 24 hours, in memory only (never on disk), so it can warn about recipients that only an email suggested.

## What is never collected

No telemetry, no usage statistics, no crash reports, no tracking.

## Contact

Questions: open an issue at https://github.com/max-achleitner/inbox-warden/issues.

---

**Kurzfassung (Deutsch):** Inbox Warden läuft auf Ihrem eigenen Rechner. Der Autor betreibt keine Server und erhält keine Daten. Die Software greift mit den von Ihnen erteilten Rechten auf Ihr Postfach zu. E-Mail-Inhalte, die Claude abruft, gehen an die genutzte KI-Anwendung (bei Claude: Anthropic). Sind die Serverfelder leer und ist der Anbieter nicht schon bekannt, sucht Inbox Warden die Server online: Ihre Maildomain geht an DNS und, falls nötig, an Mozillas Autoconfig-Dienst, Ihre vollständige E-Mail-Adresse an `autoconfig.<Ihre Domain>`; das Passwort geht an keinen davon. Das lässt sich abschalten. Lokal gespeichert werden nur Konfiguration, ein Prüfprotokoll ohne Nachrichteninhalte und Zähler für Versandlimits. Keine Telemetrie.
