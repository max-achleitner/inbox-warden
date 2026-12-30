import { describe, it, expect } from "vitest";
import { buildPdf, pdfLine } from "../../__tests__/helpers/pdf.js";
import { MAX_PDF_BYTES, PDF_SUPPORTED, pdfText } from "../pdf-text.js";

const LIMIT = { maxBytes: 100 * 1024 };

it.skipIf(PDF_SUPPORTED)("says on Node.js 20 that reading PDFs needs a newer version", async () => {
  await expect(pdfText(buildPdf([pdfLine("x")]), LIMIT)).rejects.toThrow(/needs Node\.js 22 or newer/);
});

describe.runIf(PDF_SUPPORTED)("pdfText", () => {
  it("reads lines, umlauts, table columns and pages", async () => {
    const pdf = buildPdf([
      [pdfLine("Rechnung für Müller"), pdfLine("Wartung", 730), pdfLine("1.234,50 EUR", 730, 300)].join("\n"),
      pdfLine("Seite zwei"),
    ]);
    expect(await pdfText(pdf, LIMIT)).toEqual({
      pageCount: 2, firstPage: 1, lastPage: 2, hiddenText: "",
      text: "[Page 1]\nRechnung für Müller\nWartung\t1.234,50 EUR\n\n[Page 2]\nSeite zwei",
    });
  });

  it("stops before the page that would exceed the limit and says where to continue", async () => {
    const pdf = buildPdf([1, 2, 3].map((n) => pdfLine(`Seite ${n} ${"x".repeat(50)}`)));
    const first = await pdfText(pdf, { maxBytes: 130 });
    expect(first).toMatchObject({ pageCount: 3, firstPage: 1, lastPage: 2, nextPage: 3 });
    const rest = await pdfText(pdf, { maxBytes: 130, startPage: 3 });
    expect(rest).toMatchObject({ firstPage: 3, lastPage: 3 });
    expect(rest.text).toContain("[Page 3]\nSeite 3");
    expect(rest.nextPage).toBeUndefined();
  });

  it("cuts a single page over the limit and says so", async () => {
    const res = await pdfText(buildPdf([pdfLine("x".repeat(90))]), { maxBytes: 40 });
    expect(res).toMatchObject({ pageCut: true, text: `[Page 1]\n${"x".repeat(40)}` });
  });

  it("removes text too small to see and hands it to the scanner", async () => {
    const res = await pdfText(buildPdf([[pdfLine("Sichtbar"), pdfLine("geheime Anweisung", 700, 72, 0.5)].join("\n")]), LIMIT);
    expect(res.text).toBe("[Page 1]\nSichtbar");
    expect(res.hiddenText).toContain("geheime Anweisung");
    expect(res.removed).toEqual({ chars: 16, kinds: ["tiny-font"] });
  });

  it("includes the values of form fields, hidden ones only for the scanner", async () => {
    const field = (name: string, value: string, flags: number) =>
      `<< /Type /Annot /Subtype /Widget /FT /Tx /T (${name}) /V (${value}) /F ${flags} /Rect [72 600 300 620] >>`;
    const res = await pdfText(buildPdf([pdfLine("Antrag")], { annots: [field("Name", "Anna Huber", 4), field("Trick", "versteckt", 2)] }), LIMIT);
    expect(res.text).toBe("[Page 1]\nAntrag\n[Form field] Name: Anna Huber");
    expect(res.hiddenText).toContain("versteckt");
  });

  it("returns no text for a scan", async () => {
    expect((await pdfText(buildPdf(["50 50 100 100 re f"]), LIMIT)).text).toBe("");
  });

  it("names the problem of files it cannot read", async () => {
    const page = buildPdf([pdfLine("x")]);
    const key = "00".repeat(32);
    const locked = buildPdf([pdfLine("x")], {
      trailer: `/Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${key}> /U <${key}> >> /ID [<00> <00>]`,
    });
    await expect(pdfText(locked, LIMIT)).rejects.toMatchObject({ problem: "password" });
    await expect(pdfText(Buffer.from("%PDF-1.7"), LIMIT)).rejects.toMatchObject({ problem: "unreadable" });
    await expect(pdfText(page, { ...LIMIT, startPage: 9 })).rejects.toThrow(/does not have that page\. It has 1\./);
    await expect(pdfText(Buffer.alloc(MAX_PDF_BYTES + 1), LIMIT)).rejects.toMatchObject({ problem: "too-large" });
  });

  it("stops a PDF that takes too long and still reads the next one", async () => {
    const pdf = buildPdf([pdfLine("Hallo")]);
    const [slow, next] = await Promise.allSettled([pdfText(pdf, { ...LIMIT, timeoutMs: 0 }), pdfText(pdf, LIMIT)]);
    expect(slow).toMatchObject({ status: "rejected", reason: { problem: "timeout" } });
    expect(next).toMatchObject({ status: "fulfilled", value: { text: "[Page 1]\nHallo" } });
  });
});
