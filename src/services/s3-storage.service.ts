import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type HeadObjectCommandOutput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import type { Config } from "@config";
import type { DocumentRecord } from "@models/document.model";
import { AppError } from "@utils/app-error";

export interface DocumentStorage {
  configured: boolean;
  namespace: string;
  putImmutable: (document: DocumentRecord, body: Buffer) => Promise<void>;
  download: (
    document: DocumentRecord,
  ) => Promise<{ url: string; expiresAt: string }>;
}
const createS3Storage = (
  config: Config,
  suppliedClient?: S3Client,
): DocumentStorage => {
  const configured = Boolean(config.s3Region && config.s3Bucket);
  const namespace = `aws-s3/${config.s3Region}/${config.s3Bucket}`;
  const client =
    suppliedClient ??
    (configured
      ? new S3Client({
          region: config.s3Region,
          requestChecksumCalculation: "WHEN_REQUIRED",
          responseChecksumValidation: "WHEN_REQUIRED",
          maxAttempts: 2,
        })
      : undefined);
  const requireStorage = (document: DocumentRecord) => {
    if (!configured || !client)
      throw new AppError(
        503,
        "STORAGE_NOT_CONFIGURED",
        "AWS S3 bucket and region are not configured",
      );
    if (
      document.storageNamespace !== namespace ||
      !document.objectKey.startsWith(
        `organizations/${document.organizationId}/documents/${document.id}/`,
      )
    )
      throw new AppError(
        503,
        "STORAGE_MISMATCH",
        "The document storage configuration does not match",
      );
    return client;
  };
  const matches = (head: HeadObjectCommandOutput, document: DocumentRecord) =>
    head.ContentLength === document.byteSize &&
    head.ContentType === document.mediaType &&
    head.Metadata?.sha256 === document.sha256 &&
    head.Metadata?.documentid === document.id &&
    head.Metadata?.organizationid === document.organizationId;
  const head = async (document: DocumentRecord) => {
    const store = requireStorage(document);
    try {
      return await store.send(
        new HeadObjectCommand({
          Bucket: config.s3Bucket,
          Key: document.objectKey,
        }),
        { abortSignal: AbortSignal.timeout(15000) },
      );
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "$metadata" in error &&
        (error.$metadata as { httpStatusCode?: number }).httpStatusCode === 404
      )
        return undefined;
      throw error;
    }
  };
  const putImmutable: DocumentStorage["putImmutable"] = async (
    document,
    body,
  ) => {
    const store = requireStorage(document);
    try {
      const existing = await head(document);
      if (existing) {
        if (!matches(existing, document))
          throw new Error("Stored object mismatch");
        return;
      }
      try {
        await store.send(
          new PutObjectCommand({
            Bucket: config.s3Bucket,
            Key: document.objectKey,
            Body: body,
            ContentLength: body.length,
            ContentType: document.mediaType,
            ContentDisposition: "attachment",
            CacheControl: "private, no-store",
            IfNoneMatch: "*",
            Metadata: {
              sha256: document.sha256,
              documentid: document.id,
              organizationid: document.organizationId,
            },
          }),
          { abortSignal: AbortSignal.timeout(30000) },
        );
      } catch (error) {
        if (!(
          error &&
          typeof error === "object" &&
          "$metadata" in error &&
          (error.$metadata as { httpStatusCode?: number }).httpStatusCode ===
            412
        ))
          throw error;
      }
      const saved = await head(document);
      if (!saved || !matches(saved, document))
        throw new Error("Stored object mismatch");
    } catch {
      throw new AppError(
        503,
        "STORAGE_UNAVAILABLE",
        "The document could not be stored. Retry the same upload.",
      );
    }
  };
  const download: DocumentStorage["download"] = async (document) => {
    const store = requireStorage(document);
    try {
      const existing = await head(document);
      if (!existing || !matches(existing, document))
        throw new Error("Original unavailable");
      const name = encodeURIComponent(document.fileName).replace(
        /['()*]/g,
        (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase(),
      );
      const url = await getSignedUrl(
        store,
        new GetObjectCommand({
          Bucket: config.s3Bucket,
          Key: document.objectKey,
          ResponseContentDisposition: `attachment; filename="document"; filename*=UTF-8''${name}`,
          ResponseCacheControl: "private, no-store",
        }),
        { expiresIn: 60 },
      );
      return { url, expiresAt: new Date(Date.now() + 60000).toISOString() };
    } catch {
      throw new AppError(
        503,
        "STORAGE_UNAVAILABLE",
        "The original document is unavailable",
      );
    }
  };
  return { configured, namespace, putImmutable, download };
};
export default createS3Storage;
