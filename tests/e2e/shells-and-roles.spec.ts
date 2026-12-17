import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { loadFictitiousAccounts } from "../../scripts/lib/local-e2e.mjs";

const accounts =
  process.env.E2E_CONFIRM === "E2E" ? loadFictitiousAccounts() : null;

const AUTH_CACHE_DIR = path.join(process.cwd(), "test-results", ".auth");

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

/**
 * Authenticates at most once per role per run via storageState (per .clinerules/11),
 * respecting Better Auth's 5 logins / 60s IP rate limit without relaxing server controls.
 */
async function ensureRoleStorageState(
  browser: Browser,
  roleKey: "titular" | "secretary" | "patient",
  credentials: { email: string; password: string }
): Promise<string> {
  fs.mkdirSync(AUTH_CACHE_DIR, { recursive: true });
  const statePath = path.join(AUTH_CACHE_DIR, `${roleKey}.json`);

  if (fs.existsSync(statePath)) {
    const stat = fs.statSync(statePath);
    if (Date.now() - stat.mtimeMs < 5 * 60_000) {
      return statePath;
    }
  }

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInThroughUi(page, credentials.email, credentials.password);
  await ctx.storageState({ path: statePath });
  await ctx.close();
  return statePath;
}

test.describe("Guardas de rotas protegidas e experiências autenticadas", () => {
  test("visitante anônimo em /painel e /painel/conta é redirecionado para /login, e /conta responde 308", async ({
    page,
    request,
  }) => {
    const redirectRes = await request.get("/conta", { maxRedirects: 0 });
    expect(redirectRes.status()).toBe(308);
    expect(redirectRes.headers()["location"]).toContain("/painel/conta");

    await page.goto("/painel");
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/painel/conta");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("Dr. Douglas Vaz (Médico e administrador unificado): sidebar desktop recolhível + drawer e barra inferior mobile", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular) {
      throw new Error(
        "Contas fictícias locais ausentes para o aceite autenticado (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    const storageState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const context = await browser.newContext({
      storageState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    // Desktop viewport checks (>= 901px)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/painel");

    const shell = page.locator(".app-shell");
    await expect(shell).toHaveAttribute("data-experience", "professional");
    await expect(page.getByText("Médico e administrador").first()).toBeVisible();

    const sidebar = page.locator("#app-desktop-sidebar");
    await expect(sidebar).toBeVisible();
    const expandedBox = await sidebar.boundingBox();
    expect(Math.round(expandedBox?.width ?? 0)).toBe(284);

    const collapseBtn = page.getByRole("button", { name: "Recolher menu lateral" });
    await collapseBtn.click();
    await expect(shell).toHaveAttribute("data-collapsed", "true");

    await page.waitForTimeout(250);
    const collapsedBox = await sidebar.boundingBox();
    expect(Math.round(collapsedBox?.width ?? 0)).toBe(76);

    await expect(
      sidebar.getByRole("link", { name: "Minha conta e segurança" })
    ).toHaveAttribute("href", "/painel/conta");

    await page.reload();
    await expect(shell).toHaveAttribute("data-collapsed", "true");

    // Mobile responsive check (360px): topbar title, bottom nav >=44px, drawer Escape & zero overflow
    await page.setViewportSize({ width: 360, height: 780 });
    await expect(page.locator(".app-topbar-title")).toHaveText("Visão geral");

    const bottomNav = page.getByRole("navigation", { name: "Navegação rápida do painel" });
    await expect(bottomNav).toBeVisible();
    const agendaQuickLink = bottomNav.getByRole("link", { name: "Agenda" });
    const quickBox = await agendaQuickLink.boundingBox();
    expect(quickBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await agendaQuickLink.click();
    await page.waitForURL("**/painel/agenda");
    await expect(page.locator(".app-topbar-title")).toHaveText("Agenda");

    const moreBtn = bottomNav.getByRole("button", { name: "Mais opções do menu" });
    await expect(moreBtn).toBeVisible();

    const drawerBtn = page.getByRole("button", { name: "Abrir menu" });
    await drawerBtn.click();
    const drawerDialog = page.getByRole("dialog", {
      name: "Menu completo do painel profissional",
    });
    await expect(drawerDialog).toBeVisible();
    await expect(bottomNav).toBeHidden();
    await expect(page.locator("#app-desktop-sidebar")).toHaveAttribute("inert", "");
    await expect(page.locator(".app-topbar")).toHaveAttribute("inert", "");

    await page.keyboard.press("Tab");
    const focusInsideDrawer = await drawerDialog.evaluate((el) =>
      el.contains(document.activeElement)
    );
    expect(focusInsideDrawer).toBe(true);

    await page.keyboard.press("Escape");
    await expect(drawerDialog).toBeHidden();
    await expect(drawerBtn).toBeFocused();

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);

    // Drawer auto-closes when expanding viewport back to desktop
    await drawerBtn.click();
    await expect(drawerDialog).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(drawerDialog).toBeHidden();

    await context.close();
  });

  test("Secretaria e Portal do paciente mantêm escopos e navegações separados", async ({
    browser,
  }) => {
    if (!accounts?.secretary || !accounts?.patient) {
      throw new Error("Contas fictícias de secretaria e paciente ausentes.");
    }

    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);
    const patState = await ensureRoleStorageState(browser, "patient", accounts.patient);

    // 1) Secretaria -> Painel profissional com escopo restrito
    const secContext = await browser.newContext({
      storageState: secState,
      viewport: { width: 1280, height: 800 },
    });
    const secPage = await secContext.newPage();
    await secPage.goto("/painel");
    await expect(secPage.locator(".app-shell")).toHaveAttribute(
      "data-experience",
      "professional"
    );
    await expect(secPage.getByText("Secretaria").first()).toBeVisible();
    await secContext.close();

    // 2) Paciente -> Portal do paciente isolado com sidebar própria e adaptação mobile própria
    const patContext = await browser.newContext({
      storageState: patState,
      viewport: { width: 1280, height: 800 },
    });
    const patPage = await patContext.newPage();
    await patPage.goto("/painel");

    await expect(patPage.locator(".app-shell")).toHaveAttribute("data-experience", "patient");
    await expect(
      patPage.getByRole("navigation", { name: "Navegação do portal do paciente" })
    ).toBeVisible();
    await expect(patPage.getByText("Portal do paciente").first()).toBeVisible();
    await expect(patPage.getByText("Painel profissional")).toHaveCount(0);

    // Check mobile adaptation of Patient Portal at 320px narrow viewport
    await patPage.setViewportSize({ width: 320, height: 680 });
    const patBottomNav = patPage.getByRole("navigation", {
      name: "Navegação rápida do portal do paciente",
    });
    await expect(patBottomNav).toBeVisible();
    const overflow320 = await patPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow320).toBe(false);
    await patContext.close();
  });
});
