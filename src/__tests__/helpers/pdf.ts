/** A small valid PDF: one content stream per page, plus optional extra objects (from number 100 on). */
export function buildPdf(pages: string[], options: { annots?: string[]; trailer?: string } = {}): Buffer {
  const objects = new Map<number, string>();
  const kids = pages.map((_, i) => `${10 + i * 2} 0 R`).join(" ");
  objects.set(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objects.set(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.set(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  pages.forEach((content, i) => {
    const annots = i === 0 && options.annots ? ` /Annots [${options.annots.join(" ")}]` : "";
    objects.set(10 + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${11 + i * 2} 0 R${annots} >>`);
    objects.set(11 + i * 2, `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`);
  });
  let out = "%PDF-1.4\n";
  const offsets = new Map<number, number>();
  for (const [n, body] of objects) {
    offsets.set(n, out.length);
    out += `${n} 0 obj\n${body}\nendobj\n`;
  }
  const xref = out.length;
  out += "xref\n0 1\n0000000000 65535 f \n";
  for (const [n, offset] of offsets) out += `${n} 1\n${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${Math.max(...offsets.keys()) + 1} /Root 1 0 R ${options.trailer ?? ""} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** A line of text at a position, in points from the bottom left. */
export function pdfLine(text: string, y = 760, x = 72, size = 12): string {
  return `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${text.replace(/[\\()]/g, "\\$&")}) Tj ET`;
}
