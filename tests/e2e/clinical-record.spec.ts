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
  credentials: { email: string; password: string },
  cacheKey: string = roleKey
): Promise<string> {
  fs.mkdirSync(AUTH_CACHE_DIR, { recursive: true });
  const statePath = path.join(AUTH_CACHE_DIR, `${cacheKey}.json`);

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

test.describe("Prontuário eletrônico (Fase 6A) — acesso exclusivo do médico e reforço de autenticação", () => {
  test("titular médico: módulo Prontuários na navegação e gate de reautenticação antes do conteúdo", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular) {
      throw new Error(
        "Contas fictícias locais ausentes para o aceite autenticado (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    // Sessão própria deste spec: não compartilha o storageState de clinical-record-flow.spec.ts,
    // cuja sessão acabou de receber step-up recente e dispensaria o gate de reautenticação.
    const storageState = await ensureRoleStorageState(
      browser,
      "titular",
      accounts.titular,
      "titular-stepup-gate"
    );
    const context = await browser.newContext({
      storageState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Desktop: módulo visível na sidebar profissional
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/painel");
    const sidebar = page.locator("#app-desktop-sidebar");
    await expect(sidebar.getByRole("link", { name: "Prontuários" })).toHaveAttribute(
      "href",
      "/painel/prontuarios"
    );

    // Mobile: módulo disponível no drawer acessível
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Abrir menu" }).click();
    const drawerDialog = page.getByRole("dialog", {
      name: "Menu completo do painel profissional",
    });
    await expect(drawerDialog.getByRole("link", { name: "Prontuários" })).toBeVisible();
    await page.keyboard.press("Escape");

    // Lista de prontuários: seleção de paciente (sem dados clínicos na lista)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/painel/prontuarios");
    await expect(page.getByRole("heading", { level: 1, name: "Prontuários" })).toBeVisible();
    const patientSelect = page.getByLabel("Paciente", { exact: true });
    await expect(patientSelect).toBeVisible();

    const optionValues = await patientSelect
      .locator("option")
      .evaluateAll((options) =>
        options
          .map((option) => (option as HTMLOptionElement).value)
          .filter((value) => value.length > 0)
      );
    expect(optionValues.length).toBeGreaterThan(0);

    await patientSelect.selectOption(optionValues[0]!);
    await page.getByRole("button", { name: "Ver prontuários do paciente" }).click();
    await expect(page).toHaveURL(/\/painel\/prontuarios\?paciente=/);
    await expect(page.getByRole("button", { name: /Novo prontuário para/ })).toBeVisible();

    // Abrir rascunho: sem sessão "fresca" a página pede a senha e não exibe conteúdo clínico
    await page.getByRole("button", { name: /Novo prontuário para/ }).click();
    await page.waitForURL(/\/painel\/prontuarios\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: "Reforço de autenticação" })).toBeVisible();
    await expect(page.getByLabel("Senha atual")).toBeVisible();
    await expect(page.getByLabel("Anamnese e evolução longitudinal")).toHaveCount(0);

    // Resumo clínico: sem sessão fresca o conteúdo também não é exibido (Gate G4-A)
    await page.goto(`/painel/prontuarios?paciente=${optionValues[0]}`);
    const summarySection = page.locator("section", {
      has: page.getByRole("heading", { name: "Resumo clínico do paciente" }),
    });
    await expect(summarySection).toBeVisible();
    await summarySection
      .getByRole("button", { name: "Abrir resumo clínico do paciente" })
      .click();
    await expect(
      summarySection.getByRole("heading", { name: "Reforço de autenticação" })
    ).toBeVisible();
    await expect(summarySection.getByLabel("Alergias medicamentosas")).toHaveCount(0);
    const gateConsoleEntry =
      "Failed to load resource: the server responded with a status of 403 (Forbidden)";

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    expect(consoleErrors.filter((entry) => !entry.includes(gateConsoleEntry))).toEqual([]);

    await context.close();
  });

  test("secretaria e paciente são negados no prontuário (página e API)", async ({ browser }) => {
    if (!accounts?.secretary || !accounts?.patient) {
      throw new Error("Contas fictícias de secretaria e paciente ausentes.");
    }

    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);
    const patState = await ensureRoleStorageState(browser, "patient", accounts.patient);

    const secContext = await browser.newContext({
      storageState: secState,
      viewport: { width: 1280, height: 800 },
    });
    const secPage = await secContext.newPage();
    await secPage.goto("/painel");
    await expect(
      secPage.locator("#app-desktop-sidebar").getByRole("link", { name: "Prontuários" })
    ).toHaveCount(0);
    await secPage.goto("/painel/prontuarios");
    await expect(secPage).toHaveURL(/\/painel$/);

    const secPostStatus = await secPage.evaluate(async () => {
      const res = await fetch("/api/clinical/encounters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId: "00000000-0000-4000-8000-000000000000" }),
      });
      return res.status;
    });
    expect(secPostStatus).toBe(403);

    const secSummaryStatuses = await secPage.evaluate(async (id) => {
      const [read, write] = await Promise.all([
        fetch(`/api/clinical/patients/${id}/summary`),
        fetch(`/api/clinical/patients/${id}/summary`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: { alergias: "x" }, version: 0 }),
        }),
      ]);
      return { read: read.status, write: write.status };
    }, "00000000-0000-4000-8000-000000000000");
    expect(secSummaryStatuses).toEqual({ read: 403, write: 403 });

    const secExportStatus = await secPage.evaluate(async (id) => {
      const res = await fetch(`/api/clinical/patients/${id}/export`);
      return res.status;
    }, "00000000-0000-4000-8000-000000000000");
    expect(secExportStatus).toBe(403);
    await secContext.close();

    const patContext = await browser.newContext({
      storageState: patState,
      viewport: { width: 1280, height: 800 },
    });
    const patPage = await patContext.newPage();
    await patPage.goto("/painel/prontuarios");
    await expect(patPage).toHaveURL(/\/painel$/);

    const patGetStatus = await patPage.evaluate(async () => {
      const res = await fetch(
        "/api/clinical/encounters?patientId=00000000-0000-4000-8000-000000000000"
      );
      return res.status;
    });
    expect(patGetStatus).toBe(403);

    const patSummaryStatus = await patPage.evaluate(async (id) => {
      const res = await fetch(`/api/clinical/patients/${id}/summary`);
      return res.status;
    }, "00000000-0000-4000-8000-000000000000");
    expect(patSummaryStatus).toBe(403);

    const patExportStatus = await patPage.evaluate(async (id) => {
      const res = await fetch(`/api/clinical/patients/${id}/export`);
      return res.status;
    }, "00000000-0000-4000-8000-000000000000");
    expect(patExportStatus).toBe(403);
    await patContext.close();
  });
});
