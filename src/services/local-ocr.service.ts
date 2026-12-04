import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import type { ExtractedStatement } from "@models/statement-extraction.model";
import { parseStatement } from "@services/statement-parser";
import { AppError } from "@utils/app-error";

const execute = promisify(execFile);

const createLocalOcr = (python: string, cacheDirectory: string) => {
  const extract = async (content: Buffer): Promise<ExtractedStatement> => {
    if (!python)
      throw new AppError(
        503,
        "OCR_UNAVAILABLE",
        "Local OCR runtime is not configured",
      );
    const directory = await mkdtemp(join(tmpdir(), "credit-risk-ocr-"));
    try {
      const image = join(directory, "statement.png");
      await writeFile(image, content, { mode: 0o600 });
      const { stdout } = await execute(
        python,
        [
          fileURLToPath(new URL("../../ocr/extract.py", import.meta.url)),
          image,
        ],
        {
          timeout: 90000,
          maxBuffer: 1048576,
          env: {
            ...process.env,
            ...(cacheDirectory
              ? { PADDLE_PDX_CACHE_HOME: cacheDirectory }
              : {}),
            DISABLE_MODEL_SOURCE_CHECK: "True",
          },
        },
      );
      return parseStatement(JSON.parse(stdout));
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        "OCR_FAILED",
        "Local OCR could not read this statement; check the runtime and image, then retry",
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  };

  return { extract };
};

export type LocalOcr = ReturnType<typeof createLocalOcr>;

export default createLocalOcr;
