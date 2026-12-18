import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "../../scripts/lib/env-loader.mjs";
import { loadFictitiousAccounts } from "../../scripts/lib/local-e2e.mjs";
import { computeAppointmentBounds } from "../../src/modules/scheduling/availability.mjs";

loadLocalEnvFile();

const accounts =
  process.env.E2E_CONFIRM === "E2E" ? loadFictitiousAccounts() : null;

const AUTH_CACHE_DIR = path.join(process.cwd(), "test-results", ".auth");

function formatStaffDateTimeSp(iso: string, timezone = "America/Sao_Paulo"): string {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(new Date(iso));
}

function formatPatientDateTimeSp(iso: string, timezone = "America/Sao_Paulo"): string {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(new Date(iso));
}

async function seedTwoPastAppointmentsForPatient(patientEmail: string) {
  assertLocalDatabaseUrl();
  const prisma = new PrismaClient({ log: [] });
  try {
    const [doctor, patientUser] = await Promise.all([
      prisma.doctor.findFirst({ select: { id: true, timezone: true } }),
      prisma.user.findUnique({
        where: { email: patientEmail.toLowerCase() },
        select: { patientProfile: { select: { id: true } } },
      }),
    ]);

    const patientId = patientUser?.patientProfile?.id;
    if (!doctor || !patientId) {
      throw new Error("Doctor or Patient profile missing for local E2E");
    }

    const service = await prisma.appointmentService.findFirst({
      where: { doctorId: doctor.id, active: true },
      orderBy: { code: "asc" },
    });
    if (!service) {
      throw new Error("Active appointment service missing for local E2E");
    }

    const created: Array<{ id: string; startsAtIso: string; timezone: string }> = [];
    const baseMs = Math.floor(Date.now() / 60_000) * 60_000;

    for (let minsAgo = 75; minsAgo <= 13 * 24 * 60 && created.length < 2; minsAgo += 75) {
      const candidateStart = new Date(baseMs - minsAgo * 60_000);
      const bounds = computeAppointmentBounds(candidateStart, service);

      const conflict = await prisma.appointment.findFirst({
        where: {
          status: { not: "CANCELLED" },
          OR: [
            {
              doctorId: doctor.id,
              blockedUntil: { gt: bounds.blockedFrom },
              blockedFrom: { lt: bounds.blockedUntil },
            },
            {
              patientId,
              endsAt: { gt: bounds.startsAt },
              startsAt: { lt: bounds.endsAt },
            },
          ],
        },
        select: { id: true },
      });
      if (conflict) continue;

      const row = await prisma.appointment.create({
        data: {
          doctorId: doctor.id,
          patientId,
          serviceId: service.id,
          serviceCode: service.code,
          serviceLabel: service.label,
          modality: service.modality,
          durationMinutes: service.durationMinutes,
          bufferBeforeMinutes: service.bufferBeforeMinutes,
          bufferAfterMinutes: service.bufferAfterMinutes,
          startsAt: bounds.startsAt,
          endsAt: bounds.endsAt,
          blockedFrom: bounds.blockedFrom,
          blockedUntil: bounds.blockedUntil,
          timezone: doctor.timezone,
          status: "CONFIRMED",
          version: 1,
          idempotencyKey: `pw-past-${crypto.randomUUID()}`,
          events: {
            create: {
              kind: "CREATED",
              toStartsAt: bounds.startsAt,
              toEndsAt: bounds.endsAt,
            },
          },
        },
        select: { id: true, startsAt: true, timezone: true },
      });

      created.push({
        id: row.id,
        startsAtIso: row.startsAt.toISOString(),
        timezone: row.timezone,
      });
    }

    if (created.length !== 2) {
      throw new Error("Unable to allocate two past test appointment windows");
    }

    return created as [
      { id: string; startsAtIso: string; timezone: string },
      { id: string; startsAtIso: string; timezone: string },
    ];
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function prepareLocalStaffMutationWindow(titularEmail: string, cleanExceptions = false) {
  assertLocalDatabaseUrl();
  const prisma = new PrismaClient({ log: [] });
  try {
    const user = await prisma.user.findUnique({
      where: { email: titularEmail.toLowerCase() },
      select: { id: true, doctorProfile: { select: { id: true } } },
    });
    if (!user) return;

    if (cleanExceptions && user.doctorProfile) {
      await prisma.availabilityException.deleteMany({
        where: { doctorId: user.doctorProfile.id },
      });
    }

    const activeBuckets = await prisma.apiRateLimit.findMany({
      where: {
        key: { startsWith: `scheduling:mutate:${user.id}` },
        resetAt: { gt: new Date() },
      },
    });

    let waitMs = 0;
    const now = Date.now();
    for (const b of activeBuckets) {
      if (b.count >= 7) {
        waitMs = Math.max(waitMs, b.resetAt.getTime() - now + 600);
      }
    }
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 62_000)));
    }
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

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
      // 1) Dr. Douglas Vaz abre /painel/agenda, navega até a aba Disponibilidade e adiciona regra semanal
      await docPage.goto("/painel/agenda");
      await expect(
        docPage.getByRole("heading", { name: "Agenda clínica e solicitações" })
      ).toBeVisible();

      await docPage.getByRole("tab", { name: /Disponibilidade/ }).click();
      await docPage.getByLabel("Dia da semana").selectOption(dayMap[spWeekdayStr] ?? "1");
      await docPage.getByRole("button", { name: "+ Adicionar regra semanal" }).click();
      await expect(
        docPage.getByText("Regra semanal de disponibilidade adicionada.")
      ).toBeVisible();

      const agendaOverflow = await docPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(agendaOverflow).toBe(false);

      // 2) Paciente abre /painel/acompanhamento, vê o SlotPicker visual e solicita horário
      await patPage.goto("/painel/acompanhamento");
      await expect(
        patPage.getByRole("heading", { name: "Meus atendimentos e solicitações" })
      ).toBeVisible();
      await expect(
        patPage.getByRole("group", { name: "Dias com horários livres" })
      ).toBeVisible();

      await patPage.getByRole("button", { name: "Enviar solicitação de horário" }).click();
      await expect(patPage.getByText(/Solicitação enviada com sucesso/)).toBeVisible();

      const portalOverflow = await patPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(portalOverflow).toBe(false);

      // 3) Médico abre a aba Solicitações em /painel/agenda, vê pendência na tabela e aprova
      await docPage.goto("/painel/agenda?tab=solicitacoes");
      await docPage.getByRole("button", { name: "Aprovar horário" }).first().click();
      await expect(
        docPage.getByText("Solicitação aprovada e consulta confirmada na agenda.")
      ).toBeVisible();

      // Verifica também diretório de Pacientes conectado
      await docPage.getByRole("tab", { name: /Pacientes/ }).click();
      await expect(
        docPage.getByRole("heading", { name: /Pacientes cadastrados/ })
      ).toBeVisible();

      // 4) Paciente recarrega /painel/acompanhamento, vê atendimento confirmado e cancela
      await patPage.reload();
      await patPage.getByRole("button", { name: "Cancelar atendimento" }).first().click();
      await patPage.getByRole("button", { name: "Confirmar cancelamento" }).click();
      await expect(
        patPage.getByText("Seu atendimento foi cancelado com sucesso.")
      ).toBeVisible();
    } finally {
      // Limpar regras semanais criadas no teste na aba Disponibilidade para manter banco limpo
      await docPage.goto("/painel/agenda?tab=disponibilidade");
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

  test("desfechos operacionais: Concluída e Não compareceu em /painel/agenda com filtros e histórico exato em /painel/acompanhamento", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular || !accounts?.patient) {
      throw new Error("Contas fictícias ausentes.");
    }

    // Espera o bucket `scheduling:mutate` (10/min) esvaziar quando o fluxo anterior
    // já consumiu parte do limite; sem isso os dois desfechos podem responder 429.
    await prepareLocalStaffMutationWindow(accounts.titular.email, false);

    const [apptCompleted, apptNoShow] = await seedTwoPastAppointmentsForPatient(
      accounts.patient.email
    );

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

    try {
      const completedLabel = formatStaffDateTimeSp(
        apptCompleted.startsAtIso,
        apptCompleted.timezone
      );
      const noShowLabel = formatStaffDateTimeSp(
        apptNoShow.startsAtIso,
        apptNoShow.timezone
      );

      await docPage.goto("/painel/agenda");
      await docPage.getByLabel("Situação").selectOption("CONFIRMED");

      const visibleRowSelector = ".data-table-tr:visible, .data-table-mobile-card:visible";

      // 1) Mark first started appointment as COMPLETED via DataTable + modal dialog confirmation
      const completedCard = docPage.locator(visibleRowSelector).filter({
        hasText: completedLabel,
      });
      await expect(completedCard).toBeVisible();
      await completedCard.getByRole("button", { name: "Concluída" }).click();
      const confirmCompletedDialog = docPage.getByRole("dialog", {
        name: "Confirmar conclusão da consulta?",
      });
      await expect(confirmCompletedDialog).toBeVisible();
      await confirmCompletedDialog
        .getByRole("button", { name: "Confirmar conclusão" })
        .click();
      await expect(docPage.getByText("Consulta marcada como concluída.")).toBeVisible();

      // Verify filter "COMPLETED" shows the updated badge and zero cancel buttons, plus SlideDrawer inspection
      const staffSearch = docPage.getByLabel("Buscar consulta por paciente ou serviço");
      await docPage.getByLabel("Situação").selectOption("COMPLETED");
      // A tabela pagina 50 linhas por página e o banco local acumula atendimentos de execuções
      // anteriores; filtrar pelo rótulo exato mantém a asserção determinística.
      await staffSearch.fill(completedLabel);
      const filteredCompletedCard = docPage.locator(visibleRowSelector).filter({
        hasText: completedLabel,
      });
      await expect(filteredCompletedCard).toBeVisible();
      await expect(filteredCompletedCard.getByText("Concluída", { exact: true })).toBeVisible();
      await expect(
        filteredCompletedCard.getByRole("button", { name: "Cancelar" })
      ).toHaveCount(0);

      // Clicking the row opens the right-side SlideDrawer with Escape close
      await filteredCompletedCard.click();
      const inspectDrawer = docPage.getByRole("dialog");
      await expect(inspectDrawer).toBeVisible();
      await docPage.keyboard.press("Escape");
      await expect(inspectDrawer).toBeHidden();

      // 2) Mark second started appointment as NO_SHOW
      await staffSearch.fill("");
      await docPage.getByLabel("Situação").selectOption("CONFIRMED");
      const noShowCard = docPage.locator(visibleRowSelector).filter({
        hasText: noShowLabel,
      });
      await expect(noShowCard).toBeVisible();
      await noShowCard.getByRole("button", { name: "Não compareceu" }).click();
      const confirmNoShowDialog = docPage.getByRole("dialog", {
        name: "Registrar ausência do paciente?",
      });
      await expect(confirmNoShowDialog).toBeVisible();
      await confirmNoShowDialog
        .getByRole("button", { name: "Confirmar ausência" })
        .click();
      await expect(docPage.getByText("Ausência do paciente registrada.")).toBeVisible();

      await docPage.getByLabel("Situação").selectOption("NO_SHOW");
      await staffSearch.fill(noShowLabel);
      const filteredNoShowCard = docPage.locator(visibleRowSelector).filter({
        hasText: noShowLabel,
      });
      await expect(filteredNoShowCard).toBeVisible();
      await expect(filteredNoShowCard.getByText("Não compareceu", { exact: true })).toBeVisible();

      const agendaOverflow = await docPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(agendaOverflow).toBe(false);

      // 3) Verify Patient Portal recentHistory DataTable (+ live search) reflects exact outcomes
      await patPage.goto("/painel/acompanhamento");
      const historySection = patPage.getByRole("region", {
        name: "Histórico recente",
      });
      const historySearchbox = historySection.getByRole("searchbox");

      const patCompletedText = formatPatientDateTimeSp(
        apptCompleted.startsAtIso,
        apptCompleted.timezone
      );
      await historySearchbox.fill(patCompletedText);
      const patCompletedRow = historySection.locator(visibleRowSelector).filter({
        hasText: patCompletedText,
      });
      await expect(patCompletedRow).toBeVisible();
      await expect(patCompletedRow.getByText("Concluído")).toBeVisible();

      const patNoShowText = formatPatientDateTimeSp(
        apptNoShow.startsAtIso,
        apptNoShow.timezone
      );
      await historySearchbox.fill(patNoShowText);
      const patNoShowRow = historySection.locator(visibleRowSelector).filter({
        hasText: patNoShowText,
      });
      await expect(patNoShowRow).toBeVisible();
      await expect(patNoShowRow.getByText("Ausência registrada")).toBeVisible();
      await historySearchbox.fill("");

      const portalOverflow = await patPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(portalOverflow).toBe(false);
    } finally {
      await docCtx.close();
      await patCtx.close();
    }
  });

  test("agenda gráfica interativa e drag-and-drop: 5d/7d, passos 15m/30m, dock de pacientes, drag-to-create e drag-to-resize de bloqueio + RBAC 403", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular || !accounts?.secretary) {
      throw new Error("Contas fictícias titular e secretaria ausentes.");
    }

    await prepareLocalStaffMutationWindow(accounts.titular.email, true);

    const docState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);
    const docCtx = await browser.newContext({
      storageState: docState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const secCtx = await browser.newContext({
      storageState: secState,
      viewport: { width: 1280, height: 800 },
    });
    const docPage = await docCtx.newPage();

    try {
      await docPage.goto("/painel/agenda");
      const cal = docPage.getByRole("region", { name: "Grade gráfica da agenda clínica" });
      await expect(cal).toBeVisible();

      const viewGroup = cal.getByRole("group", { name: "Modo de visualização do calendário" });
      await viewGroup.getByRole("button", { name: "Semana" }).click();

      const workweekBtn = cal.getByRole("button", { name: /dias \(Seg/ });
      await workweekBtn.click();
      await expect(cal.locator(".agenda-day-lane")).toHaveCount(5);
      await workweekBtn.click();
      await expect(cal.locator(".agenda-day-lane")).toHaveCount(7);

      await cal.getByRole("button", { name: "Passo 15m" }).click();
      await expect(cal.getByRole("button", { name: "Passo 15m" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await cal.getByRole("button", { name: "Passo 30m" }).click();

      const dockBtn = cal.getByRole("button", { name: "Arrastar paciente" });
      if ((await dockBtn.count()) > 0) {
        await dockBtn.click();
        const dock = cal.getByRole("region", {
          name: "Agendamento rápido por arraste de paciente",
        });
        await expect(dock).toBeVisible();
        await expect(dock.locator(".agenda-patient-chip").first()).toHaveAttribute(
          "draggable",
          "true"
        );
        await dockBtn.click();
      }

      await viewGroup.getByRole("button", { name: "Mês" }).click();
      await expect(cal.getByRole("group", { name: "Dias do mês" })).toBeVisible();

      await viewGroup.getByRole("button", { name: "Dia" }).click();
      await cal.getByRole("button", { name: "Próximo período" }).click();

      // Drag-to-create on empty .agenda-day-lane -> opens SlotRangeActionDialog -> creates Block
      const dayLane = cal.locator(".agenda-day-lane").first();
      await dayLane.scrollIntoViewIfNeeded();
      const laneBox = await dayLane.boundingBox();
      expect(laneBox).not.toBeNull();
      if (laneBox) {
        const sx = laneBox.x + laneBox.width * 0.5;
        await docPage.mouse.move(sx, laneBox.y + 80);
        await docPage.mouse.down();
        await docPage.mouse.move(sx, laneBox.y + 172, { steps: 6 });
        await docPage.mouse.up();
      }

      const rangeDialog = docPage.getByRole("dialog");
      await expect(rangeDialog).toBeVisible();
      await rangeDialog.getByRole("button", { name: /Bloquear período/ }).click();
      await expect(
        docPage.getByText("Bloqueio de agenda registrado com sucesso.")
      ).toBeVisible();

      // Drag-to-resize bottom handle of created block (PATCH /api/medico/availability/[id])
      const blockBand = cal.locator(".agenda-band-block").first();
      await expect(blockBand).toBeVisible();
      const resizeHandle = blockBand.locator(".agenda-band-resize-handle");
      await resizeHandle.scrollIntoViewIfNeeded();
      const handleBox = await resizeHandle.boundingBox();
      if (handleBox) {
        const hx = handleBox.x + handleBox.width * 0.5;
        const hy = handleBox.y + handleBox.height * 0.5;
        await docPage.mouse.move(hx, hy);
        await docPage.mouse.down();
        await docPage.mouse.move(hx, hy + 56, { steps: 5 });
        await docPage.mouse.up();
        await expect(
          docPage.getByText("Período de exceção atualizado diretamente na grade.")
        ).toBeVisible();
      }

      // RBAC: SECRETARY gets 403 on PATCH /api/medico/availability/[id]
      const secDenied = await secCtx.request.patch(
        "/api/medico/availability/00000000-0000-0000-0000-000000000000",
        {
          headers: { Origin: "http://localhost:3000" },
          data: {
            startsAt: "2026-12-20T12:00:00.000Z",
            endsAt: "2026-12-20T14:00:00.000Z",
          },
        }
      );
      expect(secDenied.status()).toBe(403);

      await cal.locator(".agenda-band-block").first().getByRole("button", { name: "Liberar" }).click();
      await expect(docPage.getByText("Disponibilidade atualizada com sucesso.")).toBeVisible();

      for (const width of [320, 768, 1280]) {
        await docPage.setViewportSize({ width, height: 820 });
        const overflow = await docPage.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        );
        expect(overflow, `zero overflow at ${width}px on graphical agenda`).toBe(false);
      }
    } finally {
      await prepareLocalStaffMutationWindow(accounts.titular.email, true).catch(() => {});
      await docCtx.close();
      await secCtx.close();
    }
  });

  test("resets de diálogos, bloqueio rápido na grade, guarda no-op de PATCH, slider por teclado, botões -30/+30 e Ficha/Detalhes em desktop e mobile", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular) {
      throw new Error("Conta fictícia titular ausente.");
    }

    await prepareLocalStaffMutationWindow(accounts.titular.email, true);

    const docState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const docCtx = await browser.newContext({
      storageState: docState,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const docPage = await docCtx.newPage();

    try {
      await docPage.goto("/painel/agenda");
      const cal = docPage.getByRole("region", { name: "Grade gráfica da agenda clínica" });
      await expect(cal).toBeVisible();

      // 1) NewPatientDialog: erro de validação é limpo ao fechar e reabrir
      await docPage.getByRole("button", { name: "+ Cadastrar paciente" }).click();
      const newPatDialog = docPage.getByRole("dialog", { name: "Cadastrar novo paciente" });
      await expect(newPatDialog).toBeVisible();
      await newPatDialog.getByLabel("Nome do paciente").fill("A");
      await newPatDialog.getByRole("button", { name: "Salvar acesso do paciente" }).click();
      await expect(newPatDialog.locator("#novo-paciente-erro")).toBeVisible();
      await newPatDialog.getByRole("button", { name: "Cancelar" }).click();
      await expect(newPatDialog).toBeHidden();

      await docPage.getByRole("button", { name: "+ Cadastrar paciente" }).click();
      await expect(newPatDialog).toBeVisible();
      await expect(newPatDialog.locator("#novo-paciente-erro")).toHaveCount(0);
      await expect(newPatDialog.getByLabel("Nome do paciente")).toHaveValue("");
      await newPatDialog.getByRole("button", { name: "Cancelar" }).click();

      // 2) Clique em slot rápido -> exibe barra "Grade selecionada" -> Bloquear 1h neste horário (handleQuickBlockSlot)
      const viewGroup = cal.getByRole("group", { name: "Modo de visualização do calendário" });
      await viewGroup.getByRole("button", { name: "Dia" }).click();
      await cal.getByRole("button", { name: "Próximo período" }).click();

      const quickAddDayBtn = cal.locator(".agenda-day-quick-add").first();
      await quickAddDayBtn.click();

      const newApptDialog = docPage.getByRole("dialog", { name: "Agendar nova consulta" });
      await expect(newApptDialog).toBeVisible();
      await expect(newApptDialog.getByText(/Grade selecionada:/)).toBeVisible();

      // Se houver >= 2 pacientes, trocar no <select> não pode reverter
      const patientSelect = newApptDialog.locator("#agenda-paciente");
      const optionValues = await patientSelect.locator("option").evaluateAll((opts) =>
        opts.map((o) => (o as HTMLOptionElement).value).filter(Boolean)
      );
      if (optionValues.length >= 2) {
        const altValue = optionValues[1];
        if (altValue) {
          await patientSelect.selectOption(altValue);
          await expect(patientSelect).toHaveValue(altValue);
        }
      }

      await newApptDialog.getByRole("button", { name: "Bloquear 1h neste horário" }).click();
      await expect(
        docPage.getByText("Bloqueio de agenda registrado com sucesso.")
      ).toBeVisible();

      // 3) Guarda no-op de redimensionamento: mouse down/up sem movimento não dispara PATCH /api/medico/availability/[id]
      const patchUrls: string[] = [];
      const trackPatch = (req: import("@playwright/test").Request) => {
        if (req.method() === "PATCH" && req.url().includes("/api/medico/availability/")) {
          patchUrls.push(req.url());
        }
      };
      docPage.on("request", trackPatch);

      const blockBand = cal.locator(".agenda-band-block").first();
      await expect(blockBand).toBeVisible();
      const resizeHandle = blockBand.locator(".agenda-band-resize-handle");
      await resizeHandle.scrollIntoViewIfNeeded();
      const handleBox = await resizeHandle.boundingBox();
      if (handleBox) {
        const hx = handleBox.x + handleBox.width * 0.5;
        const hy = handleBox.y + handleBox.height * 0.5;
        await docPage.mouse.move(hx, hy);
        await docPage.mouse.down();
        await docPage.mouse.up();
        await docPage.waitForTimeout(250);
      }
      expect(patchUrls).toHaveLength(0);

      // 4) Slider acessível por teclado (ArrowDown) dispara PATCH com sucesso
      await resizeHandle.focus();
      await docPage.keyboard.press("ArrowDown");
      await expect(
        docPage.getByText("Período de exceção atualizado diretamente na grade.")
      ).toBeVisible();
      expect(patchUrls.length).toBe(1);
      docPage.off("request", trackPatch);

      // 5) Aba Disponibilidade: botões acessíveis -30 min e +30 min (desktop e mobile) e limpeza
      // Fixture local: garante orçamento de `scheduling:mutate` (10/min) para as 3 mutações seguintes.
      await prepareLocalStaffMutationWindow(accounts.titular.email, false);
      await docPage.getByRole("tab", { name: /Disponibilidade/ }).click();
      const plus30Btn = docPage.locator("button:visible", { hasText: "+30 min" }).first();
      await expect(plus30Btn).toBeVisible();
      await plus30Btn.click();
      await expect(
        docPage.getByText("Período de exceção atualizado diretamente na grade.")
      ).toBeVisible();

      const minus30Btn = docPage.locator("button:visible", { hasText: "-30 min" }).first();
      await minus30Btn.click();
      await expect(
        docPage.getByText("Período de exceção atualizado diretamente na grade.")
      ).toBeVisible();

      const removeExBtn = docPage
        .getByRole("region", { name: /Bloqueios e aberturas extras/ })
        .locator("button:visible", { hasText: "Remover" })
        .first();
      await removeExBtn.click();
      await expect(docPage.getByText("Disponibilidade atualizada com sucesso.")).toBeVisible();

      // 6) Pacientes -> Ficha -> Agendar nova consulta limpa estado do slot clicado e mantém foco dentro do diálogo
      await docPage.getByRole("tab", { name: /Pacientes/ }).click();
      const fichaBtn = docPage.locator("button:visible", { hasText: "Ficha" }).first();
      await expect(fichaBtn).toBeVisible();
      await fichaBtn.click();

      const drawer = docPage.getByRole("dialog");
      await expect(drawer).toBeVisible();
      await drawer.getByRole("button", { name: "Agendar nova consulta" }).click();

      await expect(newApptDialog).toBeVisible();
      await expect(newApptDialog.getByText(/Grade selecionada:/)).toHaveCount(0);
      await docPage.waitForTimeout(100);
      const focusInsideApptDialog = await newApptDialog.evaluate((el) =>
        el.contains(document.activeElement)
      );
      expect(focusInsideApptDialog).toBe(true);
      await docPage.keyboard.press("Escape");
      await expect(newApptDialog).toBeHidden();
    } finally {
      await prepareLocalStaffMutationWindow(accounts.titular.email, true).catch(() => {});
      await docCtx.close();
    }
  });
});
