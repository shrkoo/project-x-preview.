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

