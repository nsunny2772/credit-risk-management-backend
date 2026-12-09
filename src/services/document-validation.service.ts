import { createHash } from "node:crypto";
import { TextDecoder } from "node:util";

import type { DocumentRecord } from "@models/document.model";
import { AppError } from "@utils/app-error";

const validateDocument = (document: DocumentRecord, body: Buffer) => {
  if (
    body.length !== document.byteSize ||
    createHash("sha256").update(body).digest("hex") !== document.sha256
  )
    throw new AppError(
      400,
      "DOCUMENT_MISMATCH",
      "File size or checksum does not match the reserved document",
    );
  let valid = false;
  if (document.mediaType === "application/pdf")
    valid =
      body.subarray(0, 5).toString("ascii") === "%PDF-" &&
      body.subarray(-2048).includes(Buffer.from("%%EOF"));
  if (document.mediaType === "image/png")
    valid =
      body.length >= 33 &&
      body
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      body.readUInt32BE(16) > 0 &&
      body.readUInt32BE(20) > 0 &&
      body.readUInt32BE(16) * body.readUInt32BE(20) <= 25000000;
  if (document.mediaType === "image/jpeg")
    valid =
      body.length >= 4 &&
      body[0] === 255 &&
      body[1] === 216 &&
      body[2] === 255 &&
      body.at(-2) === 255 &&
      body.at(-1) === 217;
  if (document.mediaType === "text/csv") {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(body);
      valid =
        !text.includes("\u0000") &&
        text.trim().length > 0 &&
        /[,;\t]/.test(text);
    } catch {
      valid = false;
    }
  }
  if (!valid)
    throw new AppError(
      400,
      "INVALID_DOCUMENT",
      "The file does not match its declared document format",
    );
};
export default validateDocument;
