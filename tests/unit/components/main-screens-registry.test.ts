// @vitest-environment node
import { readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { expect, it } from "vitest";

import { formatMainFirstFailure } from "../../support/main-first-error";
import { MAIN_SCREENS, SHELL_TOOLTIP_GAPS } from "../../support/main-screens";

const APP_DIRECTORY = join(process.cwd(), "app");
const PAGE_FILE = /^page\.(?:tsx|ts|jsx|js|mdx)$/;
const ROUTE_GROUP_SEGMENT = /^\(.+\)$/;
const REGISTRY_FILE = "tests/support/main-screens.ts";
/** Smallest budget a task can have: following a link or pressing one button. */
const MINIMUM_CLICK_BUDGET = 1;

/** Lists the routes of every `page` file under `app/`, without route groups. */
function listAppRoutes(): string[] {
  return readdirSync(APP_DIRECTORY, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && PAGE_FILE.test(entry.name))
    .map((entry) => {
      const segments = join(entry.parentPath, entry.name)
        .slice(APP_DIRECTORY.length + 1)
        .split(sep)
        .slice(0, -1)
        .filter((segment) => !ROUTE_GROUP_SEGMENT.test(segment));
      return `/${segments.join("/")}`;
    })
    .toSorted();
}

it("registers every app screen in the «Lo principal primero» registry", () => {
  const unregistered = listAppRoutes().filter((route) => !(route in MAIN_SCREENS));

  expect(
    unregistered,
    formatMainFirstFailure({
      what: `Las pantallas ${unregistered.join(", ")} no tienen entrada en el registro de pantallas principales.`,
      why: "Sin entrada, nadie comprueba que su protagonista se vea sin scroll, que su tarea frecuente cueste pocos clics ni que sus controles de solo ícono tengan tooltip.",
      how: `Sumá la ruta a ${REGISTRY_FILE} como «screen» (protagonista y tarea frecuente) o como «pending» con el motivo; la guía está en docs/conventions/interface-components.htm#main-first.`,
    })
  ).toEqual([]);
});

it("keeps no registry entry for a screen that no longer exists", () => {
  const appRoutes = new Set(listAppRoutes());
  const stale = Object.keys(MAIN_SCREENS).filter((route) => !appRoutes.has(route));

  expect(
    stale,
    formatMainFirstFailure({
      what: `El registro de pantallas principales tiene entradas sin pantalla en app/: ${stale.join(", ")}.`,
      why: "Una entrada huérfana hace que los chequeos visiten una ruta que no existe y fallen sin explicar el motivo.",
      how: `Borrá o renombrá la entrada en ${REGISTRY_FILE} para que coincida con la ruta actual.`,
    })
  ).toEqual([]);
});

it("gives every pending screen a reason and every checked screen a task budget", () => {
  const incomplete = Object.entries(MAIN_SCREENS).filter(([, entry]) =>
    entry.status === "pending"
      ? entry.reason.trim() === ""
      : !Number.isInteger(entry.task.maxClicks) || entry.task.maxClicks < MINIMUM_CLICK_BUDGET
  );

  expect(
    incomplete.map(([route]) => route),
    formatMainFirstFailure({
      what: "Hay entradas del registro de pantallas principales sin motivo (pending) o sin un máximo de clics entero y positivo (screen).",
      why: "Sin motivo, una pantalla pendiente se olvida; sin máximo, la tarea frecuente no tiene un tope que defender.",
      how: `Completá \`reason\` o \`task.maxClicks\` de esas rutas en ${REGISTRY_FILE}.`,
    })
  ).toEqual([]);
});

it("explains every known tooltip gap", () => {
  const unexplained = [
    ...SHELL_TOOLTIP_GAPS.filter((gap) => gap.reason.trim() === "").map((gap) => `shell (${String(gap.name)})`),
    ...Object.entries(MAIN_SCREENS).flatMap(([route, entry]) =>
      entry.status === "screen"
        ? (entry.knownTooltipGaps ?? [])
            .filter((gap) => gap.reason.trim() === "")
            .map((gap) => `${route} (${String(gap.name)})`)
        : []
    ),
  ];

  expect(
    unexplained,
    formatMainFirstFailure({
      what: `Hay controles sin tooltip listados sin motivo: ${unexplained.join(", ")}.`,
      why: "Un control sin motivo es una excepción que nadie puede revisar ni cerrar.",
      how: `Escribí en ${REGISTRY_FILE} por qué el control no tiene tooltip y qué lo arreglaría, o dale el tooltip y borrá la excepción.`,
    })
  ).toEqual([]);
});
