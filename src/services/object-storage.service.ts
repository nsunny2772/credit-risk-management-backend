export interface UploadObjectInput {
  key: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  metadata: Record<string, string>;
}
export interface ObjectMetadata {
  byteSize: number;
  contentType: string;
  checksumSha256?: string;
  metadata: Record<string, string>;
}
export interface ObjectStorageService {
  configured: boolean;
  namespace: string;
  createPresignedUploadUrl: (input: UploadObjectInput) => Promise<{
    url: string;
    headers: Record<string, string>;
    expiresIn: number;
  }>;
  createPresignedDownloadUrl: (input: {
    key: string;
    fileName: string;
  }) => Promise<{ url: string; expiresAt: string }>;
  getObjectMetadata: (key: string) => Promise<ObjectMetadata | undefined>;
  objectExists: (key: string) => Promise<boolean>;
  deleteObject: (key: string) => Promise<void>;
}
