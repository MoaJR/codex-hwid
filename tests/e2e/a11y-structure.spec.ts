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

async function assertStructuralA11y(page: Page, routeLabel: string) {
  const report = await page.evaluate(() => {
    const htmlLang = document.documentElement.getAttribute("lang");
    const skipLink = document.querySelector('a.skip-link[href^="#"]');
    const skipTargetId = skipLink?.getAttribute("href")?.slice(1) ?? "";
    const main = skipTargetId
      ? document.querySelector(`main#${CSS.escape(skipTargetId)}`)
      : null;
    const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6")).map((el) => ({
      level: Number(el.tagName.slice(1)),
      text: (el.textContent ?? "").trim(),
    }));

    const h1Count = headings.filter((h) => h.level === 1).length;
    let skippedHeadingLevel = false;
    for (let i = 1; i < headings.length; i += 1) {
      const curr = headings[i];
      const prev = headings[i - 1];
      if (curr && prev && curr.level > prev.level + 1) {
        skippedHeadingLevel = true;
      }
    }

    const unlabeledControls: string[] = [];
    const controls = Array.from(
      document.querySelectorAll("input:not([type='hidden']), select, textarea")
    );
    for (const ctrl of controls) {
      const id = ctrl.getAttribute("id");
      const hasExplicitLabel = Boolean(id && document.querySelector(`label[for="${CSS.escape(id)}"]`));
      const hasWrappingLabel = Boolean(ctrl.closest("label"));
      const hasAriaLabel = Boolean(
        ctrl.getAttribute("aria-label") || ctrl.getAttribute("aria-labelledby")
      );
      if (!hasExplicitLabel && !hasWrappingLabel && !hasAriaLabel) {
        unlabeledControls.push(ctrl.outerHTML.slice(0, 120));
      }
    }

    const positiveTabindexCount = document.querySelectorAll("[tabindex]").length
      ? Array.from(document.querySelectorAll("[tabindex]")).filter(
          (el) => Number(el.getAttribute("tabindex")) > 0
        ).length
      : 0;

    const unnamedImages = Array.from(document.querySelectorAll("img")).filter(
      (img) => img.getAttribute("alt") === null
    ).length;

    const horizontalOverflow =
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;

    return {
      htmlLang,
      hasMainTarget: Boolean(main),
      hasSkipLink: Boolean(skipLink),
      h1Count,
      skippedHeadingLevel,
      unlabeledControls,
      positiveTabindexCount,
      unnamedImages,
      horizontalOverflow,
    };
  });

  expect(report.htmlLang, `${routeLabel}: html[lang]`).toBe("pt-BR");
  expect(report.hasMainTarget, `${routeLabel}: main#conteudo-principal`).toBe(true);
  expect(report.hasSkipLink, `${routeLabel}: skip-link`).toBe(true);
  expect(report.h1Count, `${routeLabel}: exact single h1`).toBe(1);
  expect(report.skippedHeadingLevel, `${routeLabel}: no skipped heading level`).toBe(false);
  expect(report.unlabeledControls, `${routeLabel}: all controls labeled`).toEqual([]);
  expect(report.positiveTabindexCount, `${routeLabel}: zero positive tabindex`).toBe(0);
  expect(report.unnamedImages, `${routeLabel}: all img elements carry alt`).toBe(0);
  expect(report.horizontalOverflow, `${routeLabel}: zero horizontal overflow`).toBe(false);
}

test.describe("Acessibilidade estrutural (WCAG 2.2 AA), bloqueio de setup inicial e cadastro web", () => {
  test("11 rotas públicas (incluindo /primeiro-acesso bloqueado quando já provisionado) cumprem semântica, labels, headings e zero overflow", async ({
    page,
  }) => {
    const publicRoutes = [
      "/",
      "/sobre",
      "/tratamentos",
      "/tratamentos/ansiedade",
      "/consulta-online",
      "/agendar",
      "/contato",
      "/privacidade",
      "/blog",
      "/login",
      "/primeiro-acesso",
    ];

    for (const route of publicRoutes) {
      const response = await page.goto(route);
      expect(response?.status(), `HTTP status for ${route}`).toBe(200);
      await assertStructuralA11y(page, route);
    }
  });

  test("POST /api/setup/owner recusa senhas curtas (<12) com 400 e bloqueia reativação quando o titular já existe", async ({
    request,
  }) => {
    const weakRes = await request.post("/api/setup/owner", {
      headers: { Origin: "http://localhost:3000" },
      data: {
        name: "Dr. Douglas Vaz",
        email: "admin@drdouglasvaz.com.br",
        password: "123456",
        confirmPassword: "123456",
        setupCode: "chave-ficticia-com-mais-de-16-caracteres",
      },
    });
    expect(weakRes.status()).toBe(400);

    if (accounts) {
      const lockedRes = await request.post("/api/setup/owner", {
        headers: { Origin: "http://localhost:3000" },
        data: {
          name: "Dr. Douglas Vaz",
          email: "admin@drdouglasvaz.com.br",
          password: "SenhaForteFicticia2026!@#",
          confirmPassword: "SenhaForteFicticia2026!@#",
          setupCode: "chave-ficticia-com-mais-de-16-caracteres",
        },
      });
      expect(lockedRes.status()).toBe(409);
    }
  });

  test("rotas autenticadas do Painel profissional e Portal do paciente cumprem acessibilidade estrutural e zero overflow em múltiplos viewports", async ({
    browser,
  }) => {
    test.skip(
      !accounts?.titular || !accounts?.patient,
      "Requer E2E_CONFIRM=E2E e .env.local.accounts local."
    );
    if (!accounts?.titular || !accounts?.patient) return;

    const titularState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const titCtx = await browser.newContext({ storageState: titularState });
    const titPage = await titCtx.newPage();

    for (const route of [
      "/painel",
      "/painel/agenda",
      "/painel/pacientes",
      "/painel/conteudos",
      "/painel/conteudos/novo",
      "/painel/documentos-emitidos",
      "/painel/administracao",
      "/painel/administracao/configuracoes",
      "/painel/conta",
    ]) {
      await titPage.goto(route);
      await assertStructuralA11y(titPage, `titular:${route}`);
    }

    // Expand inline forms in /painel/administracao and /painel/agenda and verify accessible labels
    await titPage.goto("/painel/administracao");
    await titPage.getByRole("button", { name: "+ Cadastrar secretaria" }).click();
    await assertStructuralA11y(titPage, "titular:/painel/administracao (form aberto)");

    await titPage.goto("/painel/agenda");
    await titPage.getByRole("button", { name: "+ Cadastrar paciente" }).click();
    await assertStructuralA11y(titPage, "titular:/painel/agenda (form paciente aberto)");

    // Multi-viewport zero-overflow check on key staff pages (320px, 768px, 1280px)
    for (const route of [
      "/painel/agenda",
      "/painel/pacientes",
      "/painel/conteudos/novo",
      "/painel/documentos-emitidos",
      "/painel/administracao",
      "/painel/administracao/configuracoes",
      "/painel/conta",
    ]) {
      await titPage.goto(route);
      for (const width of [320, 768, 1280]) {
        await titPage.setViewportSize({ width, height: 820 });
        const overflow = await titPage.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        );
        expect(overflow, `zero overflow at ${width}px on ${route}`).toBe(false);
      }
    }

    // Mobile drawer modal focus containment & inertness at 320px
    await titPage.setViewportSize({ width: 320, height: 820 });
    const appDrawerTrigger = titPage.getByRole("button", { name: "Abrir menu" });
    await appDrawerTrigger.click();
    const appDrawer = titPage.locator("#app-mobile-drawer");
    await expect(appDrawer).toBeVisible();
    await expect(titPage.locator("header.app-topbar")).toHaveAttribute("inert", "");
    await expect(titPage.locator("div.app-body")).toHaveAttribute("inert", "");
    await titPage.keyboard.press("Escape");
    await expect(appDrawer).toBeHidden();
    await expect(appDrawerTrigger).toBeFocused();
    await titCtx.close();

    // Patient Portal structural a11y + RBAC 403 on staff/patient provisioning APIs
    const patState = await ensureRoleStorageState(browser, "patient", accounts.patient);
    const patCtx = await browser.newContext({ storageState: patState });
    const patPage = await patCtx.newPage();

    for (const route of [
      "/painel",
      "/painel/acompanhamento",
      "/painel/documentos",
      "/painel/conta",
    ]) {
      await patPage.goto(route);
      await assertStructuralA11y(patPage, `patient:${route}`);
    }

    const patDeniedStaff = await patCtx.request.post("/api/admin/staff", {
      headers: { Origin: "http://localhost:3000" },
      data: {
        name: "Tentativa Indevida",
        email: "negado@local.test",
        initialPassword: "SenhaFicticiaValida123!",
      },
    });
    expect(patDeniedStaff.status()).toBe(403);

    const patDeniedPatients = await patCtx.request.post("/api/medico/patients", {
      headers: { Origin: "http://localhost:3000" },
      data: {
        name: "Tentativa Indevida",
        email: "negado2@local.test",
        initialPassword: "SenhaFicticiaValida123!",
      },
    });
    expect(patDeniedPatients.status()).toBe(403);

    const patDeniedSettings = await patCtx.request.patch("/api/admin/settings", {
      headers: { Origin: "http://localhost:3000" },
      data: {
        professionalTitleMode: "POSTGRAD_PSYCHIATRY",
        version: 0,
      },
    });
    expect(patDeniedSettings.status()).toBe(403);

    await patCtx.close();
  });
});
