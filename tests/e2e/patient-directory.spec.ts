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

test.describe("Gestão de pacientes (Fase 7) — busca, filtros, ficha, agendamento e limites de papel", () => {

  test("titular médico: módulo na navegação, tabela com busca/filtros/colunas, ficha, agendamento e mobile", async ({
    browser,
  }) => {
    if (!accounts?.titular) {
      throw new Error(
        "Contas fictícias locais ausentes para o aceite autenticado (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    const storageState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const context = await browser.newContext({
      storageState,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Navegação desktop
    await page.goto("/painel");
    const sidebar = page.locator("#app-desktop-sidebar");
    await expect(sidebar.getByRole("link", { name: "Pacientes" })).toHaveAttribute(
      "href",
      "/painel/pacientes"
    );

    // Página do diretório
    await page.goto("/painel/pacientes");
    await expect(page.getByRole("heading", { level: 1, name: "Pacientes" })).toBeVisible();
    await expect(page.getByText("Pacientes cadastrados")).toBeVisible();
    const searchInput = page.getByLabel("Buscar paciente por nome ou e-mail");
    await expect(searchInput).toBeVisible();

    const rows = page.locator(".data-table .data-table-cell-title");
    await expect(rows.first()).toBeVisible();
    const firstPatientName = (await rows.first().innerText()).trim();
    expect(firstPatientName.length).toBeGreaterThan(1);

    // Busca instantânea
    await searchInput.fill(firstPatientName);
    await expect(page.getByText(/Busca ativa:/)).toBeVisible();
    await expect(rows.filter({ hasText: firstPatientName }).first()).toBeVisible();

    // Filtros em chips
    const upcomingChip = page.getByRole("button", { name: /Com consulta futura/ });
    await upcomingChip.click();
    await expect(upcomingChip).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^Todos/ }).click();
    await expect(page.getByRole("button", { name: /^Todos/ })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // Colunas visíveis
    await page.getByRole("button", { name: "Escolher colunas visíveis" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Histórico" }).click();
    await expect(page.locator(".data-table thead th", { hasText: "Histórico" })).toHaveCount(0);
    await page.getByRole("menuitem", { name: "Restaurar colunas" }).click();
    await expect(page.locator(".data-table thead th", { hasText: "Histórico" })).toBeVisible();

    // Ficha lateral pelo menu de ações
    await page.getByRole("button", { name: `Ações de ${firstPatientName}` }).first().click();
    await page.getByRole("menuitem", { name: "Abrir ficha" }).click();
    const drawer = page.getByRole("dialog", { name: firstPatientName });
    await expect(drawer).toBeVisible();
    const recordsLink = drawer.getByRole("link", { name: /Ver prontuários/ });
    await expect(recordsLink).toBeVisible();
    await expect(recordsLink).toHaveAttribute(
      "href",
      new RegExp("^/painel/prontuarios\\?paciente=[0-9a-f-]{36}$")
    );
    await expect(drawer.getByRole("link", { name: /Emitir documento/ })).toBeVisible();
    await expect(drawer.getByText("E-mail de acesso")).toBeVisible();
    await drawer.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(drawer).toBeHidden();


    // Agendamento: carrega a agenda sob demanda e abre o seletor visual
    await page.getByRole("button", { name: `Ações de ${firstPatientName}` }).first().click();
    await page.getByRole("menuitem", { name: "Agendar consulta" }).click();
    const scheduleDialog = page.getByRole("dialog", { name: "Agendar nova consulta" });
    await expect(scheduleDialog).toBeVisible({ timeout: 20_000 });
    await expect(scheduleDialog.getByText(/Duração, modalidade e buffers/)).toBeVisible();
    await scheduleDialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(scheduleDialog).toBeHidden();

    // Cadastro pelo diálogo existente (sem gravar)
    await page.getByRole("button", { name: "Cadastrar paciente" }).first().click();
    const newPatientDialog = page.getByRole("dialog", { name: "Cadastrar novo paciente" });
    await expect(newPatientDialog).toBeVisible();
    await expect(newPatientDialog.getByLabel("Nome do paciente")).toBeVisible();
    await expect(newPatientDialog.getByLabel("E-mail de acesso ao portal")).toBeVisible();
    await newPatientDialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(newPatientDialog).toBeHidden();

    // Mobile: barra inferior com Pacientes (alvo >= 44px) e topbar
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/painel");
    const bottomNav = page.getByRole("navigation", { name: "Navegação rápida do painel" });
    const patientsQuickLink = bottomNav.getByRole("link", { name: "Pacientes" });
    await expect(patientsQuickLink).toBeVisible();
    const quickBox = await patientsQuickLink.boundingBox();
    expect(quickBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await patientsQuickLink.click();
    await page.waitForURL("**/painel/pacientes");
    await expect(page.locator(".app-topbar-title")).toHaveText("Pacientes");

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);

    await context.close();
  });

  test("secretaria e paciente: diretório sem atalhos clínicos e negativas de acesso", async ({ browser }) => {
    if (!accounts?.secretary || !accounts?.patient) {
      throw new Error(
        "Contas fictícias locais ausentes para o aceite autenticado (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    // Secretaria: acessa o diretório, mas não vê prontuários nem documentos emitidos
    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);
    const secContext = await browser.newContext({
      storageState: secState,
      viewport: { width: 1280, height: 800 },
    });
    const secPage = await secContext.newPage();
    await secPage.goto("/painel/pacientes");
    await expect(secPage.getByRole("heading", { level: 1, name: "Pacientes" })).toBeVisible();
    const secRows = secPage.locator(".data-table .data-table-cell-title");
    await expect(secRows.first()).toBeVisible();
    const secPatientName = (await secRows.first().innerText()).trim();
    await secPage.getByRole("button", { name: `Ações de ${secPatientName}` }).first().click();
    await secPage.getByRole("menuitem", { name: "Abrir ficha" }).click();
    const secDrawer = secPage.getByRole("dialog", { name: secPatientName });
    await expect(secDrawer).toBeVisible();
    await expect(secDrawer.getByRole("link", { name: /Ver prontuários/ })).toHaveCount(0);
    await expect(secDrawer.getByRole("link", { name: /Emitir documento/ })).toHaveCount(0);
    await expect(secDrawer.getByText("Prontuários do paciente")).toHaveCount(0);
    await secDrawer.getByRole("button", { name: "Fechar", exact: true }).click();

    const secSearchStatus = await secPage.evaluate(async () => {
      const res = await fetch("/api/medico/patients?q=fa");
      return res.status;
    });
    expect(secSearchStatus).toBe(200);

    await secPage.goto("/painel/prontuarios");
    await secPage.waitForURL(/\/painel$/);
    await secContext.close();

    // Paciente: nunca acessa o diretório nem as rotas da equipe
    const patState = await ensureRoleStorageState(browser, "patient", accounts.patient);
    const patContext = await browser.newContext({
      storageState: patState,
      viewport: { width: 1280, height: 800 },
    });
    const patPage = await patContext.newPage();
    await patPage.goto("/painel/pacientes");
    await patPage.waitForURL(/\/painel$/);
    await patPage.goto("/painel/prontuarios");
    await patPage.waitForURL(/\/painel$/);

    const patApiStatuses = await patPage.evaluate(async () => {
      const list = await fetch("/api/medico/patients?q=fa");
      const detail = await fetch("/api/medico/patients/00000000-0000-4000-8000-000000000000");
      return { list: list.status, detail: detail.status };
    });
    expect(patApiStatuses.list).toBe(403);
    expect(patApiStatuses.detail).toBe(403);
    await patContext.close();
  });
});

