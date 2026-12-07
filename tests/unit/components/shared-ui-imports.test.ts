// @vitest-environment node
import { ESLint, Linter } from "eslint";
import { expect, it } from "vitest";

const productComponent = "components/tribes/tribe-invitation-management/index.tsx";
const licensedSidebar = "components/app-rail/app-rail-shell/index.tsx";
const IMPORT_RULE = "no-restricted-imports";
const eslint = new ESLint();

/** Uses the actual flat config's matching path and isolates the import rule for each fixture. */
async function lintUiImport(component: string, packageName: string) {
  const config = await eslint.calculateConfigForFile(component);
  const restriction = config?.rules?.[IMPORT_RULE];
  if (!restriction) throw new Error(`Falta ${IMPORT_RULE} para ${component}.`);

  return new Linter()
    .verify(`export { Dialog } from "${packageName}";`, [{ rules: { [IMPORT_RULE]: restriction } }])
    .map((message) => message.ruleId);
}

it("requires product components to consume the shared UI entry point", async () => {
  expect(await lintUiImport(productComponent, "radix-ui")).toEqual([IMPORT_RULE]);
  expect(await lintUiImport(productComponent, "@radix-ui/react-dialog")).toEqual([IMPORT_RULE]);
  expect(await lintUiImport(productComponent, "@golfo/ui")).toEqual([]);
});

it("keeps the sidebar exception limited to the package it uses", async () => {
  expect(await lintUiImport(licensedSidebar, "radix-ui")).toEqual([]);
  expect(await lintUiImport(licensedSidebar, "@radix-ui/react-dialog")).toEqual([IMPORT_RULE]);
});
