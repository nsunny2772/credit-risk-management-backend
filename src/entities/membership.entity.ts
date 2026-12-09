import { Entity, Column, PrimaryColumn } from "typeorm";

import type { OrganizationRole } from "@models/underwriting.model";

@Entity({ name: "memberships", schema: "underwriting", synchronize: false })
export class MembershipEntity {
  @PrimaryColumn({ type: "uuid", name: "organization_id" })
  organizationId: string;

  @PrimaryColumn({ type: "text" })
  subject: string;

  @Column({ type: "text" })
  role: OrganizationRole;

  @Column({ type: "boolean", default: true })
  active: boolean;
}
