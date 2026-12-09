import { DOCUMENT_ERRORS } from "@consts/upload-document.constants";
import {
  publicDocument,
  DocumentMimeType,
  DocumentStatus,
  maxDocumentBytes,
  type DocumentContext,
  type DocumentSelection,
  type ListDocumentsInput,
} from "@models/document.model";
import type { DocumentServiceDependencies } from "@src/types/document.types";
import { throwError } from "@utils/throw-error";
import { verifyDocumentObject } from "@utils/verify-document-object";

const { DOCUMENT_NOT_STORED } = DOCUMENT_ERRORS;

const createDocumentService = ({
  repository,
  storage,
}: DocumentServiceDependencies) => {
  const getUploadCapabilities = async (context: DocumentContext) => {
    await repository.access(context);
    return {
      storage: storage.configured ? "configured" : "not_configured",
      maxBytes: maxDocumentBytes,
      policyFormats: [DocumentMimeType.PDF],
      borrowerFormats: [],
    };
  };

  const listDocuments = async (input: ListDocumentsInput) => {
    const { documents, nextCursor } = await repository.list(input);
    const attachments = documents.map(publicDocument);
    return { attachments, nextCursor };
  };

  const getDownloadUrl = async (input: DocumentSelection) => {
    const document = await repository.find(input);
    if (document.status !== DocumentStatus.STORED) {
      const { code, message } = DOCUMENT_NOT_STORED;
      throwError(409, code, message);
    }
    await verifyDocumentObject({ document, storage });
    return storage.createPresignedDownloadUrl({
      key: document.objectKey,
      fileName: document.fileName,
    });
  };

  return { getUploadCapabilities, listDocuments, getDownloadUrl };
};
export default createDocumentService;
