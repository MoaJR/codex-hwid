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
  roleKey: "titular" | "patient" | "secretary",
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

/** Gate G4-A: confirma a senha atual do titular, respeitando o rate limit de step-up. */
async function confirmStepUp(page: Page, password: string, submitLabel: string) {
  await page.getByLabel("Senha atual").fill(password);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/clinical/step-up")),
      page.getByRole("button", { name: submitLabel }).click(),
    ]);
    if (res.status() === 200) return;
    if (res.status() === 429) {
      const retryAfter = Number(res.headers()["retry-after"] ?? "60");
      await page.waitForTimeout(Math.min(45_000, Math.max(2000, retryAfter * 1000 + 500)));
      await page.getByLabel("Senha atual").fill(password);
      continue;
    }
    throw new Error(`Step-up recusado com status ${res.status()}`);
  }
  throw new Error("Step-up permaneceu limitado por rate limit");
}

test.describe("Contatos de apoio do paciente (Fase 6A) — /painel/contatos-apoio", () => {
  test("paciente registra e revoga com consentimento; médico vê apenas os contatos ativos", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.patient || !accounts?.titular || !accounts?.secretary) {
      throw new Error(
        "Contas fictícias ausentes (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    const runSuffix = String(Date.now());
    const activeName = `Contato Fictício Ativo ${runSuffix}`;
    const revokedName = `Contato Fictício Revogado ${runSuffix}`;

    // 1) Paciente: navegação, registro com consentimento e revogação
    const patientState = await ensureRoleStorageState(browser, "patient", accounts.patient);
    const patientContext = await browser.newContext({
      storageState: patientState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const patientPage = await patientContext.newPage();
    const patientErrors: string[] = [];
    patientPage.on("console", (msg) => {
      if (msg.type() === "error") patientErrors.push(msg.text());
    });
    patientPage.on("pageerror", (err) => patientErrors.push(err.message));

    const isMobileViewport = (patientPage.viewportSize()?.width ?? 1280) <= 900;
    await patientPage.goto("/painel");
    if (isMobileViewport) {
      await patientPage.getByRole("button", { name: "Abrir menu" }).click();
      const drawer = patientPage.getByRole("dialog", {
        name: "Menu completo do portal do paciente",
      });
      await expect(drawer.getByRole("link", { name: "Contatos de apoio" })).toBeVisible();
      await patientPage.keyboard.press("Escape");
    } else {
      await expect(
        patientPage
          .locator("#app-desktop-sidebar")
          .getByRole("link", { name: "Contatos de apoio" })
      ).toHaveAttribute("href", "/painel/contatos-apoio");
    }

    await patientPage.goto("/painel/contatos-apoio");
    await expect(
      patientPage.getByRole("heading", { level: 1, name: "Contatos de apoio" })
    ).toBeVisible();
    await expect(
      patientPage.getByRole("heading", { name: "Adicionar contato de apoio" })
    ).toBeVisible();

    // Estado determinístico: revoga contatos ativos deixados por execuções anteriores
    const resetOutcome = await patientPage.evaluate(async () => {
      const listRes = await fetch("/api/paciente/support-contacts");
      if (!listRes.ok) return { ok: false };
      const data = (await listRes.json()) as {
        items?: Array<{ id: string; version: number; revokedAt: string | null }>;
      };
      const active = (data.items ?? []).filter((item) => item.revokedAt === null);
      for (const item of active) {
        await fetch(`/api/paciente/support-contacts/${item.id}/revoke`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: item.version }),
        });
      }
      return { ok: true };
    });
    expect(resetOutcome.ok).toBe(true);
    await patientPage.reload();

    // Contato que permanece ativo
    await patientPage.getByLabel("Nome do contato").fill(activeName);
    await patientPage.getByLabel("Relação (opcional)").fill("Irmã");
    await patientPage.getByLabel("Telefone").fill("+55 (11) 90000-0000");
    await patientPage.getByRole("checkbox", { name: "Consentimento" }).check();
    const [createResponse] = await Promise.all([
      patientPage.waitForResponse(
        (r) =>
          r.url().endsWith("/api/paciente/support-contacts") && r.request().method() === "POST"
      ),
      patientPage.getByRole("button", { name: "Registrar contato de apoio" }).click(),
    ]);
    expect(createResponse.status()).toBe(201);
    await expect(patientPage.getByRole("status")).toContainText("Contato de apoio registrado");
    await expect(patientPage.getByText(activeName)).toBeVisible();

    // Contato que será revogado
    await patientPage.getByLabel("Nome do contato").fill(revokedName);
    await patientPage.getByLabel("Telefone").fill("+55 (11) 90000-0001");
    await patientPage.getByRole("checkbox", { name: "Consentimento" }).check();
    const [createResponse2] = await Promise.all([
      patientPage.waitForResponse(
        (r) =>
          r.url().endsWith("/api/paciente/support-contacts") && r.request().method() === "POST"
      ),
      patientPage.getByRole("button", { name: "Registrar contato de apoio" }).click(),
    ]);
    expect(createResponse2.status()).toBe(201);
    await patientPage
      .getByRole("button", { name: `Revogar consentimento de ${revokedName}` })
      .click();
    const [revokeResponse] = await Promise.all([
      patientPage.waitForResponse(
        (r) => r.url().includes("/revoke") && r.request().method() === "POST"
      ),
      patientPage.getByRole("button", { name: "Confirmar revogação" }).click(),
    ]);
    expect(revokeResponse.status()).toBe(200);
    await expect(patientPage.getByRole("status")).toContainText("Consentimento revogado");

    const patientName = await patientPage.evaluate(async () => {
      const res = await fetch("/api/auth/get-session");
      const data = (await res.json().catch(() => null)) as
        | { user?: { name?: string } }
        | null;
      return typeof data?.user?.name === "string" ? data.user.name : null;
    });
    const overflow = await patientPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    expect(patientErrors).toEqual([]);
    await patientContext.close();
    expect(patientName).toBeTruthy();

    // 2) Médico: vê apenas o contato ativo dentro do resumo clínico (com step-up)
    const titularState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const doctorContext = await browser.newContext({
      storageState: titularState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const doctorPage = await doctorContext.newPage();
    const doctorErrors: string[] = [];
    doctorPage.on("console", (msg) => {
      if (msg.type() === "error") doctorErrors.push(msg.text());
    });
    doctorPage.on("pageerror", (err) => doctorErrors.push(err.message));

    await doctorPage.goto("/painel/prontuarios");
    const patientSelect = doctorPage.getByLabel("Paciente", { exact: true });
    await expect(patientSelect).toBeVisible();
    const optionValue = await patientSelect.locator("option").evaluateAll((options, target) => {
      const match = options.find(
        (option) => (option.textContent ?? "").trim() === (target as string)
      ) as HTMLOptionElement | undefined;
      return match ? match.value : null;
    }, patientName);
    expect(optionValue).toBeTruthy();
    await patientSelect.selectOption(optionValue as string);
    await doctorPage.getByRole("button", { name: "Ver prontuários do paciente" }).click();
    await expect(doctorPage).toHaveURL(new RegExp(`paciente=${optionValue}`));

    const summarySection = doctorPage.locator("section", {
      has: doctorPage.getByRole("heading", { name: "Resumo clínico do paciente" }),
    });
    await expect(summarySection).toBeVisible();
    let gateConsoleEntry: string | null = null;
    const openSummaryPromise = doctorPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/clinical/patients/${optionValue}/summary`) &&
        r.request().method() === "GET"
    );
    await summarySection
      .getByRole("button", { name: "Abrir resumo clínico do paciente" })
      .click();
    const firstSummaryResponse = await openSummaryPromise;
    if (firstSummaryResponse.status() === 403) {
      gateConsoleEntry =
        "Failed to load resource: the server responded with a status of 403 (Forbidden)";
      const retrySummaryPromise = doctorPage.waitForResponse(
        (r) =>
          r.url().includes(`/api/clinical/patients/${optionValue}/summary`) &&
          r.request().method() === "GET" &&
          r.status() === 200
      );
      await confirmStepUp(doctorPage, accounts.titular.password, "Confirmar e abrir resumo");
      await retrySummaryPromise;
    }
    await expect(
      summarySection.getByRole("heading", {
        name: "Contatos de apoio autorizados pelo paciente",
      })
    ).toBeVisible({ timeout: 20_000 });
    await expect(summarySection.getByText(activeName)).toBeVisible();
    await expect(summarySection.getByText(revokedName)).toHaveCount(0);

    const unexpectedDoctorErrors = gateConsoleEntry
      ? doctorErrors.filter((entry) => !entry.includes(gateConsoleEntry as string))
      : doctorErrors;
    expect(unexpectedDoctorErrors).toEqual([]);
    await doctorContext.close();

    // 3) Secretaria e médico não usam a página nem a API do paciente
    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);
    for (const storageState of [secState, titularState]) {
      const context = await browser.newContext({
        storageState,
        viewport: { width: 1280, height: 800 },
      });
      const page = await context.newPage();
      await page.goto("/painel");
      await page.goto("/painel/contatos-apoio");
      await expect(page).toHaveURL(/\/painel$/);

      const statuses = await page.evaluate(async () => {
        const [list, revoke] = await Promise.all([
          fetch("/api/paciente/support-contacts"),
          fetch("/api/paciente/support-contacts/00000000-0000-4000-8000-000000000000/revoke", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ version: 1 }),
          }),
        ]);
        return { list: list.status, revoke: revoke.status };
      });
      expect(statuses.list).toBe(403);
      // A revogação valida origem antes da permissão; qualquer uma das negativas é 403
      expect(statuses.revoke).toBe(403);
      await context.close();
    }
  });
});

