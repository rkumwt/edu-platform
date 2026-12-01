import globals from "globals";
import tseslint from "typescript-eslint";
import { baseConfig } from "./base.js";

/**
 * NestJS config. Type-aware rules are on so floating promises (a classic
 * source of lost errors in async services) are caught at lint time.
 * `consistent-type-imports` is turned off: Nest's DI reads constructor
 * parameter types at runtime via emitDecoratorMetadata, so converting
 * those imports to `import type` would silently break injection.
 */
export const nestConfig = tseslint.config(...baseConfig, {
  languageOptions: {
    globals: { ...globals.node },
    parserOptions: { projectService: { allowDefaultProject: ["*.js", "*.mjs"] } },
  },
  rules: {
    "@typescript-eslint/consistent-type-imports": "off",
    "@typescript-eslint/no-floating-promises": "error",
    "@typescript-eslint/no-extraneous-class": "off",
  },
});

export default nestConfig;
