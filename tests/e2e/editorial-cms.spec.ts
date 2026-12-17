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

test.describe("Marco 2 — CMS Editorial e Painel de Gestão Institucional", () => {
  test("redirects 308 de /admin e /medico/conteudos* funcionam e API anônima retorna 401", async ({
    request,
  }) => {
    const rAdmin = await request.get("/admin", { maxRedirects: 0 });
    expect(rAdmin.status()).toBe(308);
    expect(rAdmin.headers()["location"]).toContain("/painel/administracao");

    const rConteudos = await request.get("/medico/conteudos", { maxRedirects: 0 });
    expect(rConteudos.status()).toBe(308);
    expect(rConteudos.headers()["location"]).toContain("/painel/conteudos");

    const rNovo = await request.get("/medico/conteudos/novo", { maxRedirects: 0 });
    expect(rNovo.status()).toBe(308);
    expect(rNovo.headers()["location"]).toContain("/painel/conteudos/novo");

    const apiAnon = await request.get("/api/admin/articles");
    expect(apiAnon.status()).toBe(401);
  });

  test("Secretaria e Paciente são bloqueados em /painel/conteudos, /painel/administracao e API editorial", async ({
    browser,
  }) => {
    if (!accounts?.secretary || !accounts?.patient) {
      throw new Error("Contas fictícias de secretaria e paciente ausentes.");
    }

    for (const [roleKey, creds] of [
      ["secretary", accounts.secretary],
      ["patient", accounts.patient],
    ] as const) {
      const state = await ensureRoleStorageState(browser, roleKey, creds);
      const ctx = await browser.newContext({ storageState: state });
      const page = await ctx.newPage();

      await page.goto("/painel/conteudos");
      await expect(page).toHaveURL(/\/painel$/);

      await page.goto("/painel/administracao");
      await expect(page).toHaveURL(/\/painel$/);

      await page.goto("/painel/administracao/configuracoes");
      await expect(page).toHaveURL(/\/painel$/);

      const apiRes = await ctx.request.get("/api/admin/articles");
      expect(apiRes.status()).toBe(403);

      const settingsApiRes = await ctx.request.get("/api/admin/settings");
      expect(settingsApiRes.status()).toBe(403);

      await ctx.close();
    }
  });

  test("route groups preservam URLs, h1 único e o 404 real de /painel/conteudos/[id]", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular) {
      throw new Error("Conta fictícia do titular ausente.");
    }

    const state = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const ctx = await browser.newContext({
      storageState: state,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();

    // 1) Visão geral continua em /painel, com h1 único e sem resíduo do skeleton
    const overviewRes = await ctx.request.get("/painel");
    expect(overviewRes.status()).toBe(200);

    await page.goto("/painel");
    await expect(
      page.getByRole("heading", { level: 1, name: "Central de gestão integrada" })
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator(".panel-loading")).toHaveCount(0);

    // 2) A lista editorial continua em /painel/conteudos
    const listRes = await ctx.request.get("/painel/conteudos");
    expect(listRes.status()).toBe(200);

    await page.goto("/painel/conteudos");
    await expect(
      page.getByRole("heading", { level: 1, name: "Conteúdos educativos" })
    ).toBeVisible();
    await expect(page.locator(".panel-loading")).toHaveCount(0);

    // 3) Nenhum boundary de loading acima de [id]: artigo inexistente segue 404 real
    const missingRes = await ctx.request.get(
      "/painel/conteudos/00000000-0000-4000-8000-000000000000"
    );
    expect(missingRes.status()).toBe(404);

    await ctx.close();
  });

  test("Dr. Douglas Vaz executa ciclo editorial completo (rascunho -> revisão -> publicação -> arquivamento) e navega Administração em desktop e mobile", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular) {
      throw new Error("Conta fictícia do titular ausente.");
    }

    const state = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const ctx = await browser.newContext({
      storageState: state,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();

    // 1) Administração institucional (sem dados clínicos, sem overflow)
    await page.goto("/painel/administracao");
    await expect(
      page.getByRole("heading", { name: "Administração e governança editorial" })
    ).toBeVisible();
    const adminOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(adminOverflow).toBe(false);

    // No mobile <= 900px, "Mais" abre a gaveta onde Administração está acessível
    await page.setViewportSize({ width: 360, height: 780 });
    const bottomNav = page.getByRole("navigation", { name: "Navegação rápida do painel" });
    await expect(bottomNav.getByRole("button", { name: "Mais opções do menu" })).toBeVisible();

    // Restaurar viewport original do projeto para o fluxo do editor
    if (viewport) {
      await page.setViewportSize(viewport);
    } else {
      await page.setViewportSize({ width: 1280, height: 800 });
    }

    // 2) Criar rascunho único
    const uniqueSlug = `artigo-e2e-cms-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    await page.goto("/painel/conteudos/novo");

    await page.getByLabel("Título do artigo").fill("Artigo Educativo de Validação E2E");
    await page.getByLabel("Endereço público (slug)").fill(uniqueSlug);
    await page.getByLabel("Categoria editorial").fill("Cuidado clínico");
    await page.getByLabel("Tempo estimado de leitura (minutos)").fill("3");
    await page
      .getByLabel("Resumo introdutório")
      .fill("Resumo estruturado criado pelo teste automatizado para validar o fluxo editorial.");
    await page
      .getByLabel("Texto do bloco 1")
      .fill("Primeiro parágrafo educativo renderizado com segurança por React.");

    await page.getByRole("button", { name: "Criar rascunho" }).click();
    await page.waitForURL(/\/painel\/conteudos\/[0-9a-f-]+$/);

    // Enquanto DRAFT, não pode aparecer no blog público
    const draftPublicRes = await ctx.request.get(`/blog/${uniqueSlug}`);
    expect(draftPublicRes.status()).toBe(404);

    // 3) Enviar para revisão (DRAFT -> IN_REVIEW)
    await page.getByRole("button", { name: "Enviar para revisão" }).click();
    const confirmRegion = page.getByRole("region", {
      name: "Confirmação de transição editorial",
    });
    await confirmRegion.getByRole("button", { name: "Enviar para revisão" }).click();
    await expect(page.getByText('Estado atualizado para "Em revisão"')).toBeVisible();

    // 4) Publicar (IN_REVIEW -> PUBLISHED) e verificar presença imediata em /blog/[slug]
    await page.getByRole("button", { name: "Publicar no blog" }).click();
    await confirmRegion.getByRole("button", { name: "Publicar no blog" }).click();
    await expect(page.getByText('Estado atualizado para "Publicado"')).toBeVisible();

    const publishedPublicRes = await ctx.request.get(`/blog/${uniqueSlug}`);
    expect(publishedPublicRes.status()).toBe(200);

    // 5) Arquivar (PUBLISHED -> ARCHIVED) para retirar do público sem excluir registro
    await page.getByRole("button", { name: "Arquivar artigo" }).click();
    await confirmRegion.getByRole("button", { name: "Arquivar artigo" }).click();
    await expect(page.getByText('Estado atualizado para "Arquivado"')).toBeVisible();

    const archivedPublicRes = await ctx.request.get(`/blog/${uniqueSlug}`);
    expect(archivedPublicRes.status()).toBe(404);

    const editorOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(editorOverflow).toBe(false);

    await ctx.close();
  });

  test("Dr. Douglas Vaz configura dados institucionais e alterna toggle Psiquiatra <-> Pós Graduado em Psiquiatria refletindo nas páginas públicas", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.titular) {
      throw new Error("Conta fictícia do titular ausente.");
    }

    const state = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const ctx = await browser.newContext({
      storageState: state,
      viewport: viewport ?? { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();

    const originHeader = process.env.E2E_BASE_URL || "http://localhost:3000";

    try {
      await page.goto("/painel/administracao/configuracoes");
      await expect(
        page.getByRole("heading", { name: "Configurações institucionais do site" })
      ).toBeVisible();

      const switchBtn = page.getByRole("switch", {
        name: /Alternar titulação pública/i,
      });
      await expect(switchBtn).toBeVisible();

      // Garante modo Pós Graduado em Psiquiatria pelo toggle
      const isAlreadyPostgrad = (await switchBtn.getAttribute("aria-checked")) === "true";
      if (!isAlreadyPostgrad) {
        await switchBtn.click();
      }
      await expect(switchBtn).toHaveAttribute("aria-checked", "true");
      await expect(switchBtn).toContainText("Pós Graduado em Psiquiatria");

      await page.getByLabel("Registro CRM (com UF)").fill("CRM-SP 000000-E2E");
      await page
        .getByLabel("Registro de Qualificação de Especialista (RQE)")
        .fill("RQE 00000-E2E");
      await page
        .getByLabel("Minibiografia e formação acadêmica")
        .fill("Trajetória acadêmica fictícia de validação automatizada.");
      await page
        .getByLabel("E-mail institucional de atendimento")
        .fill("contato-ficticio@local.test");
      await page
        .getByLabel("Telefone ou WhatsApp da recepção")
        .fill("(11) 90000-0000");
      await page
        .getByLabel("Endereço do consultório")
        .fill("Av. Fictícia de Teste, 100 — São Paulo/SP");
      await page
        .getByLabel("Horários de atendimento administrativo")
        .fill("Segunda a sexta, das 9h às 18h");
      await page
        .getByLabel("E-mail oficial exclusivo para direitos do titular (LGPD)")
        .fill("lgpd-ficticio@local.test");

      await page.getByRole("button", { name: "Salvar configurações" }).click();
      await expect(
        page.getByText(
          "Configurações institucionais salvas e aplicadas imediatamente às páginas públicas."
        )
      ).toBeVisible();

      // Verifica /sobre no modo Pós Graduado em Psiquiatria (CRM visível, RQE oculto publicamente)
      await page.goto("/sobre");
      await expect(page.getByText("Pós Graduado em Psiquiatria").first()).toBeVisible();
      await expect(page.getByText("CRM-SP 000000-E2E").first()).toBeVisible();
      await expect(page.getByText("RQE 00000-E2E")).toHaveCount(0);
      await expect(
        page.getByText("Trajetória acadêmica fictícia de validação automatizada.")
      ).toBeVisible();

      // Verifica /contato e /privacidade
      await page.goto("/contato");
      await expect(page.getByText("contato-ficticio@local.test")).toBeVisible();
      await expect(
        page.getByText("Av. Fictícia de Teste, 100 — São Paulo/SP")
      ).toBeVisible();

      await page.goto("/privacidade");
      await expect(page.getByText("lgpd-ficticio@local.test")).toBeVisible();

      // Alterna o toggle de volta para Psiquiatra e verifica exibição pública de CRM + RQE
      await page.goto("/painel/administracao/configuracoes");
      await switchBtn.click();
      await expect(switchBtn).toHaveAttribute("aria-checked", "false");
      await expect(switchBtn).toContainText("Psiquiatra");
      await page.getByRole("button", { name: "Salvar configurações" }).click();
      await expect(
        page.getByText(
          "Configurações institucionais salvas e aplicadas imediatamente às páginas públicas."
        )
      ).toBeVisible();

      await page.goto("/sobre");
      await expect(
        page.getByText("CRM-SP 000000-E2E • RQE 00000-E2E").first()
      ).toBeVisible();
    } finally {
      // Restaura o banco local ao estado inicial limpo (sem dados fictícios residuais)
      const currentRes = await ctx.request.get("/api/admin/settings");
      if (currentRes.ok()) {
        const currentJson = (await currentRes.json()) as {
          settings?: { version: number };
        };
        const currentVersion = currentJson.settings?.version ?? 0;
        await ctx.request.patch("/api/admin/settings", {
          headers: { Origin: originHeader },
          data: {
            professionalTitleMode: "PSYCHIATRIST",
            crm: "",
            rqe: "",
            biography: "",
            contactEmail: "",
            contactPhone: "",
            clinicAddress: "",
            serviceHours: "",
            lgpdContactEmail: "",
            lgpdControllerName: "",
            version: currentVersion,
          },
        });
      }
      await ctx.close();
    }
  });
});
