import { PolicyChunkRunEntity } from "@src/entities/policyChunkRun.entity";
import { PolicyDocumentChunkEntity } from "@src/entities/policyDocumentChunk.entity";
import { PolicyExtractionEntity } from "@src/entities/policyExtraction.entity";
import { OrganizationEntity } from "@src/entities/organization.entity";
import { MembershipEntity } from "@src/entities/membership.entity";
import { ApplicationEntity } from "@src/entities/application.entity";
import { DocumentEntity } from "@src/entities/document.entity";
import { PolicyVersionEntity } from "@src/entities/policyVersion.entity";
import { ProcessingEntity } from "@src/entities/processing.entity";
import { AuditEntity } from "@src/entities/audit.entity";
import { PolicyChunkEntity } from "@src/entities/policyChunk.entity";

export const underwritingEntities = [
  PolicyChunkRunEntity,
  PolicyDocumentChunkEntity,
  PolicyExtractionEntity,
  OrganizationEntity,
  MembershipEntity,
  ApplicationEntity,
  DocumentEntity,
  PolicyVersionEntity,
  ProcessingEntity,
  AuditEntity,
  PolicyChunkEntity,
];
