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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test.describe("Documentos clínicos emitidos para impressão (Fase 6B) — sem assinatura eletrônica", () => {
  test("médico emite e imprime; paciente baixa o próprio documento; secretaria e paciente são negados", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular || !accounts?.patient || !accounts?.secretary) {
      throw new Error(
        "Contas fictícias ausentes (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    const runSuffix = String(Date.now());
    const medicationName = `Medicamento Fictício ${runSuffix}`;

    // Nome da conta fictícia do paciente (rótulo do seletor em /painel/prontuarios)
    const patientState = await ensureRoleStorageState(browser, "patient", accounts.patient);
    const patientProbeContext = await browser.newContext({ storageState: patientState });
    const patientProbePage = await patientProbeContext.newPage();
    await patientProbePage.goto("/painel");
    const patientAccountName = await patientProbePage.evaluate(async () => {
      const res = await fetch("/api/auth/get-session");
      const data = (await res.json().catch(() => null)) as
        | { user?: { name?: string } }
        | null;
      return typeof data?.user?.name === "string" ? data.user.name : null;
    });
    await patientProbeContext.close();
    expect(patientAccountName).toBeTruthy();

    // 1) Médico: seleciona o paciente fictício em /painel/prontuarios
    const doctorState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const doctorContext = await browser.newContext({
      storageState: doctorState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const page = await doctorContext.newPage();
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // O módulo aparece na navegação profissional (sidebar desktop ou drawer mobile)
    await page.goto("/painel");
    const isMobileViewport = (page.viewportSize()?.width ?? 1280) <= 900;
    if (isMobileViewport) {
      await page.getByRole("button", { name: "Abrir menu" }).click();
      const drawer = page.getByRole("dialog", {
        name: "Menu completo do painel profissional",
      });
      await expect(drawer.getByRole("link", { name: "Documentos emitidos" })).toBeVisible();
      await page.keyboard.press("Escape");
    } else {
      await expect(
        page
          .locator("#app-desktop-sidebar")
          .getByRole("link", { name: "Documentos emitidos" })
      ).toHaveAttribute("href", "/painel/documentos-emitidos");
    }

    // 1) Médico: seleciona o paciente fictício no módulo Documentos emitidos
    await page.goto("/painel/documentos-emitidos");
    await expect(
      page.getByRole("heading", { level: 1, name: "Documentos emitidos" })
    ).toBeVisible();
    const patientSelect = page.getByLabel("Paciente", { exact: true });
    const patientId = await patientSelect.locator("option").evaluateAll((options, target) => {
      const match = options.find(
        (option) => (option.textContent ?? "").trim() === (target as string)
      ) as HTMLOptionElement | undefined;
      return match ? match.value : null;
    }, patientAccountName);
    expect(patientId).toBeTruthy();
    await patientSelect.selectOption(patientId as string);
    await page.getByRole("button", { name: "Ver documentos do paciente" }).click();
    await expect(page).toHaveURL(/\/painel\/documentos-emitidos\?paciente=/);

    const issuedSection = page.locator("section", {
      has: page.getByRole("heading", { name: "Documentos emitidos", exact: true }),
    });
    await expect(issuedSection).toBeVisible();
    await expect(
      issuedSection.getByRole("heading", { name: "Documentos emitidos para este paciente" })
    ).toBeVisible();
    await expect(issuedSection).toContainText("não realiza assinatura eletrônica");

    // Cartão/atalho em Prontuários aponta para o módulo com o paciente já selecionado
    await page.goto(`/painel/prontuarios?paciente=${patientId as string}`);
    const issuedCard = page.locator("section", {
      has: page.getByRole("heading", { name: "Documentos emitidos", exact: true }),
    });
    await expect(
      issuedCard.getByRole("link", { name: "Emitir documento para este paciente" })
    ).toHaveAttribute(
      "href",
      `/painel/documentos-emitidos?paciente=${patientId as string}`
    );
    await page.goto(`/painel/documentos-emitidos?paciente=${patientId as string}`);

    // 2) Emite uma receita simples fictícia (com step-up, quando exigido)
    await issuedSection.getByLabel("Medicamento 1").fill(medicationName);
    await issuedSection.getByLabel("Posologia 1").fill("1 comprimido à noite (fictício)");

    const [emitRes] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/clinical/issued-documents") &&
          r.request().method() === "POST"
      ),
      issuedSection.getByRole("button", { name: "Emitir documento" }).click(),
    ]);

    if (emitRes.status() === 403) {
      await expect(
        issuedSection.getByRole("heading", { name: "Reforço de autenticação" })
      ).toBeVisible();
      await confirmStepUp(page, accounts.titular.password, "Confirmar e emitir documento");
    } else {
      expect(emitRes.status()).toBe(201);
    }

    await expect(
      page.getByRole("status").filter({ hasText: "Documento emitido" }).first()
    ).toBeVisible({ timeout: 20_000 });

    const issuedList = await page.evaluate(async (pid) => {
      const res = await fetch(`/api/clinical/issued-documents?patientId=${pid}`);
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as
        | { items?: Array<{ id?: string; type?: string }> }
        | null;
      return Array.isArray(data?.items) ? data.items : null;
    }, patientId as string);
    expect(Array.isArray(issuedList)).toBe(true);
    const issuedId = String(issuedList?.[0]?.id ?? "");
    expect(issuedId).toMatch(UUID_PATTERN);
    expect(issuedList?.[0]?.type).toBe("SIMPLE_PRESCRIPTION");

    // 3) Rota de impressão autenticada: HTML A4 escapado, sem script, com aviso de assinatura física
    const printResult = await page.evaluate(async (id) => {
      const res = await fetch(`/api/clinical/issued-documents/${id}/print`, {
        cache: "no-store",
      });
      return {
        status: res.status,
        contentType: res.headers.get("content-type"),
        nosniff: res.headers.get("x-content-type-options"),
        cache: res.headers.get("cache-control"),
        disposition: res.headers.get("content-disposition"),
        body: await res.text(),
      };
    }, issuedId);
    expect(printResult.status).toBe(200);
    expect(printResult.contentType ?? "").toContain("text/html");
    expect(printResult.nosniff).toBe("nosniff");
    expect(printResult.cache).toBe("private, no-store");
    expect(printResult.disposition ?? "").toContain("inline");
    expect(printResult.body).toContain(medicationName);
    expect(printResult.body).toContain("Assinatura e carimbo");
    expect(printResult.body).toContain("não possui assinatura eletrônica");
    expect(printResult.body).not.toContain("<script");

    // Botão da seção: abre a impressão (nova aba) ou exibe o link de fallback
    const popupPromise = doctorContext
      .waitForEvent("page", { timeout: 6000 })
      .catch(() => null);
    await issuedSection
      .getByRole("button", { name: /Abrir para impressão: Receita simples/ })
      .first()
      .click();
    const popup = await popupPromise;
    if (popup) await popup.close();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: /aberto em nova aba|liberado para impressão/ })
        .first()
    ).toBeVisible({ timeout: 15_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    const gateConsoleEntry =
      "Failed to load resource: the server responded with a status of 403 (Forbidden)";
    expect(consoleErrors.filter((entry) => !entry.includes(gateConsoleEntry))).toEqual([]);
    await doctorContext.close();

    // 4) Paciente: lista os próprios documentos emitidos e baixa o HTML autenticado
    const patContext = await browser.newContext({
      storageState: patientState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const patPage = await patContext.newPage();
    const patientConsoleErrors: string[] = [];
    patPage.on("console", (msg) => {
      if (msg.type() === "error") patientConsoleErrors.push(msg.text());
    });
    patPage.on("pageerror", (err) => patientConsoleErrors.push(err.message));

    await patPage.goto("/painel/documentos");
    const patientIssuedSection = patPage.locator("section", {
      has: patPage.getByRole("heading", { name: "Documentos emitidos pelo consultório" }),
    });
    await expect(patientIssuedSection).toBeVisible();
    await expect(patientIssuedSection).toContainText("Receita simples");

    const patientList = await patPage.evaluate(async () => {
      const res = await fetch("/api/paciente/issued-documents");
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as
        | { items?: Array<{ id?: string }> }
        | null;
      return Array.isArray(data?.items) ? data.items.map((item) => item.id) : null;
    });
    expect(Array.isArray(patientList)).toBe(true);
    expect(patientList).toContain(issuedId);

    const patientDownload = await patPage.evaluate(async (id) => {
      const res = await fetch(`/api/paciente/issued-documents/${id}/download`, {
        cache: "no-store",
      });
      return {
        status: res.status,
        contentType: res.headers.get("content-type"),
        disposition: res.headers.get("content-disposition"),
        nosniff: res.headers.get("x-content-type-options"),
        cache: res.headers.get("cache-control"),
        body: await res.text(),
      };
    }, issuedId);
    expect(patientDownload.status).toBe(200);
    expect(patientDownload.contentType ?? "").toContain("text/html");
    expect(patientDownload.disposition ?? "").toContain("attachment");
    expect(patientDownload.nosniff).toBe("nosniff");
    expect(patientDownload.cache).toBe("private, no-store");
    expect(patientDownload.body).toContain("Documento impresso para assinatura");
    expect(patientDownload.body).not.toContain("<script");

    await patientIssuedSection
      .getByRole("button", { name: /Baixar Receita simples/ })
      .first()
      .click();
    await expect(
      patPage.getByRole("status").filter({ hasText: "Download iniciado" }).first()
    ).toBeVisible({ timeout: 15_000 });

    // Paciente não emite, não lista metadados clínicos e não imprime pelo lado do médico
    const patientClinicalStatuses = await patPage.evaluate(async (id) => {
      const [create, list, print] = await Promise.all([
        fetch("/api/clinical/issued-documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            patientId: id,
            type: "CLINICAL_REPORT",
            content: { bodyText: "x" },
          }),
        }),
        fetch(`/api/clinical/issued-documents?patientId=${id}`),
        fetch(`/api/clinical/issued-documents/${id}/print`),
      ]);
      return { create: create.status, list: list.status, print: print.status };
    }, issuedId);
    expect(patientClinicalStatuses).toEqual({ create: 403, list: 403, print: 403 });

    const patientOverflow = await patPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(patientOverflow).toBe(false);
    expect(patientConsoleErrors.filter((entry) => !entry.includes("403"))).toEqual([]);
    await patContext.close();

    // 5) Secretaria: sem acesso a documentos emitidos (página e APIs)
    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);
    const secContext = await browser.newContext({
      storageState: secState,
      viewport: { width: 1280, height: 800 },
    });
    const secPage = await secContext.newPage();
    await secPage.goto("/painel");
    await expect(
      secPage.locator("#app-desktop-sidebar").getByRole("link", { name: "Documentos emitidos" })
    ).toHaveCount(0);
    await secPage.goto("/painel/documentos");
    await expect(secPage).toHaveURL(/\/painel$/);
    await secPage.goto("/painel/prontuarios");
    await expect(secPage).toHaveURL(/\/painel$/);
    await secPage.goto("/painel/documentos-emitidos");
    await expect(secPage).toHaveURL(/\/painel$/);

    const secStatuses = await secPage.evaluate(async (id) => {
      const [create, list, print, ownList] = await Promise.all([
        fetch("/api/clinical/issued-documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            patientId: "00000000-0000-4000-8000-000000000000",
            type: "EXAM_REQUEST",
            content: { exams: ["x"] },
          }),
        }),
        fetch(`/api/clinical/issued-documents?patientId=${id}`),
        fetch(`/api/clinical/issued-documents/${id}/print`),
        fetch("/api/paciente/issued-documents"),
      ]);
      return {
        create: create.status,
        list: list.status,
        print: print.status,
        ownList: ownList.status,
      };
    }, issuedId);
    expect(secStatuses).toEqual({ create: 403, list: 403, print: 403, ownList: 403 });
    await secContext.close();
  });
});



