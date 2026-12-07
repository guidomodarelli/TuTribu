// @vitest-environment node
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, resolve, sep } from "node:path";
import { chromium } from "@playwright/test";
import { Button, Heading, Input } from "@golfo/ui";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

const require = createRequire(import.meta.url);
const sharedUiDirectory = dirname(require.resolve("@golfo/ui/styles.css"));
const loopback = "127.0.0.1";
const compactViewport = { width: 390, height: 720 };
const desktopViewport = { width: 1280, height: 720 };

const labels = {
  title: "Datos del espacio",
  section: "Información general",
  field: "Nombre",
  hint: "Visible para tus miembros.",
  save: "Guardar cambios",
} as const;

it("keeps the shared heading hierarchy and compact control tokens in Chromium", async () => {
  const markup = renderToStaticMarkup(
    <main>
      <Heading level={1}>{labels.title}</Heading>
      <section aria-labelledby="sample-section">
        <Heading level={2} id="sample-section">{labels.section}</Heading>
        <Input label={labels.field} description={labels.hint} />
        <Button size="sm">{labels.save}</Button>
      </section>
    </main>
  );
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", `http://${loopback}`);
    if (pathname === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(`<!doctype html><link rel="stylesheet" href="/styles.css">${markup}`);
      return;
    }
    const assetPath = resolve(sharedUiDirectory, `.${pathname}`);
    const mimeType = extname(assetPath) === ".css" ? "text/css" : "font/woff2";
    if (!assetPath.startsWith(sharedUiDirectory + sep)) {
      response.writeHead(404).end();
      return;
    }
    void readFile(assetPath).then(
      (asset) => response.writeHead(200, { "Content-Type": mimeType }).end(asset),
      () => response.writeHead(404).end(),
    );
  });
  await new Promise<void>((ready) => server.listen(0, loopback, ready));

  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No se inició el servidor de estilos.");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.goto(`http://${loopback}:${address.port}`);
      await page.evaluate(() => document.fonts.ready.then(() => true));

      const title = page.getByRole("heading", { level: 1, name: labels.title });
      const section = page.getByRole("heading", { level: 2, name: labels.section });
      const field = page.getByRole("textbox", { name: labels.field });
      const save = page.getByRole("button", { name: labels.save });

      for (const viewport of [compactViewport, desktopViewport]) {
        await page.setViewportSize(viewport);
        const titleSize = await title.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
        const sectionSize = await section.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
        const fieldSizes = await field.evaluate((element: HTMLInputElement) => {
          const label = element.labels?.item(0);
          const hint = element.ownerDocument.getElementById(element.getAttribute("aria-describedby") ?? "");
          if (!label || !hint) throw new Error("El campo debe tener etiqueta y descripción asociadas.");
          return {
            label: Number.parseFloat(getComputedStyle(label).fontSize),
            hint: Number.parseFloat(getComputedStyle(hint).fontSize),
          };
        });
        const action = await save.evaluate((element) => {
          const probe = document.createElement("span");
          probe.style.cssText = "position:absolute; height:var(--control-height-sm); border-radius:var(--radius-control);";
          document.body.append(probe);
          const style = getComputedStyle(element);
          const controlHeight = probe.getBoundingClientRect().height;
          const controlRadius = getComputedStyle(probe).borderTopLeftRadius;
          probe.remove();
          return {
            controlHeight,
            controlRadius,
            height: element.getBoundingClientRect().height,
            radius: style.borderTopLeftRadius,
            inlineStartPadding: Number.parseFloat(style.paddingInlineStart),
            inlineEndPadding: Number.parseFloat(style.paddingInlineEnd),
            gap: Number.parseFloat(style.columnGap),
            fontSize: Number.parseFloat(style.fontSize),
          };
        });

        expect(titleSize).toBeGreaterThan(sectionSize);
        expect(sectionSize).toBeGreaterThan(fieldSizes.label);
        expect(fieldSizes.label).toBeGreaterThan(fieldSizes.hint);
        expect(action.controlHeight).toBeGreaterThan(0);
        expect(action.height).toBe(action.controlHeight);
        expect(action.inlineStartPadding).toBe(12);
        expect(action.inlineEndPadding).toBe(12);
        expect(action.gap).toBe(8);
        expect(action.fontSize).toBe(14);
        expect(action.radius).toBe(action.controlRadius);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((closed) => server.close(() => closed()));
  }
});
