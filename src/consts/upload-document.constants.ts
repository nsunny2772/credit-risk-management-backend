export const DOCUMENT_ERRORS = {
  UPLOAD_INITIALIZATION_FAILED: {
    code: "UPLOAD_INITIALIZATION_FAILED",
    message: "Unable to initialize the document upload",
  },
  STORAGE_NOT_CONFIGURED: {
    code: "STORAGE_NOT_CONFIGURED",
    message: "AWS S3 is not configured",
  },
  UPLOAD_KIND_DISABLED: {
    code: "UPLOAD_KIND_DISABLED",
    message: "Only policy uploads are connected in this phase",
  },
  STORAGE_UNAVAILABLE: {
    code: "STORAGE_UNAVAILABLE",
    message: "Document storage is temporarily unavailable",
  },
  STORAGE_MISMATCH: {
    code: "STORAGE_MISMATCH",
    message: "Document storage configuration does not match",
  },
  UPLOAD_NOT_FOUND: {
    code: "UPLOAD_NOT_FOUND",
    message:
      "The uploaded object is not available; upload the file before completing",
  },
  UPLOAD_METADATA_MISMATCH: {
    code: "UPLOAD_METADATA_MISMATCH",
    message: "The uploaded object does not match the reserved document",
  },
  DOCUMENT_NOT_STORED: {
    code: "DOCUMENT_NOT_STORED",
    message: "Finish uploading the document first",
  },
} as const;
