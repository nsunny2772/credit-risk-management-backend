import { Entity, Column, PrimaryColumn } from "typeorm";

@Entity({ name: "organizations", schema: "underwriting", synchronize: false })
export class OrganizationEntity {
  @PrimaryColumn({ type: "uuid" })
  id: string;

  @Column({ type: "text" })
  name: string;

  @Column({ type: "text", name: "created_by" })
  createdBy: string;

  @Column({ type: "timestamptz", name: "created_at", default: () => "now()" })
  createdAt: Date;
}
