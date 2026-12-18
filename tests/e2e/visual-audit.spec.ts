import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { loadFictitiousAccounts } from "../../scripts/lib/local-e2e.mjs";

const accounts =
  process.env.E2E_CONFIRM === "E2E" ? loadFictitiousAccounts() : null;

// Mesmo cache dos demais specs: dentro de uma execução completa os logins são
// compartilhados e o limite de 5 tentativas/min por IP não é estourado.
const AUTH_CACHE_DIR = path.join(process.cwd(), "test-results", ".auth");
const VISUAL_DIR = path.join(process.cwd(), "test-results", "visual");

test.describe.configure({ timeout: 360_000 });

async function signInThroughUi(page: Page, email: string, password: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto("/login");
    await page.getByLabel("E-mail cadastrado").fill(email);
    await page.getByLabel("Senha").fill(password);
    const [signInResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/api/auth/sign-in/email")),
      page.getByRole("button", { name: "Entrar na área autenticada" }).click(),
    ]);
    if (signInResponse.status() === 429) {
      const retryAfter = Number(
        signInResponse.headers()["x-retry-after"] ??
          signInResponse.headers()["retry-after"] ??
          "61"
      );
      await page.waitForTimeout(Math.min(64_000, Math.max(2000, retryAfter * 1000 + 1000)));
      continue;
    }
    expect(signInResponse.status()).toBe(200);
    await page.waitForURL("**/painel");
    return;
  }
  throw new Error("Unable to sign in after Retry-After waits");
}

async function ensureRoleStorageState(
  browser: Browser,
  roleKey: "titular" | "secretary" | "patient",
  credentials: { email: string; password: string }
): Promise<string> {
  fs.mkdirSync(AUTH_CACHE_DIR, { recursive: true });
  const statePath = path.join(AUTH_CACHE_DIR, `${roleKey}.json`);
  if (fs.existsSync(statePath)) {
    const stat = fs.statSync(statePath);
    if (Date.now() - stat.mtimeMs < 5 * 60_000) return statePath;
  }
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInThroughUi(page, credentials.email, credentials.password);
  await ctx.storageState({ path: statePath });
  await ctx.close();
  return statePath;
}

function slugForRoute(route: string): string {
  return route === "/" ? "home" : route.replace(/^\//, "").replace(/\//g, "-");
}

async function saveScreenshot(
  page: Page,
  route: string,
  width: number,
  fullPage = true
) {
  fs.mkdirSync(VISUAL_DIR, { recursive: true });
  const file = path.join(VISUAL_DIR, `${slugForRoute(route)}-${width}.png`);
  // `caret: "initial"` evita que o Playwright injete `caret-color` no DOM durante
  // a hidratação (o que geraria um falso aviso de mismatch).
  await page.screenshot({ path: file, fullPage, caret: "initial" });
  return file;
}

async function auditPageLayout(page: Page) {
  return page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const primary = getComputedStyle(document.documentElement)
      .getPropertyValue("--brand-primary")
      .trim()
      .toUpperCase();

    const brokenImages: string[] = [];
    for (const img of Array.from(document.images)) {
      const rect = img.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && img.complete && img.naturalWidth === 0) {
        brokenImages.push((img.currentSrc || img.src || "img").slice(0, 120));
      }
    }

    const smallText: Array<{ text: string; fontSize: number; className: string }> = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = (node.textContent ?? "").trim();
      if (!text) continue;
      const el = node.parentElement;
      if (!el) continue;
      if (el.closest("[aria-hidden='true'], script, style, noscript, svg")) continue;
      const style = window.getComputedStyle(el);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        Number.parseFloat(style.opacity) === 0
      ) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const fontSize = Number.parseFloat(style.fontSize);
      if (fontSize < 11.9) {
        smallText.push({
          text: text.slice(0, 48),
          fontSize,
          className: typeof el.className === "string" ? el.className.slice(0, 60) : "",
        });
      }
    }

    return { overflow, primary, brokenImages, smallText: smallText.slice(0, 6) };
  });
}

function collectConsoleErrors(page: Page, sink: string[]) {
  page.on("console", (msg) => {
    if (msg.type() === "error") sink.push(msg.text());
  });
  page.on("pageerror", (err) => sink.push(err.message));
}

async function evaluateFloatingMenuFit(menu: Locator) {
  return menu.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let clipped = false;
    let clipReason = "";
    let ancestor = el.parentElement;
    while (ancestor && ancestor !== document.documentElement) {
      const style = window.getComputedStyle(ancestor);
      const clipsX = ["hidden", "auto", "scroll", "clip"].includes(style.overflowX);
      const clipsY = ["hidden", "auto", "scroll", "clip"].includes(style.overflowY);
      if (clipsX || clipsY) {
        const ancestorRect = ancestor.getBoundingClientRect();
        if (
          clipsX &&
          (rect.left < ancestorRect.left - 1 || rect.right > ancestorRect.right + 1)
        ) {
          clipped = true;
          clipReason = `x:${String(ancestor.className).slice(0, 80)}`;
          break;
        }
        if (
          clipsY &&
          (rect.top < ancestorRect.top - 1 || rect.bottom > ancestorRect.bottom + 1)
        ) {
          clipped = true;
          clipReason = `y:${String(ancestor.className).slice(0, 80)}`;
          break;
        }
      }
      ancestor = ancestor.parentElement;
    }
    return {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
      vw,
      vh,
      clipped,
      clipReason,
    };
  });
}

const PUBLIC_ROUTES = [
  "/",
  "/sobre",
  "/tratamentos",
  "/consulta-online",
  "/agendar",
  "/contato",
  "/privacidade",
  "/blog",
  "/login",
];

const TITULAR_ROUTES = [
  "/painel",
  "/painel/pacientes",
  "/painel/agenda",
  "/painel/prontuarios",
  "/painel/documentos-emitidos",
  "/painel/conteudos",
  "/painel/conteudos/novo",
  "/painel/administracao",
  "/painel/administracao/configuracoes",
  "/painel/conta",
];

const SECRETARY_ROUTES = ["/painel", "/painel/agenda", "/painel/pacientes", "/painel/conta"];

const PATIENT_ROUTES = [
  "/painel",
  "/painel/acompanhamento",
  "/painel/documentos",
  "/painel/contatos-apoio",
  "/painel/conta",
];

const WIDTHS = [1280, 768, 375, 320];
const SHOT_WIDTHS = [1280, 375];
const HEIGHT_FOR_WIDTH: Record<number, number> = { 1280: 860, 768: 900, 375: 812, 320: 720 };

async function waitForHydration(page: Page) {
  await page
    .waitForFunction(() => document.readyState === "complete", null, { timeout: 15_000 })
    .catch(() => {});
  const hasShell = (await page.locator(".app-shell").count()) > 0;
  if (hasShell) {
    // `AppShell` marca `data-ready="true"` após montar no cliente (useEffect/rAF).
    await page
      .waitForSelector('.app-shell[data-ready="true"]', { timeout: 15_000 })
      .catch(() => {});
  }
  await page.waitForTimeout(300);
}

async function auditRoutes(
  page: Page,
  routes: string[],
  tag: string,
  consoleErrors: string[]
): Promise<string[]> {
  const violations: string[] = [];
  for (const route of routes) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: HEIGHT_FOR_WIDTH[width] ?? 860 });
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await waitForHydration(page);
      const result = await auditPageLayout(page);
      const label = `${tag} ${route} @${width}`;
      if (result.overflow) violations.push(`${label}: overflow horizontal`);
      if (result.primary !== "#0367A6") {
        violations.push(`${label}: --brand-primary inesperado (${result.primary})`);
      }
      if (result.brokenImages.length > 0) {
        violations.push(`${label}: imagens quebradas (${result.brokenImages.join(", ")})`);
      }
      if (result.smallText.length > 0) {
        violations.push(`${label}: texto menor que 12px (${JSON.stringify(result.smallText)})`);
      }
      if (SHOT_WIDTHS.includes(width)) {
        await saveScreenshot(page, `${tag}-${route}`, width);
      }
    }
  }
  if (consoleErrors.length > 0) {
    violations.push(`${tag}: erros de console (${consoleErrors.slice(0, 5).join(" | ")})`);
  }
  return violations;
}

test.describe("Auditoria visual de todo o sistema (desktop, tablet e mobile)", () => {
  test("páginas públicas: overflow, tipografia, imagens, tokens e screenshots", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    collectConsoleErrors(page, consoleErrors);
    const violations = await auditRoutes(page, PUBLIC_ROUTES, "publico", consoleErrors);
    expect(violations, violations.join("\n")).toEqual([]);
  });

  test("titular: todas as páginas do painel profissional em 1280/768/375/320", async ({
    browser,
  }) => {
    if (!accounts?.titular) {
      throw new Error(
        "Contas fictícias locais ausentes (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }
    const storageState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const context = await browser.newContext({ storageState });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    collectConsoleErrors(page, consoleErrors);
    const violations = await auditRoutes(page, TITULAR_ROUTES, "titular", consoleErrors);
    expect(violations, violations.join("\n")).toEqual([]);
    await context.close();
  });

  test("secretaria e paciente: painéis restritos sem overflow ou texto ilegível", async ({
    browser,
  }) => {
    if (!accounts?.secretary || !accounts?.patient) {
      throw new Error(
        "Contas fictícias locais ausentes (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }
    const violations: string[] = [];

    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);
    const secContext = await browser.newContext({ storageState: secState });
    const secPage = await secContext.newPage();
    const secErrors: string[] = [];
    collectConsoleErrors(secPage, secErrors);
    violations.push(...(await auditRoutes(secPage, SECRETARY_ROUTES, "secretaria", secErrors)));
    await secContext.close();

    const patState = await ensureRoleStorageState(browser, "patient", accounts.patient);
    const patContext = await browser.newContext({ storageState: patState });
    const patPage = await patContext.newPage();
    const patErrors: string[] = [];
    collectConsoleErrors(patPage, patErrors);
    violations.push(...(await auditRoutes(patPage, PATIENT_ROUTES, "paciente", patErrors)));
    await patContext.close();

    expect(violations, violations.join("\n")).toEqual([]);
  });

  test("interações visuais: menu de ações sem recorte/scroll, colunas, densidade, ⌘K e ficha", async ({
    browser,
  }) => {
    if (!accounts?.titular) {
      throw new Error(
        "Contas fictícias locais ausentes (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }
    const storageState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const context = await browser.newContext({
      storageState,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    collectConsoleErrors(page, consoleErrors);

    await page.goto("/painel/pacientes");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { level: 1, name: "Pacientes" })).toBeVisible();
    const rows = page.locator(".data-table .data-table-cell-title");
    await expect(rows.first()).toBeVisible();
    const firstName = (await rows.first().innerText()).trim();

    // Botões da barra de ferramentas precisam ser distintos e informar estado
    const densityBtn = page.getByRole("button", { name: "Usar densidade compacta" });
    const columnsBtn = page.getByRole("button", { name: "Escolher colunas visíveis" });
    await expect(densityBtn).toBeVisible();
    await expect(columnsBtn).toBeVisible();
    await densityBtn.click();
    const densityOn = page.getByRole("button", { name: "Usar densidade confortável" });
    await expect(densityOn).toHaveAttribute("aria-pressed", "true");
    await densityOn.click();
    await expect(densityBtn).toHaveAttribute("aria-pressed", "false");

    // Menu de ações da linha: não pode ser recortado nem criar scroll interno na tabela
    const actionsBtn = page.getByRole("button", { name: `Ações de ${firstName}` }).first();
    await actionsBtn.click();
    const rowMenu = page.getByRole("menu", { name: `Ações de ${firstName}` });
    await expect(rowMenu).toBeVisible();

    const menuFit = await evaluateFloatingMenuFit(rowMenu);
    expect(menuFit.left, "menu fora da viewport (esquerda)").toBeGreaterThanOrEqual(0);
    expect(menuFit.top, "menu fora da viewport (topo)").toBeGreaterThanOrEqual(0);
    expect(menuFit.right, "menu fora da viewport (direita)").toBeLessThanOrEqual(menuFit.vw);
    expect(menuFit.bottom, "menu fora da viewport (base)").toBeLessThanOrEqual(menuFit.vh);
    expect(
      menuFit.clipped,
      `menu de ações recortado por ${menuFit.clipReason}`
    ).toBe(false);

    const tableScroll = await page.locator(".data-table-scroll").evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    expect(
      tableScroll.scrollHeight,
      "tabela criou rolagem vertical interna ao abrir o menu"
    ).toBeLessThanOrEqual(tableScroll.clientHeight + 1);

    await saveScreenshot(page, "titular-menu-acoes-aberto", 1280, false);

    await page.keyboard.press("Escape");
    await expect(rowMenu).toBeHidden();
    await expect(actionsBtn).toBeFocused();

    // Menu de colunas: também não pode ser recortado pelo card
    await columnsBtn.click();
    const colsMenu = page.getByRole("menu", { name: "Colunas visíveis" });
    await expect(colsMenu).toBeVisible();
    const colsFit = await evaluateFloatingMenuFit(colsMenu);
    expect(colsFit.left).toBeGreaterThanOrEqual(0);
    expect(colsFit.right).toBeLessThanOrEqual(colsFit.vw);
    expect(colsFit.top).toBeGreaterThanOrEqual(0);
    expect(colsFit.bottom).toBeLessThanOrEqual(colsFit.vh);
    expect(colsFit.clipped, `menu de colunas recortado por ${colsFit.clipReason}`).toBe(false);

    await page.getByRole("menuitemcheckbox", { name: "Histórico" }).click();
    await expect(page.locator(".data-table thead th", { hasText: "Histórico" })).toHaveCount(0);
    await page.getByRole("menuitem", { name: "Restaurar colunas" }).click();
    await expect(page.locator(".data-table thead th", { hasText: "Histórico" })).toBeVisible();

    // Paleta ⌘K: foco contido, sem overflow e foco devolvido ao gatilho
    const searchTrigger = page.getByRole("button", { name: "Abrir busca global" });
    await searchTrigger.click();
    const palette = page.getByRole("dialog", { name: "Busca global do painel" });
    await expect(palette).toBeVisible();
    const paletteBox = await palette.boundingBox();
    expect(paletteBox?.x ?? 0).toBeGreaterThanOrEqual(0);
    expect((paletteBox?.x ?? 0) + (paletteBox?.width ?? 0)).toBeLessThanOrEqual(1281);
    const paletteInput = page.getByRole("combobox", { name: "Busca global do painel" });
    await paletteInput.fill(firstName);
    await expect(
      page.getByRole("option", { name: new RegExp(firstName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first()
    ).toBeVisible({ timeout: 10_000 });
    await saveScreenshot(page, "titular-paleta-cmdk", 1280, false);
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    await expect(searchTrigger).toBeFocused();

    // Ficha em drawer: dentro da viewport e fecha com Escape
    await actionsBtn.click();
    await page.getByRole("menuitem", { name: "Abrir ficha" }).click();
    const drawer = page.getByRole("dialog", { name: firstName });
    await expect(drawer).toBeVisible();
    // O drawer tem animação de entrada (framer-motion, 220ms): aguardar assentar.
    await expect
      .poll(
        async () => {
          const box = await drawer.boundingBox();
          return Math.round((box?.x ?? 0) + (box?.width ?? 0));
        },
        { timeout: 3_000 }
      )
      .toBeLessThanOrEqual(1281);
    const drawerBox = await drawer.boundingBox();
    expect(drawerBox?.x ?? 0).toBeGreaterThanOrEqual(0);
    await saveScreenshot(page, "titular-ficha-paciente", 1280, false);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();

    expect(consoleErrors, consoleErrors.join(" | ")).toEqual([]);
    await context.close();
  });
});

