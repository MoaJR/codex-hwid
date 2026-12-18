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
  roleKey: "titular" | "patient",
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

const PDF_BYTES = Buffer.from(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
  "utf8"
);

/** Envia um PDF fictício pelo cofre do paciente, respeitando o rate limit de upload. */
async function uploadFictitiousPdf(page: Page): Promise<number> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByLabel("Arquivo", { exact: true }).setInputFiles({
      name: "exame-ficticio.pdf",
      mimeType: "application/pdf",
      buffer: PDF_BYTES,
    });
    const [res] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/paciente/documents") && r.request().method() === "POST"
      ),
      page.getByRole("button", { name: "Enviar documento" }).click(),
    ]);

    if (res.status() === 429) {
      const retryAfter = Number(res.headers()["retry-after"] ?? "60");
      await page.waitForTimeout(Math.min(61_000, Math.max(2000, retryAfter * 1000 + 500)));
      continue;
    }

    return res.status();
  }
  throw new Error("Upload permaneceu limitado por rate limit após esperas");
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

test.describe("PEP local — fluxo autenticado completo (6A)", () => {
  test("reautenticação, rascunho versionado, finalização imutável, adendo e negativa de edição", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular) {
      throw new Error(
        "Conta fictícia do titular ausente (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }
    if (!accounts?.patient) {
      throw new Error(
        "Conta fictícia do paciente ausente (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    // O paciente envia um PDF fictício pelo próprio cofre; a cópia integral deve embuti-lo
    const patientState = await ensureRoleStorageState(browser, "patient", accounts.patient);
    const patientContext = await browser.newContext({
      storageState: patientState,
      viewport: { width: 1280, height: 800 },
    });
    const patientPage = await patientContext.newPage();
    await patientPage.goto("/painel/documentos");
    expect(await uploadFictitiousPdf(patientPage)).toBe(201);
    const patientAccountName = await patientPage.evaluate(async () => {
      const res = await fetch("/api/auth/get-session");
      const data = (await res.json().catch(() => null)) as
        | { user?: { name?: string } }
        | null;
      return typeof data?.user?.name === "string" ? data.user.name : null;
    });
    await patientContext.close();
    expect(patientAccountName).toBeTruthy();

    const storageState = await ensureRoleStorageState(browser, "titular", accounts.titular);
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

    // Lista de prontuários → paciente fictício → novo rascunho
    await page.goto("/painel/prontuarios");
    const patientSelect = page.getByLabel("Paciente", { exact: true });
    const patientOptionValue = await patientSelect.locator("option").evaluateAll(
      (options, target) => {
        const match = options.find(
          (option) => (option.textContent ?? "").trim() === (target as string)
        ) as HTMLOptionElement | undefined;
        return match ? match.value : null;
      },
      patientAccountName
    );
    expect(patientOptionValue).toBeTruthy();

    const patientId = patientOptionValue as string;
    await patientSelect.selectOption(patientId);
    await page.getByRole("button", { name: "Ver prontuários do paciente" }).click();
    await expect(page).toHaveURL(/\/painel\/prontuarios\?paciente=/);

    await page.getByRole("button", { name: /Novo prontuário para/ }).click();
    await page.waitForURL(/\/painel\/prontuarios\/[0-9a-f-]{36}$/);
    const encounterId = new URL(page.url()).pathname.split("/").pop() as string;
    expect(encounterId).toMatch(/^[0-9a-f-]{36}$/);

    // Gate G4-A: sem sessão fresca o conteúdo clínico não é exibido
    const gateHeading = page.getByRole("heading", { name: "Reforço de autenticação" });
    const anamneseField = page.getByLabel("Anamnese e evolução longitudinal");
    await expect(anamneseField.or(gateHeading)).toBeVisible({ timeout: 20_000 });
    if (await gateHeading.isVisible()) {
      await expect(anamneseField).toHaveCount(0);
      await confirmStepUp(page, accounts.titular.password, "Confirmar e abrir prontuário");
      await expect(anamneseField).toBeVisible({ timeout: 20_000 });
    }
    await expect(page.getByLabel("Exame do Estado Mental (EEM)")).toBeVisible();

    // Rascunho versionado
    await anamneseField.fill(
      "Registro fictício de teste local. Evolução estável, sem dados reais."
    );
    const [saveResponse] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().endsWith(`/api/clinical/encounters/${encounterId}`) &&
          r.request().method() === "PATCH"
      ),
      page.getByRole("button", { name: "Salvar rascunho" }).click(),
    ]);
    expect(saveResponse.status()).toBe(200);
    const savedBody = (await saveResponse.json()) as { encounter: { version: number } };
    const versionAfterSave = savedBody.encounter.version;
    expect(versionAfterSave).toBeGreaterThanOrEqual(2);
    await expect(page.getByRole("status")).toContainText("Rascunho salvo");

    // Finalização com confirmação contextual → conteúdo somente leitura
    await page.getByRole("button", { name: "Finalizar prontuário" }).click();
    const finalizeDialog = page.getByRole("dialog", { name: "Finalizar prontuário" });
    await expect(finalizeDialog).toBeVisible();
    await expect(finalizeDialog).toContainText("Esta ação é irreversível");

    const [finalizeResponse] = await Promise.all([
      page.waitForResponse((r) =>
        r.url().endsWith(`/api/clinical/encounters/${encounterId}/finalize`)
      ),
      finalizeDialog
        .getByRole("button", { name: "Finalizar e bloquear edição" })
        .click(),
    ]);
    expect(finalizeResponse.status()).toBe(200);
    const finalizedBody = (await finalizeResponse.json()) as {
      encounter: { version: number; finalizedAt: string };
    };
    const finalizedVersion = finalizedBody.encounter.version;
    expect(finalizedVersion).toBe(versionAfterSave + 1);
    expect(finalizedBody.encounter.finalizedAt).toBeTruthy();

    await expect(page.getByRole("status")).toContainText("Prontuário finalizado");
    await expect(page.getByText("Finalizado (imutável)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Salvar rascunho" })).toHaveCount(0);
    await expect(
      page.getByRole("textbox", { name: "Anamnese e evolução longitudinal" })
    ).toHaveCount(0);
    await expect(
      page.getByText("Registro fictício de teste local. Evolução estável, sem dados reais.")
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Adendos" })).toBeVisible();

    // Adendo aditivo vinculado ao prontuário finalizado
    await page.getByLabel("Novo adendo").fill("Adendo fictício de teste local.");
    const [addendumResponse] = await Promise.all([
      page.waitForResponse((r) =>
        r.url().endsWith(`/api/clinical/encounters/${encounterId}/addendums`)
      ),
      page.getByRole("button", { name: "Registrar adendo" }).click(),
    ]);
    expect(addendumResponse.status()).toBe(201);
    await expect(page.getByRole("status")).toContainText("Adendo registrado");
    await expect(page.getByText("Adendo fictício de teste local.")).toBeVisible();

    // Negativa de edição após FINALIZED: PATCH válido responde 409 IMMUTABLE_ENCOUNTER
    // (o 409 é intencional; antes deste ponto, nenhum erro de console é esperado)
    expect(consoleErrors).toEqual([]);
    const patchOutcome = await page.evaluate(
      async ({ id, version }: { id: string; version: number }) => {
        const res = await fetch(`/api/clinical/encounters/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: { anamnese: "Tentativa fictícia de alteração após finalização." },
            version,
          }),
        });
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        return { status: res.status, error: data?.error ?? null };
      },
      { id: encounterId, version: finalizedVersion }
    );
    expect(patchOutcome.status).toBe(409);
    expect(patchOutcome.error).toBe("IMMUTABLE_ENCOUNTER");

    // Resumo clínico longitudinal (Fase 6A): leitura sob demanda, versão otimista e persistência
    await page.goto(`/painel/prontuarios?paciente=${patientId}`);
    const summarySection = page.locator("section", {
      has: page.getByRole("heading", { name: "Resumo clínico do paciente" }),
    });
    await expect(summarySection).toBeVisible();

    const openSummaryPromise = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/clinical/patients/${patientId}/summary`) &&
        r.request().method() === "GET"
    );
    await summarySection
      .getByRole("button", { name: "Abrir resumo clínico do paciente" })
      .click();

    const summaryGateHeading = summarySection.getByRole("heading", {
      name: "Reforço de autenticação",
    });
    const alergiasField = summarySection.getByLabel("Alergias medicamentosas");
    await expect(alergiasField.or(summaryGateHeading)).toBeVisible({ timeout: 20_000 });

    let summaryGateConsoleEntry: string | null = null;
    let exportGateConsoleEntry: string | null = null;
    let summaryVersionBefore = 0;
    const firstSummaryResponse = await openSummaryPromise;
    if (firstSummaryResponse.status() === 403) {
      summaryGateConsoleEntry =
        "Failed to load resource: the server responded with a status of 403 (Forbidden)";
      const retrySummaryPromise = page.waitForResponse(
        (r) =>
          r.url().includes(`/api/clinical/patients/${patientId}/summary`) &&
          r.request().method() === "GET" &&
          r.status() === 200
      );
      await confirmStepUp(page, accounts.titular.password, "Confirmar e abrir resumo");
      const retry = await retrySummaryPromise;
      const retryBody = (await retry.json()) as { summary?: { version?: number } };
      summaryVersionBefore = retryBody.summary?.version ?? 0;
    } else {
      expect(firstSummaryResponse.status()).toBe(200);
      const body = (await firstSummaryResponse.json()) as {
        summary?: { version?: number };
      };
      summaryVersionBefore = body.summary?.version ?? 0;
    }
    await expect(alergiasField).toBeVisible({ timeout: 20_000 });

    await alergiasField.fill("Registro fictício: alergia a dipirona.");
    const [saveSummaryResponse] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes(`/api/clinical/patients/${patientId}/summary`) &&
          r.request().method() === "PATCH"
      ),
      summarySection.getByRole("button", { name: "Salvar resumo clínico" }).click(),
    ]);
    expect(saveSummaryResponse.status()).toBe(200);
    const savedSummary = (await saveSummaryResponse.json()) as {
      summary: { version: number };
    };
    expect(savedSummary.summary.version).toBe(summaryVersionBefore + 1);
    await expect(summarySection.getByRole("status")).toContainText("Resumo clínico salvo");

    // Persistência real: recarregar a página e reabrir o resumo traz conteúdo e versão
    await page.reload();
    const summarySectionAfterReload = page.locator("section", {
      has: page.getByRole("heading", { name: "Resumo clínico do paciente" }),
    });
    await summarySectionAfterReload
      .getByRole("button", { name: "Abrir resumo clínico do paciente" })
      .click();
    await expect(
      summarySectionAfterReload.getByLabel("Alergias medicamentosas")
    ).toHaveValue("Registro fictício: alergia a dipirona.", { timeout: 20_000 });
    await expect(
      summarySectionAfterReload.getByText(`Versão ${savedSummary.summary.version}`)
    ).toBeVisible();

    // Cópia integral do prontuário (Fase 6A): download autenticado em HTML, com step-up
    const exportSection = page.locator("section", {
      has: page.getByRole("heading", { name: "Cópia integral do prontuário" }),
    });
    await expect(exportSection).toBeVisible();
    const exportResponsePromise = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/clinical/patients/${patientId}/export`) &&
        r.request().method() === "GET"
    );
    await exportSection.getByRole("button", { name: /Baixar cópia integral/ }).click();
    const firstExportResponse = await exportResponsePromise;
    let exportResponse = firstExportResponse;
    if (firstExportResponse.status() === 403) {
      exportGateConsoleEntry =
        "Failed to load resource: the server responded with a status of 403 (Forbidden)";
      await expect(
        exportSection.getByRole("heading", { name: "Reforço de autenticação" })
      ).toBeVisible();
      const retryExportPromise = page.waitForResponse(
        (r) =>
          r.url().includes(`/api/clinical/patients/${patientId}/export`) &&
          r.request().method() === "GET" &&
          r.status() === 200
      );
      await confirmStepUp(page, accounts.titular.password, "Confirmar e baixar cópia");
      exportResponse = await retryExportPromise;
    }
    expect(exportResponse.status()).toBe(200);
    const exportHeaders = exportResponse.headers();
    expect(exportHeaders["content-type"]).toContain("text/html");
    expect(exportHeaders["content-disposition"]).toMatch(
      /attachment; filename="copia-integral-prontuario-\d{4}-\d{2}-\d{2}\.html"/
    );
    expect(exportHeaders["x-content-type-options"]).toContain("nosniff");
    expect(exportHeaders["cache-control"]).toContain("private, no-store");
    const exportHtml = await exportResponse.text();
    expect(exportHtml).toContain("Cópia integral do prontuário");
    expect(exportHtml).toContain("Resumo clínico longitudinal");
    expect(exportHtml).toContain("Prontuários");
    expect(exportHtml).toContain("Registro fictício: alergia a dipirona.");
    expect(exportHtml).toContain("Registro fictício de teste local");
    expect(exportHtml).not.toContain("storageKey");
    expect(exportHtml).not.toContain("private-documents/");
    expect(exportHtml).toContain("Arquivos embutidos nesta cópia");
    expect(exportHtml).toContain("Embutida nesta cópia");
    expect(exportHtml).toMatch(/href="data:application\/pdf;base64,[A-Za-z0-9+/]+={0,2}"/);
    expect(exportHtml).toMatch(/download="documento-\d{2}\.pdf"/);
    expect(exportHtml).not.toContain("exame-ficticio");
    await expect(exportSection.getByRole("status")).toContainText("Cópia integral gerada");

    // Vínculo prontuário ↔ consulta: um prontuário por consulta, reaproveitado de forma idempotente
    const linked = await page.evaluate(async () => {
      const agendaRes = await fetch("/api/medico/agenda");
      if (!agendaRes.ok) return null;
      const agenda = (await agendaRes.json().catch(() => null)) as {
        workspace?: { appointments?: Array<{ id?: string; patientId?: string }> };
      } | null;
      const appointment = agenda?.workspace?.appointments?.find(
        (entry) => entry.id && entry.patientId
      );
      if (!appointment?.id || !appointment.patientId) return null;

      const post = async () => {
        const res = await fetch("/api/clinical/encounters", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            patientId: appointment.patientId,
            appointmentId: appointment.id,
          }),
        });
        const body = (await res.json().catch(() => null)) as {
          encounter?: { id?: string; appointmentId?: string | null };
          reused?: boolean;
          error?: string;
        } | null;
        return {
          status: res.status,
          id: body?.encounter?.id ?? null,
          appointmentId: body?.encounter?.appointmentId ?? null,
          reused: body?.reused === true,
          error: body?.error ?? null,
        };
      };

      return {
        appointmentId: appointment.id,
        first: await post(),
        second: await post(),
      };
    });

    expect(linked).not.toBeNull();
    if (linked) {
      expect([200, 201]).toContain(linked.first.status);
      expect(linked.first.appointmentId).toBe(linked.appointmentId);
      expect(linked.second.status).toBe(200);
      expect(linked.second.reused).toBe(true);
      expect(linked.second.id).toBe(linked.first.id);
    }


    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    const unexpectedConsoleErrors = consoleErrors.filter(
      (message) =>
        !message.includes("status of 409") &&
        !(summaryGateConsoleEntry !== null && message.includes(summaryGateConsoleEntry)) &&
        !(exportGateConsoleEntry !== null && message.includes(exportGateConsoleEntry))
    );
    expect(unexpectedConsoleErrors).toEqual([]);

    await context.close();
  });
});
