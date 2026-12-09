import { Entity, Column, PrimaryColumn } from "typeorm";

import type { DocumentType, DocumentStatus } from "@models/document.model";

@Entity({ name: "documents", schema: "underwriting", synchronize: false })
export class DocumentEntity {
  @PrimaryColumn({ type: "uuid", name: "organization_id" })
  organizationId: string;

  @PrimaryColumn({ type: "uuid" })
  id: string;

  @Column({ type: "text", name: "kind" })
  type: DocumentType;

  @Column({ type: "uuid", name: "application_id", nullable: true })
  applicationId: string | null;

  @Column({ type: "text", name: "document_type" })
  documentType: string;

  @Column({ type: "text" })
  title: string;

  @Column({ type: "text", name: "policy_key", nullable: true })
  policyKey: string | null;

  @Column({ type: "text", name: "policy_version", nullable: true })
  policyVersion: string | null;

  @Column({ type: "text", name: "product_code", nullable: true })
  productCode: string | null;

  @Column({ type: "text", name: "file_name" })
  fileName: string;

  @Column({ type: "text", name: "media_type" })
  mediaType: string;

  @Column({ type: "integer", name: "byte_size" })
  byteSize: number;

  @Column({ type: "text" })
  sha256: string;

  @Column({ type: "text", name: "object_key" })
  objectKey: string;

  @Column({ type: "text", name: "storage_namespace" })
  storageNamespace: string;

  @Column({ type: "text", default: "awaiting_upload" })
  status: DocumentStatus;

  @Column({ type: "text", name: "created_by" })
  createdBy: string;

  @Column({ type: "timestamptz", name: "created_at", default: () => "now()" })
  createdAt: Date;

  @Column({ type: "timestamptz", name: "stored_at", nullable: true })
  storedAt: Date | null;

  @Column({ type: "uuid", name: "request_key" })
  requestKey: string;

  @Column({ type: "text", name: "request_hash" })
  requestHash: string;
}
