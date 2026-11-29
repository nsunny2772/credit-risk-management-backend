import { spawnSync } from "node:child_process";

const python = spawnSync(
  "python3",
  [
    "-c",
    "import importlib.util,json; print(json.dumps({k: importlib.util.find_spec(k) is not None for k in ['paddleocr','paddle']}))",
  ],
  { encoding: "utf8", timeout: 10000 },
);

const ocr =
  python.status === 0
    ? JSON.parse(python.stdout)
    : { paddleocr: false, paddle: false };

console.info(
  JSON.stringify(
    {
      model: {
        provider: "hosted",
        status: "deferred_by_user",
        accessVerified: false,
      },
      ocr: { ...ocr, extractionVerified: false },
      fixture: "fixtures/statement-2026-08.png",
    },
    null,
    2,
  ),
);
