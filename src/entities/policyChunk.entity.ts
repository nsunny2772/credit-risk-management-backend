import { Entity, Column, PrimaryColumn } from "typeorm";

@Entity({ name: "policy_chunks", schema: "underwriting", synchronize: false })
export class PolicyChunkEntity {
  @PrimaryColumn({ type: "uuid", name: "organization_id" })
  organizationId: string;

  @PrimaryColumn({ type: "uuid" })
  id: string;

  @Column({ type: "uuid", name: "policy_version_id" })
  policyVersionId: string;

  @Column({ type: "integer", name: "page_number" })
  pageNumber: number;

  @Column({ type: "text", name: "clause_ref" })
  clauseRef: string;

  @Column({ type: "text" })
  content: string;

  @Column({ type: "text", name: "content_sha256" })
  contentSha256: string;

  @Column({ type: "vector", length: 1024 })
  embedding: number[];

  @Column({ type: "text", name: "embedding_model" })
  embeddingModel: string;

  @Column({ type: "text", name: "embedding_revision" })
  embeddingRevision: string;
}
