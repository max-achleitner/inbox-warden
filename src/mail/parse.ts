import { simpleParser, type ParsedMail } from "mailparser";

/**
 * Parse a raw message. `skipHtmlToText` stops mailparser from filling `text` of an HTML-only mail with its own
 * html-to-text run (hidden text included, which `fullText` would take for a text part) and from failing with
 * "Failed to parse HTML" on deeply nested HTML. For HTML-only mail `text` is "".
 *
 * mailparser is pinned exactly because its bundled nodemailer decides which address a header names. From 3.15.8 on
 * (nodemailer 11) an address with a zero-width character comes back empty: Claude would no longer see the
 * look-alike, and a reply would skip such a Reply-To without a note.
 */
export function parseMail(raw: Buffer): Promise<ParsedMail> {
  return simpleParser(raw, { skipHtmlToText: true });
}
