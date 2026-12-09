import { isBuiltin } from "node:module";

import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

const importGroup = (source) =>
  isBuiltin(source)
    ? 0
    : source.startsWith(".") ||
        /^@(src|config|connection|consts|constants|controllers|middlewares|migrations|models|repositories|routes|services|utils|validations|tests)(\/|$)/.test(
          source,
        )
      ? 2
      : 1;

const importGroups = {
  meta: { type: "layout", schema: [] },
  create: (context) => ({
    Program: (node) => {
      const imports = node.body.filter(
        (statement) => statement.type === "ImportDeclaration",
      );
      const firstCode = node.body.find(
        (statement) => statement.type !== "ImportDeclaration",
      );
      let previous;
      for (const statement of imports) {
        if (firstCode && statement.range[0] > firstCode.range[0])
          context.report({
            node: statement,
            message: "Keep imports before module code.",
          });
        if (previous) {
          const group = importGroup(statement.source.value);
          const previousGroup = importGroup(previous.source.value);
          if (group < previousGroup)
            context.report({
              node: statement,
              message:
                "Order imports as built-ins, npm packages, then project files.",
            });
          if (
            group !== previousGroup &&
            statement.loc.start.line - previous.loc.end.line < 2
          )
            context.report({
              node: statement,
              message: "Separate import groups with a blank line.",
            });
        }
        previous = statement;
      }
    },
  }),
};

export default tseslint.config(
  { ignores: ["dist/**", "coverage/**", "node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    plugins: { project: { rules: { "import-groups": importGroups } } },
    rules: {
      "project/import-groups": "error",
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "import", next: "*" },
        { blankLine: "any", prev: "import", next: "import" },
      ],
    },
  },
);
