import type { Config } from "@config";
import type createApplicationRepository from "@repositories/application.repository";

export interface LocalWorkspaceDependencies {
  config: Config;
  repository: ReturnType<typeof createApplicationRepository>;
}
