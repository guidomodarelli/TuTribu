/**
 * Validates the «Lo principal primero» rule on the registered screens
 * (`tests/support/main-screens.ts`, rule in
 * `docs/conventions/interface-components.htm#main-first`) on the production
 * build: the protagonist is visible without scrolling at 1440x900 and 390x844,
 * the most frequent task stays within its click budget, icon-only controls
 * carry an accessible name and a tooltip, and the editable state a screen
 * hides survives hiding it.
 *
 * Anonymous screens run on any build; leader screens need the seeded session
 * from `pnpm test:ui` (NEON_API_KEY + NEON_PROJECT_ID or E2E_DATABASE_URL).
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import {
  UI_TEST_ORIGIN,
  UI_TEST_SESSION_COOKIE_NAME,
  UI_TEST_SESSION_ENV,
} from "../../scripts/e2e/ui-test-environment.mjs";
import { formatMainFirstFailure } from "../support/main-first-error";
import {
  MAIN_SCREENS,
  SHELL_TOOLTIP_GAPS,
  TRIBE_PATH_SEGMENT,
  type TooltipGap,
} from "../support/main-screens";

const seededSession = {
  sessionCookie: process.env[UI_TEST_SESSION_ENV.sessionCookie] ?? "",
  tribeSlug: process.env[UI_TEST_SESSION_ENV.tribeSlug] ?? "",
};

const VIEWPORTS = {
  desktop: { height: 900, width: 1440 },
  mobile: { height: 844, width: 390 },
} as const;
/** Binding that the page calls on every trusted click, so counts survive navigations. */
const CLICK_BINDING_NAME = "recordMainFirstClick";
/** Visible height a protagonist needs inside the first viewport to count as seen. */
const MINIMUM_VISIBLE_PROTAGONIST_PX = 48;
/** Wait for a tooltip to open after hovering; longer than the shared tooltip delay. */
const TOOLTIP_TIMEOUT_MS = 3000;
/** Upper bound for a screen to show its protagonist, including a cold server route. */
const SCREEN_READY_TIMEOUT_MS = 15_000;

const checkedScreens = Object.entries(MAIN_SCREENS).flatMap(([route, entry]) =>
  entry.status === "screen" ? [{ entry, route }] : []
);

/** Resolves the registry route into a URL, using the seeded tribe for `[slug]`. */
function buildScreenPath(route: string): string {
  return route.replace(TRIBE_PATH_SEGMENT, seededSession.tribeSlug);
}

/** Signs the context in as the seeded leader before visiting a leader screen. */
async function signInAsLeader(context: BrowserContext) {
  await context.addCookies([
    {
      httpOnly: true,
      name: UI_TEST_SESSION_COOKIE_NAME,
      sameSite: "Lax",
      url: UI_TEST_ORIGIN,
      value: seededSession.sessionCookie,
    },
  ]);
}

/** Opens the screen and waits until the page finished loading its data. */
async function openScreen(page: Page, route: string) {
  await page.goto(buildScreenPath(route), { waitUntil: "networkidle" });
}

test.beforeEach(async ({ context, hasTouch }, testInfo) => {
  test.skip(hasTouch, "Los chequeos fijan sus propios anchos y usan el mouse; los proyectos táctiles repetirían lo mismo.");
  const needsLeader = testInfo.title.includes("[leader]");
  test.skip(
    needsLeader && !seededSession.sessionCookie,
    "Needs the seeded session from `pnpm test:ui` (NEON_API_KEY + NEON_PROJECT_ID or E2E_DATABASE_URL)."
  );
  if (needsLeader) await signInAsLeader(context);
});

for (const { entry, route } of checkedScreens) {
  const accessLabel = `[${entry.access}]`;

  for (const viewport of Object.values(VIEWPORTS)) {
    test(`${accessLabel} ${route}: el protagonista se ve sin scroll a ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openScreen(page, route);
      const protagonist = page.getByRole(entry.protagonist.role, { name: entry.protagonist.name }).first();
      const description = `${entry.protagonist.role} «${entry.protagonist.name}»`;

      await protagonist.waitFor({ state: "visible", timeout: SCREEN_READY_TIMEOUT_MS }).catch((error: unknown) => {
        throw new Error(
          formatMainFirstFailure({
            what: `En ${route} no aparece el protagonista (${description}).`,
            why: "Sin protagonista la pantalla no abre en lo que la persona vino a ver o hacer.",
            how: `Mostralo apenas entra la persona o corregí su rol y nombre en la entrada de ${route} de tests/support/main-screens.ts.`,
          }),
          { cause: error }
        );
      });
      const box = await protagonist.evaluate((element) => {
        const { height, top } = element.getBoundingClientRect();
        return { height, top, viewportHeight: window.innerHeight };
      });

      const visibleHeight = Math.min(box.height, MINIMUM_VISIBLE_PROTAGONIST_PX);

      if (box.top < 0 || box.top + visibleHeight > box.viewportHeight) {
        throw new Error(
          formatMainFirstFailure({
            what: `En ${route} el protagonista (${description}) empieza en y=${Math.round(box.top)}px y el primer viewport de ${viewport.width}x${viewport.height} llega a ${box.viewportHeight}px.`,
            why: "Lo principal de la pantalla queda fuera de la vista y la persona tiene que hacer scroll para encontrarlo.",
            how: `Subí el protagonista y bajá o plegá lo que lo empuja (docs/conventions/interface-components.htm#main-first); si lo que se ve primero es otra cosa, corregí la entrada de ${route} en tests/support/main-screens.ts.`,
          })
        );
      }
    });
  }

  test(`${accessLabel} ${route}: la tarea frecuente no supera ${entry.task.maxClicks} clic(s)`, async ({ context, page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    let clicks = 0;
    await context.exposeBinding(CLICK_BINDING_NAME, () => {
      clicks += 1;
    });
    await context.addInitScript((bindingName) => {
      document.addEventListener(
        "click",
        (event) => {
          const recordClick = (window as unknown as Record<string, () => void>)[bindingName];
          if (event.isTrusted) recordClick();
        },
        true
      );
    }, CLICK_BINDING_NAME);
    await openScreen(page, route);
    await entry.task.prepare?.(page);
    clicks = 0;
    await entry.task
      .perform(page)
      .then((performed) => entry.task.expectCompleted(page, performed))
      .catch((error: unknown) => {
        throw new Error(
          formatMainFirstFailure({
            what: `En ${route} no se pudo completar la tarea «${entry.task.description}».`,
            why: "Si la acción no está a la vista o no responde, la tarea frecuente de la pantalla no se puede hacer, y sin hacerla el conteo de clics no mide nada.",
            how: `Dejá la acción visible y funcionando en la pantalla; si la pantalla cambió a propósito, actualizá la tarea de la entrada de ${route} en tests/support/main-screens.ts.`,
          }),
          { cause: error }
        );
      });

    if (clicks > entry.task.maxClicks) {
      throw new Error(
        formatMainFirstFailure({
          what: `En ${route} la tarea «${entry.task.description}» costó ${clicks} clics y el máximo es ${entry.task.maxClicks}.`,
          why: "Una tarea frecuente que pide más pasos que antes vuelve a la pantalla más lenta para quien la usa cada día.",
          how: `Dejá la acción a un clic en la pantalla (no detrás de un menú ni de una hoja); si el aumento es intencional, discutilo y subí maxClicks en la entrada de ${route} de tests/support/main-screens.ts.`,
        })
      );
    }
  });

  test(`${accessLabel} ${route}: los controles de solo ícono tienen nombre y tooltip`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    await openScreen(page, route);
    const knownGaps = [...SHELL_TOOLTIP_GAPS, ...(entry.knownTooltipGaps ?? [])];
    const controlCount = (await (await page.evaluateHandle(findIconOnlyControls, null)).getProperties()).size;
    const failures: string[] = [];
    const staleGaps: string[] = [];

    for (let controlIndex = 0; controlIndex < controlCount; controlIndex += 1) {
      // Looks the control up again each time: opening a tooltip or hydrating can replace the DOM node.
      const controlHandle = (await (await page.evaluateHandle(findIconOnlyControls, controlIndex)).getProperties()).get("0");
      const control = controlHandle?.asElement();
      if (!control) continue;
      const accessibleName = await control.evaluate(readAccessibleName);
      const isKnownGap = knownGaps.some((gap) => matchesGapName(gap, accessibleName));
      if (!accessibleName) {
        failures.push(`un control de solo ícono no tiene nombre accesible (${await control.evaluate(describeControl)})`);
        continue;
      }
      await control.scrollIntoViewIfNeeded();
      await control.hover();
      const hasTooltip = await control
        .evaluate(waitForOwnTooltip, TOOLTIP_TIMEOUT_MS)
        .catch(() => false);
      await page.mouse.move(0, 0);
      if (!hasTooltip && !isKnownGap) failures.push(`«${accessibleName}» no muestra tooltip al pasar el mouse`);
      if (hasTooltip && isKnownGap) staleGaps.push(`«${accessibleName}»`);
    }

    if (failures.length > 0) {
      throw new Error(
        formatMainFirstFailure({
          what: `En ${route} hay controles de solo ícono sin nombre o sin tooltip: ${failures.join("; ")}.`,
          why: "Un botón con solo un ícono no dice qué hace a quien no lo reconoce ni a un lector de pantalla.",
          how: "Usá el IconButton compartido (components/navigation/icon-button) para un botón, o envolvé el link en el Tooltip de @golfo/ui, con un texto que diga qué hace; si es una deuda ya conocida, listala con su motivo en SHELL_TOOLTIP_GAPS o en knownTooltipGaps de tests/support/main-screens.ts.",
        })
      );
    }
    if (staleGaps.length > 0) {
      throw new Error(
        formatMainFirstFailure({
          what: `En ${route} los controles ${staleGaps.join(", ")} ya muestran tooltip pero siguen listados como deuda conocida.`,
          why: "Una excepción que ya no hace falta oculta una regresión futura del mismo control.",
          how: "Borrá el control de SHELL_TOOLTIP_GAPS o de knownTooltipGaps en tests/support/main-screens.ts.",
        })
      );
    }
  });

  if (entry.hiddenState) {
    const { hiddenState } = entry;

    test(`${accessLabel} ${route}: esconder no es perder (${hiddenState.description})`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS.desktop);
      await openScreen(page, route);
      const typedText = `Texto escrito antes de esconder ${Date.now()}`;
      await hiddenState.field(page).fill(typedText);
      await hiddenState.hide(page);
      await hiddenState.show(page);
      const keptText = await hiddenState.field(page).inputValue();

      if (keptText !== typedText) {
        throw new Error(
          formatMainFirstFailure({
            what: `En ${route} lo escrito en ${hiddenState.description} no sigue ahí después de esconderlo y volver a mostrarlo (quedó «${keptText}»).`,
            why: "Esconder una parte de la pantalla no puede hacer perder lo que la persona ya escribió.",
            how: "Guardá al cerrar, o mantené montado el campo (por ejemplo con forceMount o hidden) para que conserve su valor.",
          })
        );
      }
      await expect(hiddenState.field(page)).toHaveValue(typedText);
    });
  }
}

/** Tells whether a known gap applies to a control with the given accessible name. */
function matchesGapName(gap: TooltipGap, accessibleName: string): boolean {
  return typeof gap.name === "string" ? gap.name === accessibleName : gap.name.test(accessibleName);
}

/**
 * Lists every visible control without visible text. A control counts as
 * text-less when none of its text nodes paints more than a 2px box, which also
 * covers visually hidden labels. Runs inside the page.
 *
 * @param requestedIndex - Position of the only control to return, or null for all of them.
 * @returns The icon-only controls, in document order.
 */
function findIconOnlyControls(requestedIndex: number | null): HTMLElement[] {
  const hasVisibleText = (control: HTMLElement) => {
    const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const box = node.parentElement?.getBoundingClientRect();
      if (node.textContent?.trim() && box && box.width > 2 && box.height > 2) return true;
    }
    return false;
  };

  const controls = [...document.querySelectorAll<HTMLElement>('button, a[href], [role="button"], [role="link"]')].filter(
    (control) => {
      const box = control.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && !hasVisibleText(control);
    }
  );

  return requestedIndex === null ? controls : controls.slice(requestedIndex, requestedIndex + 1);
}

/** Reads the accessible name a control carries (label, labelledby, text or svg title). Runs inside the page. */
function readAccessibleName(control: HTMLElement): string {
  const labelledText = control
    .getAttribute("aria-labelledby")
    ?.split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent.trim() ?? "")
    .join(" ")
    .trim();

  return (
    control.getAttribute("aria-label")?.trim() ||
    labelledText ||
    control.textContent.trim() ||
    control.querySelector("title")?.textContent.trim() ||
    ""
  );
}

/** Describes a control by tag and classes for a failure message. Runs inside the page. */
function describeControl(control: HTMLElement): string {
  return `<${control.tagName.toLowerCase()} class="${control.className.slice(0, 40)}">`;
}

/**
 * Waits until the control owns an open tooltip: Radix points the trigger's
 * `aria-describedby` at the tooltip while it is open, so a tooltip left open by
 * another control cannot satisfy this one. Runs inside the page.
 *
 * @param control - Hovered control.
 * @param timeoutMs - How long to wait for the tooltip to open.
 * @returns True once the tooltip is open, false when the wait runs out.
 */
function waitForOwnTooltip(control: HTMLElement, timeoutMs: number): Promise<boolean> {
  const ownsTooltip = () => {
    const tooltipId = control.getAttribute("aria-describedby");
    return Boolean(tooltipId && document.getElementById(tooltipId)?.closest('[role="tooltip"], [data-slot="tooltip-content"]'));
  };
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const poll = () => {
      if (ownsTooltip()) resolve(true);
      else if (Date.now() > deadline) resolve(false);
      else setTimeout(poll, 50);
    };
    poll();
  });
}
