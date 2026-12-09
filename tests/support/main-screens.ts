/**
 * Registry of the screens governed by the «Lo principal primero» rule
 * (`docs/conventions/interface-components.htm#main-first`).
 *
 * Every `page.tsx` under `app/` has exactly one entry. A `screen` entry feeds
 * the Playwright checks in `tests/e2e/main-first.spec.ts`: its protagonist is
 * visible without scrolling, its most frequent task stays within a click
 * budget, its icon-only controls carry a name and a tooltip, and the editable
 * state it hides survives. A `pending` entry names why the screen cannot be
 * checked yet. `tests/unit/main-screens-registry.test.ts` fails when `app/`
 * and this registry disagree, so a new screen cannot skip the rule.
 *
 * To add a screen: add its route here (the path under `app/` without route
 * groups, for example `/[slug]/eventos`), name its protagonist by role and
 * accessible name, describe its most frequent task with the clicks it costs
 * today, and make sure the data it needs is seeded by
 * `scripts/e2e/dialog-fixtures.mjs`.
 */
import { expect, type Locator, type Page } from "@playwright/test";

/** Role accepted by `page.getByRole`. */
export type MainScreenRole = Parameters<Page["getByRole"]>[0];

/** Element that answers «what did the person come here for?». */
export type MainScreenProtagonist = {
  role: MainScreenRole;
  /** Accessible name; the first match is the protagonist when several share it. */
  name: string | RegExp;
};

/** Most frequent task of a screen, with the clicks it costs today. */
export type MainScreenTask = {
  /** Spanish sentence naming the task, shown in the failure message. */
  description: string;
  /** Clicks the task costs today; raising it means the task got harder. */
  maxClicks: number;
  /**
   * Puts the shared seed in the state the task starts from, so a second run
   * (another browser project, a repeat) finds what the first one found. Its
   * clicks are not counted.
   */
  prepare?: (page: Page) => Promise<void>;
  /** Does the task with the page as a person would, without counting clicks itself. */
  perform: (page: Page) => Promise<unknown>;
  /** Proves the task finished, so a missing control cannot pass with zero clicks. Receives what `perform` returned. */
  expectCompleted: (page: Page, performed: unknown) => Promise<void>;
};

/**
 * Builds a task whose completion depends on something `perform` generated
 * (a unique name, for example), keeping both steps typed together.
 *
 * @param task - Task with a typed `perform` result.
 */
function defineTask<Performed>(
  task: Omit<MainScreenTask, "perform" | "expectCompleted"> & {
    perform: (page: Page) => Promise<Performed>;
    expectCompleted: (page: Page, performed: Performed) => Promise<void>;
  }
): MainScreenTask {
  return task as MainScreenTask;
}

/** Editable state a screen hides, and how to hide and show it again. */
export type MainScreenHiddenState = {
  /** Describes what is hidden, for the failure message. */
  description: string;
  /** Field the person types into while it is visible. */
  field: (page: Page) => Locator;
  /** Hides the field (folds the panel, switches the tab, closes the sheet). */
  hide: (page: Page) => Promise<void>;
  /** Shows the field again. */
  show: (page: Page) => Promise<void>;
};

/** Icon-only control that has an accessible name but shows no tooltip yet. */
export type TooltipGap = {
  /** Accessible name of the control. */
  name: string | RegExp;
  /** Why the control has no tooltip and what would give it one. */
  reason: string;
};

/** Who the browser signs in as before visiting the screen. */
export type MainScreenAccess = "anonymous" | "leader";

export type CheckedMainScreen = {
  status: "screen";
  access: MainScreenAccess;
  protagonist: MainScreenProtagonist;
  task: MainScreenTask;
  hiddenState?: MainScreenHiddenState;
  /** Icon-only controls of this screen that still lack a tooltip. */
  knownTooltipGaps?: TooltipGap[];
};

export type PendingMainScreen = {
  status: "pending";
  /** Why the screen is not checked yet and what it needs. */
  reason: string;
};

export type MainScreenEntry = CheckedMainScreen | PendingMainScreen;

const GOOGLE_SIGN_IN_PATH = /\/auth\/signin/;
const TRIBE_PATH_SEGMENT = "[slug]";

/**
 * Icon-only controls of the app shell (header) that have an accessible name
 * but no tooltip yet. They appear on every signed-in screen, so they are
 * listed once here instead of on each entry. Remove an item when its control
 * gets a tooltip: the check fails if a listed control already has one.
 */
export const SHELL_TOOLTIP_GAPS: TooltipGap[] = [
  { name: "Botón de soporte", reason: "El botón del encabezado solo tiene aria-label; falta envolverlo en el Tooltip compartido." },
  { name: /^Cambiar tema/, reason: "El disparador del menú de tema solo tiene aria-label; falta envolverlo en el Tooltip compartido." },
  { name: "Notificaciones", reason: "El disparador de notificaciones solo tiene aria-label; falta envolverlo en el Tooltip compartido." },
];

/** Reasons shared by several pending entries, worded once. */
const PENDING_REASON = {
  dynamicToken: "La ruta lleva un token o un identificador que el seed de `scripts/e2e/dialog-fixtures.mjs` no crea.",
  needsProtagonist: "Falta definir su protagonista y su tarea más frecuente; sumarlas acá la pasa a `screen`.",
  needsSeed: "Necesita datos que el seed de `scripts/e2e/dialog-fixtures.mjs` no crea.",
  noFrequentTask: "Es una pantalla de solo lectura o en construcción: no tiene una tarea frecuente que contar todavía.",
} as const;

/**
 * Builds the task of a screen whose most frequent action is following a link.
 *
 * @param description - Spanish sentence naming the task.
 * @param linkName - Accessible name of the link.
 * @param destination - Path the link must lead to.
 */
function followLinkTask(description: string, linkName: string, destination: RegExp): MainScreenTask {
  return {
    description,
    maxClicks: 1,
    perform: (page) => page.getByRole("link", { name: linkName, exact: true }).click(),
    expectCompleted: (page) => expect(page).toHaveURL(destination),
  };
}

/** Builds the task of a screen whose most frequent action is saving its form. */
function saveFormTask(description: string, confirmation: string): MainScreenTask {
  return {
    description,
    maxClicks: 1,
    perform: (page) => page.getByRole("button", { name: "Guardar", exact: true }).click(),
    expectCompleted: (page) => expect(page.getByText(confirmation)).toBeVisible(),
  };
}

/** Builds known tooltip gaps for controls that share one reason. */
function tooltipGaps(names: string[], reason: string): TooltipGap[] {
  return names.map((name) => ({ name, reason }));
}

const HISTORY_TOOLBAR_TOOLTIP_GAPS = tooltipGaps(
  ["Negrita", "Lista", "Link"],
  "Los botones de formato del editor de historia solo tienen aria-label; falta envolverlos en el Tooltip compartido."
);

/** Entries keyed by the route derived from `app/**\/page.tsx` (route groups removed). */
export const MAIN_SCREENS: Record<string, MainScreenEntry> = {
  "/": {
    status: "screen",
    access: "anonymous",
    protagonist: { role: "heading", name: "Un espacio para aprender, compartir y crecer en tribu" },
    task: followLinkTask("Iniciar sesión desde la portada", "Iniciar sesion", GOOGLE_SIGN_IN_PATH),
  },
  "/privacidad": {
    status: "screen",
    access: "anonymous",
    protagonist: { role: "heading", name: "Política de privacidad" },
    task: followLinkTask("Volver al inicio desde la política", "Volver al inicio", /\/$/),
  },
  "/auth/error": {
    status: "screen",
    access: "anonymous",
    protagonist: { role: "heading", name: "No pudimos completar el acceso con Google" },
    task: followLinkTask("Volver a iniciar sesión tras un error", "Volver a iniciar sesion", GOOGLE_SIGN_IN_PATH),
  },
  "/[slug]": {
    status: "screen",
    access: "leader",
    protagonist: { role: "button", name: /^Abrir mensaje:/ },
    task: {
      description: "Leer el último mensaje de la ronda",
      maxClicks: 1,
      perform: (page) => page.getByRole("button", { name: /^Abrir mensaje:/ }).first().click(),
      expectCompleted: (page) => expect(page.getByRole("dialog", { name: "Mensaje" })).toBeVisible(),
    },
    knownTooltipGaps: tooltipGaps(
      ["Pinear mensaje", "Acciones del mensaje"],
      "Los botones de cada mensaje de la ronda solo tienen aria-label; falta envolverlos en el Tooltip compartido."
    ),
  },
  "/[slug]/eventos": {
    status: "screen",
    access: "leader",
    protagonist: { role: "region", name: "Próximo evento" },
    task: {
      description: "Confirmar asistencia al próximo evento",
      maxClicks: 1,
      // «Voy» alterna: si otra corrida ya lo eligió, un segundo clic lo quitaría.
      prepare: async (page) => {
        const attending = page.getByRole("button", { name: "Voy", exact: true });
        await attending.waitFor({ state: "visible" });
        if ((await attending.getAttribute("aria-pressed")) === "true") {
          await attending.click();
          await expect(attending).toHaveAttribute("aria-pressed", "false");
        }
      },
      perform: (page) => page.getByRole("button", { name: "Voy", exact: true }).click(),
      expectCompleted: (page) =>
        expect(page.getByRole("button", { name: "Voy", exact: true })).toHaveAttribute("aria-pressed", "true"),
    },
    knownTooltipGaps: tooltipGaps(
      ["Mes anterior", "Mes siguiente", "Ver lista", "Ver calendario"],
      "La navegación del calendario y el selector de vista solo tienen aria-label; falta envolverlos en el Tooltip compartido."
    ),
  },
  "/[slug]/academia": {
    status: "screen",
    access: "leader",
    protagonist: { role: "heading", name: "Academia" },
    task: followLinkTask("Ir a gestionar la academia", "Gestionar academia", /\/academia\/gestionar$/),
  },
  "/[slug]/cursos": {
    status: "screen",
    access: "leader",
    protagonist: { role: "heading", name: "Cursos" },
    task: followLinkTask("Ir a gestionar los cursos", "Gestionar", /\/cursos\/gestionar$/),
  },
  "/[slug]/cursos/gestionar": {
    status: "screen",
    access: "leader",
    protagonist: { role: "heading", name: "Gestionar cursos" },
    task: {
      description: "Abrir el formulario de un curso nuevo",
      maxClicks: 1,
      perform: (page) => page.getByRole("button", { name: "Nuevo curso", exact: true }).click(),
      expectCompleted: (page) => expect(page.getByRole("heading", { name: "Nuevo curso" })).toBeVisible(),
    },
  },
  "/[slug]/invitaciones": {
    status: "screen",
    access: "leader",
    protagonist: { role: "heading", name: "Invitaciones" },
    task: {
      description: "Abrir el formulario de un link de invitación",
      maxClicks: 1,
      perform: (page) => page.getByRole("button", { name: "Crear link", exact: true }).click(),
      expectCompleted: (page) => expect(page.getByRole("dialog", { name: "Nuevo link de invitación" })).toBeVisible(),
    },
  },
  "/[slug]/tribu": {
    status: "screen",
    access: "leader",
    protagonist: { role: "heading", name: "Miembros" },
    task: followLinkTask("Ir a invitar a un miembro", "Invitar miembro", /\/invitaciones$/),
  },
  "/[slug]/canales": {
    status: "screen",
    access: "leader",
    protagonist: { role: "heading", name: "Nuevo canal" },
    knownTooltipGaps: tooltipGaps(
      ["Elegir ícono", "Eliminar"],
      "El selector de ícono y el botón de eliminar canal solo tienen aria-label; falta envolverlos en el Tooltip compartido."
    ),
    task: defineTask({
      description: "Crear un canal con ícono y nombre",
      maxClicks: 3,
      perform: async (page) => {
        const channelName = `Canal ${Date.now()}`.slice(0, 30);
        await page.getByRole("button", { name: "Elegir ícono" }).first().click();
        await page.getByRole("button", { name: "smirking face" }).click();
        await page.getByRole("textbox", { name: "Nombre" }).first().fill(channelName);
        await page.getByRole("button", { name: "Crear canal", exact: true }).click();
        return channelName;
      },
      // Solo las filas de «Canales configurados»: el borrador del formulario de alta también guarda el nombre mientras el envío no termina.
      expectCompleted: (page, channelName) =>
        expect
          .poll(() =>
            page
              .getByRole("list", { name: "Canales configurados" })
              .getByRole("textbox", { name: "Nombre" })
              .evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value))
          )
          .toContain(channelName),
    }),
  },
  "/[slug]/historia": {
    status: "screen",
    access: "leader",
    protagonist: { role: "textbox", name: "Historia de la tribu" },
    task: {
      description: "Escribir y guardar la historia de la tribu",
      maxClicks: 1,
      perform: async (page) => {
        // Texto distinto en cada corrida: con el mismo contenido ya guardado, «Guardar» queda deshabilitado.
        await page.getByRole("textbox", { name: "Historia de la tribu" }).fill(`Historia escrita por el chequeo de lo principal primero ${Date.now()}.`);
        await page.getByRole("button", { name: "Guardar", exact: true }).click();
      },
      expectCompleted: (page) => expect(page.getByText("Historia actualizada.")).toBeVisible(),
    },
    knownTooltipGaps: HISTORY_TOOLBAR_TOOLTIP_GAPS,
    hiddenState: {
      description: "el texto de la historia al pasar a «Vista previa»",
      field: (page) => page.getByRole("textbox", { name: "Historia de la tribu" }),
      hide: (page) => page.getByRole("tab", { name: "Vista previa" }).click(),
      show: (page) => page.getByRole("tab", { name: "Edición" }).click(),
    },
  },
  "/[slug]/ajustes": {
    status: "screen",
    access: "leader",
    protagonist: { role: "region", name: "Identidad" },
    task: saveFormTask("Guardar los ajustes de identidad", "Ajustes actualizados."),
  },
  "/[slug]/academia/verificacion": {
    status: "screen",
    access: "leader",
    protagonist: { role: "heading", name: "Verificación de vinculación" },
    task: followLinkTask("Volver a la academia", "Volver a la academia", /\/academia$/),
  },
};

/** Routes whose entries are pending, with the reason each one cannot be checked yet. */
const PENDING_SCREENS: Record<string, string> = {
  "/auth/signin": PENDING_REASON.needsProtagonist,
  "/-/crear": "El líder sembrado no tiene permiso para crear tribus, así que la pantalla muestra otro estado.",
  "/[slug]/bienvenida": "Su botón «Guardar» no se habilita editando un solo campo; falta definir qué es la tarea frecuente.",
  "/[slug]/meritos": PENDING_REASON.noFrequentTask,
  "/[slug]/invitaciones/metricas": PENDING_REASON.noFrequentTask,
  "/[slug]/precios": PENDING_REASON.needsProtagonist,
  "/[slug]/suscripcion": PENDING_REASON.needsSeed,
  "/[slug]/academia/gestionar": PENDING_REASON.needsProtagonist,
  "/[slug]/invitar/[token]": PENDING_REASON.dynamicToken,
  "/[slug]/academia/admissions": PENDING_REASON.needsProtagonist,
  "/[slug]/academia/admissions/activity": PENDING_REASON.needsProtagonist,
  "/[slug]/academia/admissions/allowlist": PENDING_REASON.needsProtagonist,
  "/[slug]/academia/admissions/allowlist/imports": PENDING_REASON.needsSeed,
  "/[slug]/academia/admissions/history/[requestId]": PENDING_REASON.dynamicToken,
  "/[slug]/academia/admissions/invitations": PENDING_REASON.needsProtagonist,
  "/[slug]/academia/admissions/messaging": PENDING_REASON.needsSeed,
  "/[slug]/academia/admissions/messaging/connections": PENDING_REASON.needsSeed,
  "/[slug]/academia/admissions/notifications": PENDING_REASON.needsSeed,
  "/[slug]/academia/admissions/settings": PENDING_REASON.needsProtagonist,
  "/admissions/[slug]": PENDING_REASON.needsSeed,
  "/admissions/[slug]/legacy/[token]": PENDING_REASON.dynamicToken,
  "/admissions/invitations/[token]": PENDING_REASON.dynamicToken,
  "/admissions/requests/[requestId]": PENDING_REASON.dynamicToken,
};

for (const [route, reason] of Object.entries(PENDING_SCREENS)) {
  MAIN_SCREENS[route] = { status: "pending", reason };
}

export { TRIBE_PATH_SEGMENT };
