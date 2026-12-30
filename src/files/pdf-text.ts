import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import type { HiddenContentRemoved } from "../mail/visible-text.js";

/** Larger PDFs are not opened. */
export const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_PAGES_PER_CALL = 200;
/** pdf.js uses built-ins that Node.js 20 lacks; its older versions that run there no longer get security fixes. */
export const PDF_SUPPORTED = Number(process.versions.node.split(".")[0]) >= 22;
const TIMEOUT_MS = 20_000;
const MAX_HEAP_MB = 512;

export interface PdfText {
  /** Pages of the whole document. */
  pageCount: number;
  firstPage: number;
  lastPage: number;
  /** Text of the pages read, each after a "[Page n]" line; "" when none of them has text (a scan). */
  text: string;
  /** Text outside the page or too small to see; for the scanner only. */
  hiddenText: string;
  removed?: HiddenContentRemoved;
  /** Where to continue, when pages are left. */
  nextPage?: number;
  /** The text of a single page was longer than the limit and was cut. */
  pageCut?: true;
}

export type PdfProblem = "too-large" | "password" | "timeout" | "unreadable" | "no-such-page" | "old-node";

export class PdfError extends Error {
  constructor(readonly problem: PdfProblem, message: string) {
    super(message);
    this.name = "PdfError";
  }
}

/**
 * Runs in its own thread: a crafted PDF can loop or fill the memory, and only a thread can be stopped from outside.
 * Kept as source text so that it starts the same way from dist/ and from the TypeScript sources under test.
 */
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
(async () => {
  const { moduleUrl, data, startPage, maxBytes, maxPages } = workerData;
  const { getDocumentProxy } = await import(moduleUrl);
  const pdf = await getDocumentProxy(data, {
    isEvalSupported: false, disableFontFace: true, enableXfa: false, stopAtErrors: false, verbosity: 0,
    disableAutoFetch: true, disableRange: true, disableStream: true,
  });
  const pageCount = pdf.numPages;
  if (startPage > pageCount) return parentPort.postMessage({ problem: "no-such-page", pageCount });
  const parts = [], hidden = [], kinds = new Set();
  let bytes = 0, page = startPage, pageCut = false;
  for (; page <= pageCount && page < startPage + maxPages; page++) {
    const proxy = await pdf.getPage(page);
    const [x0, y0, x1, y1] = proxy.view;
    const { items } = await proxy.getTextContent();
    let text = "";
    for (const item of items) {
      if (typeof item.str !== "string") continue;
      const [a, b, c, d, x, y] = item.transform;
      const size = Math.max(Math.hypot(a, b), Math.hypot(c, d));
      if (item.str.trim() !== "") {
        const reach = Math.max(item.width, item.height, size);
        const kind = size <= 1 ? "tiny-font" : x + reach < x0 || x - reach > x1 || y + reach < y0 || y - reach > y1 ? "off-screen" : null;
        if (kind) { hidden.push(item.str); kinds.add(kind); if (item.hasEOL) text += "\\n"; continue; }
      }
      // a wide gap is a table column
      text += item.str === " " && item.width > 2 * size ? "\\t" : item.str;
      if (item.hasEOL) text += "\\n";
    }
    for (const field of await proxy.getAnnotations()) {
      if (field.subtype !== "Widget" || field.fieldType === "Sig" || field.pushButton) continue;
      const value = Array.isArray(field.fieldValue) ? field.fieldValue.join(", ") : field.fieldValue;
      if (typeof value !== "string" || value.trim() === "" || value === "Off") continue;
      const line = (field.fieldName || "") + ": " + value;
      // 2 = hidden, 32 = no view
      if (field.annotationFlags & 34) { hidden.push(line); kinds.add("hidden-attribute"); }
      else text += "\\n[Form field] " + line;
    }
    proxy.cleanup();
    text = text.replace(/[ \\t]+\\n/g, "\\n").trim();
    const size = Buffer.byteLength(text);
    if (bytes > 0 && bytes + size > maxBytes) break;
    if (size > maxBytes) {
      text = Buffer.from(text).subarray(0, maxBytes).toString("utf8").replace(/\\uFFFD$/, "");
      pageCut = true;
    }
    parts.push(text);
    bytes += size;
  }
  parentPort.postMessage({ pageCount, parts, hidden: hidden.join("\\n"), kinds: [...kinds], next: page, pageCut });
})().catch((err) => parentPort.postMessage({ problem: err && err.name === "PasswordException" ? "password" : "unreadable" }));
`;

type WorkerAnswer =
  | { problem: PdfProblem; pageCount?: number }
  | { problem?: undefined; pageCount: number; parts: string[]; hidden: string; kinds: HiddenContentRemoved["kinds"]; next: number; pageCut: boolean };

const MESSAGES: Record<PdfProblem, string> = {
  "too-large": "The PDF is too large to be read.",
  password: "The PDF is protected with a password, so its text cannot be read.",
  timeout: "Reading the PDF took too long or needed too much memory, so it was stopped.",
  unreadable: "The file is damaged or not a real PDF, so its text cannot be read.",
  "old-node": `Reading PDFs needs Node.js 22 or newer; Inbox Warden runs on ${process.version}.`,
  "no-such-page": "The PDF does not have that page.",
};

function runWorker(data: Uint8Array, startPage: number, maxBytes: number, timeoutMs: number): Promise<WorkerAnswer> {
  return new Promise((resolve) => {
    const moduleUrl = pathToFileURL(createRequire(import.meta.url).resolve("unpdf")).href;
    const worker = new Worker(WORKER_SOURCE, {
      eval: true,
      env: {}, // the server's environment can hold the mailbox password
      execArgv: [],
      stdout: true, // stdout is the MCP connection
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: MAX_HEAP_MB },
      workerData: { moduleUrl, data, startPage, maxBytes, maxPages: MAX_PAGES_PER_CALL },
    });
    const finish = (answer: WorkerAnswer) => {
      clearTimeout(timer);
      void worker.terminate();
      resolve(answer);
    };
    const timer = setTimeout(() => finish({ problem: "timeout" }), timeoutMs);
    worker.once("message", finish);
    worker.once("error", (err: NodeJS.ErrnoException) => finish({ problem: err.code === "ERR_WORKER_OUT_OF_MEMORY" ? "timeout" : "unreadable" }));
    worker.once("exit", () => finish({ problem: "unreadable" }));
  });
}

/** One PDF at a time, so several calls cannot multiply the memory limit. */
let queue: Promise<unknown> = Promise.resolve();

/** The text of a PDF, whole pages from `startPage` up to `maxBytes`. Throws PdfError. */
export async function pdfText(
  content: Buffer,
  { startPage = 1, maxBytes, timeoutMs = TIMEOUT_MS }: { startPage?: number; maxBytes: number; timeoutMs?: number },
): Promise<PdfText> {
  if (!PDF_SUPPORTED) throw new PdfError("old-node", MESSAGES["old-node"]);
  if (content.length > MAX_PDF_BYTES) throw new PdfError("too-large", MESSAGES["too-large"]);
  const run = queue.then(() => runWorker(new Uint8Array(content), startPage, maxBytes, timeoutMs));
  queue = run.catch(() => undefined);
  const answer = await run;
  if (answer.problem !== undefined) {
    const pages = answer.pageCount === undefined ? "" : ` It has ${answer.pageCount}.`;
    throw new PdfError(answer.problem, MESSAGES[answer.problem] + pages);
  }
  const { pageCount, parts, hidden, kinds, next, pageCut } = answer;
  const hasText = parts.some((p) => p !== "");
  return {
    pageCount,
    firstPage: startPage,
    lastPage: next - 1,
    text: hasText ? parts.map((p, i) => `[Page ${startPage + i}]\n${p}`).join("\n\n") : "",
    hiddenText: hidden,
    ...(kinds.length > 0 ? { removed: { chars: hidden.replace(/\s/g, "").length, kinds } } : {}),
    ...(next <= pageCount ? { nextPage: next } : {}),
    ...(pageCut ? { pageCut } : {}),
  };
}
