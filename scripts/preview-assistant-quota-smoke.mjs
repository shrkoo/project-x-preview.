const base = process.env.PREVIEW_WORKER_URL;
const token = process.env.PREVIEW_TOKEN;
if (!base || !token) throw new Error("PREVIEW_WORKER_URL and PREVIEW_TOKEN are required");
const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };

const sixPagePdf = Buffer.from("%PDF-1.7\n1 0 obj << /Type /Pages /Count 6 >> endobj\n", "ascii").toString("base64");
const pdfResponse = await fetch(base + "/ai/chat", {
  method: "POST", headers,
  body: JSON.stringify({
    messages: [{ role: "user", content: "Read this PDF." }],
    attachments: [{ name: "six-pages.pdf", mime: "application/pdf", dataUrl: "data:application/pdf;base64," + sixPagePdf }],
  }),
});
const pdfBody = await pdfResponse.json();
if (pdfResponse.status !== 413 || !String(pdfBody.error || "").includes("پنج صفحه")) {
  throw new Error("Six-page PDF was not rejected before conversion: HTTP " + pdfResponse.status + " " + JSON.stringify(pdfBody));
}
console.log("PDF five-page maximum PASS; six-page document rejected before conversion.");

const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAlElEQVR4nO3awQ1AQBBAUStKUYbGVKAxZehlNGCDTOKb5L8jl/2Zy2RpETFUNtIHyDKAZgDNANrUezGv+5fnuHVsy+Xz8hMwgGYAzQCaATQDaN1d6InefvJWZu8qPwEDaAbQDKAZQDOAZgDNAJoBNANoBtAMoKXuhf7wHa38BAygGUAzgGYAzQBa879RmAE0A2gG0E58pw3gEChVdwAAAABJRU5ErkJggg==";
const documentLimit = await fetch(base + "/ai/chat", {
  method: "POST", headers,
  body: JSON.stringify({ messages: [{ role: "user", content: "Describe this image." }], attachments: [{ name: "quota.png", mime: "image/png", dataUrl: tinyPng }] }),
});
const documentLimitBody = await documentLimit.json();
if (documentLimit.status !== 429 || documentLimitBody.code !== "DAILY_DOCUMENT_LIMIT") {
  throw new Error("Daily document limit was not enforced: HTTP " + documentLimit.status + " " + JSON.stringify(documentLimitBody));
}
console.log("Five-file daily quota PASS; sixth upload blocked by server.");

const deepLimit = await fetch(base + "/ai/chat", {
  method: "POST", headers,
  body: JSON.stringify({ messages: [{ role: "user", content: "Check the answer carefully: what is 2 plus 2?" }], deepThinking: true }),
});
const deepLimitBody = await deepLimit.json();
if (deepLimit.status !== 429 || deepLimitBody.code !== "DAILY_DEEP_THINKING_LIMIT") {
  throw new Error("Daily deep-thinking limit was not enforced: HTTP " + deepLimit.status + " " + JSON.stringify(deepLimitBody));
}
console.log("Three-deep-thinking daily quota PASS; fourth request blocked by server.");
