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

test.describe("Marco 3 — Agenda Operacional (5A) e Portal do Paciente (5B)", () => {
  test("redirects 308 de /medico/agenda e /paciente funcionam e APIs anônimas retornam 401", async ({
    request,
  }) => {
    const rAgenda = await request.get("/medico/agenda", { maxRedirects: 0 });
    expect(rAgenda.status()).toBe(308);
    expect(rAgenda.headers()["location"]).toContain("/painel/agenda");

    const rPaciente = await request.get("/paciente", { maxRedirects: 0 });
    expect(rPaciente.status()).toBe(308);
    expect(rPaciente.headers()["location"]).toContain("/painel/acompanhamento");

    const anonAgenda = await request.get("/api/medico/agenda");
    expect(anonAgenda.status()).toBe(401);

    const anonOutcome = await request.post(
      "/api/medico/appointments/00000000-0000-4000-8000-000000000001/outcome",
      {
        headers: { Origin: "http://localhost:3000" },
        data: { status: "COMPLETED", version: 1 },
      }
    );
    expect(anonOutcome.status()).toBe(401);
  });

  test("isolamento cruzado: Paciente é bloqueado em /painel/agenda e Equipe é bloqueada em /painel/acompanhamento", async ({
    browser,
  }) => {
    if (!accounts?.titular || !accounts?.patient) {
      throw new Error("Contas fictícias ausentes.");
    }

    const patState = await ensureRoleStorageState(browser, "patient", accounts.patient);
    const patCtx = await browser.newContext({ storageState: patState });
    const patPage = await patCtx.newPage();
    await patPage.goto("/painel/agenda");
    await expect(patPage).toHaveURL(/\/painel$/);

    const patOutcomeRes = await patCtx.request.post(
      "/api/medico/appointments/00000000-0000-4000-8000-000000000001/outcome",
      {
        headers: { Origin: "http://localhost:3000" },
        data: { status: "COMPLETED", version: 1 },
      }
    );
    expect(patOutcomeRes.status()).toBe(403);
    await patCtx.close();

    const docState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const docCtx = await browser.newContext({ storageState: docState });
    const docPage = await docCtx.newPage();
    await docPage.goto("/painel/acompanhamento");
    await expect(docPage).toHaveURL(/\/painel$/);
    await docCtx.close();
  });

  test("fluxo integrado em navegador: Médico adiciona regra -> Paciente solicita horário -> Equipe aprova -> Paciente cancela sem overflow", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular || !accounts?.patient) {
      throw new Error("Contas fictícias ausentes.");
    }

    const docState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const patState = await ensureRoleStorageState(browser, "patient", accounts.patient);

    const docCtx = await browser.newContext({
      storageState: docState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const patCtx = await browser.newContext({
      storageState: patState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });

    const docPage = await docCtx.newPage();
    const patPage = await patCtx.newPage();

    // Pick weekday 4 days ahead in America/Sao_Paulo
    const futureProbe = new Date(Date.now() + 4 * 24 * 60 * 60_000);
    const spWeekdayStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      weekday: "short",
    }).format(futureProbe);
    const dayMap: Record<string, string> = {
      Sun: "0",
      Mon: "1",
      Tue: "2",
      Wed: "3",
      Thu: "4",
      Fri: "5",
      Sat: "6",
    };

    try {
      // 1) Dr. Douglas Vaz abre /painel/agenda e adiciona regra semanal
      await docPage.goto("/painel/agenda");
      await expect(
        docPage.getByRole("heading", { name: "Agenda clínica e solicitações" })
      ).toBeVisible();

      await docPage.getByLabel("Dia da semana").selectOption(dayMap[spWeekdayStr] ?? "1");
      await docPage.getByRole("button", { name: "+ Adicionar regra semanal" }).click();
      await expect(
        docPage.getByText("Regra semanal de disponibilidade adicionada.")
      ).toBeVisible();

      const agendaOverflow = await docPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(agendaOverflow).toBe(false);

      // 2) Paciente abre /painel/acompanhamento e solicita horário
      await patPage.goto("/painel/acompanhamento");
      await expect(
        patPage.getByRole("heading", { name: "Meus atendimentos e solicitações" })
      ).toBeVisible();

      await patPage.getByRole("button", { name: "Enviar solicitação de horário" }).click();
      await expect(patPage.getByText(/Solicitação enviada com sucesso/)).toBeVisible();

      const portalOverflow = await patPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(portalOverflow).toBe(false);

      // 3) Médico recarrega /painel/agenda, vê pendência na fila e aprova
      await docPage.reload();
      await docPage.getByRole("button", { name: "Aprovar horário" }).first().click();
      await expect(
        docPage.getByText("Solicitação aprovada e consulta confirmada na agenda.")
      ).toBeVisible();

      // Conferir filtros operacionais incluindo Concluídas e Não compareceu
      const statusFilter = docPage.getByLabel("Situação");
      await expect(statusFilter.locator('option[value="CONFIRMED"]')).toHaveCount(1);
      await expect(statusFilter.locator('option[value="COMPLETED"]')).toHaveCount(1);
      await expect(statusFilter.locator('option[value="NO_SHOW"]')).toHaveCount(1);
      await expect(statusFilter.locator('option[value="CANCELLED"]')).toHaveCount(1);

      // 4) Paciente recarrega /painel/acompanhamento, vê atendimento confirmado e cancela
      await patPage.reload();
      await patPage.getByRole("button", { name: "Cancelar atendimento" }).first().click();
      await patPage.getByRole("button", { name: "Confirmar cancelamento" }).click();
      await expect(
        patPage.getByText("Seu atendimento foi cancelado com sucesso.")
      ).toBeVisible();
    } finally {
      // Limpar regras semanais criadas no teste para manter banco limpo
      await docPage.goto("/painel/agenda");
      const deactivateBtns = docPage.getByRole("button", { name: "Desativar" });
      const count = await deactivateBtns.count();
      for (let i = 0; i < count; i += 1) {
        await docPage.getByRole("button", { name: "Desativar" }).first().click();
        await docPage.waitForTimeout(200);
      }
      await docCtx.close();
      await patCtx.close();
    }
  });
});
