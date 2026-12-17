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

const PDF_BYTES = Buffer.from(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
  "utf8"
);

async function uploadPdf(page: Page): Promise<{ status: number; id: string | null }> {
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

    const data = (await res.json().catch(() => null)) as
      | { document?: { id?: string } }
      | null;
    return { status: res.status(), id: data?.document?.id ?? null };
  }
  throw new Error("Upload permaneceu limitado por rate limit após esperas");
}

test.describe("Cofre privado do paciente (Fase 6C) — /painel/documentos", () => {
  test("paciente envia, lista e baixa o próprio documento sem URL pública", async ({
    browser,
    viewport,
  }) => {
    if (!accounts?.patient) {
      throw new Error(
        "Contas fictícias locais ausentes para o aceite autenticado (defina E2E_CONFIRM=E2E e .env.local.accounts)."
      );
    }

    const storageState = await ensureRoleStorageState(browser, "patient", accounts.patient);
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

    const isMobileViewport = (page.viewportSize()?.width ?? 1280) <= 900;

    // Navegação: sidebar desktop ou drawer mobile
    await page.goto("/painel");
    if (isMobileViewport) {
      await page.getByRole("button", { name: "Abrir menu" }).click();
      const drawerDialog = page.getByRole("dialog", {
        name: "Menu completo do portal do paciente",
      });
      await expect(drawerDialog.getByRole("link", { name: "Meus documentos" })).toBeVisible();
      await page.keyboard.press("Escape");
    } else {
      await expect(
        page
          .locator("#app-desktop-sidebar")
          .getByRole("link", { name: "Meus documentos" })
      ).toHaveAttribute("href", "/painel/documentos");
    }

    // Página do cofre privado
    await page.goto("/painel/documentos");
    await expect(
      page.getByRole("heading", { level: 1, name: "Meus documentos" })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Enviar um documento" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Documentos salvos" })).toBeVisible();

    if (isMobileViewport) {
      const bottomNav = page.getByRole("navigation", {
        name: "Navegação rápida do portal do paciente",
      });
      await expect(bottomNav).toBeVisible();
      await expect(bottomNav.getByRole("link", { name: "Documentos" })).toBeVisible();
      await expect(
        bottomNav.getByRole("button", { name: "Mais opções do menu" })
      ).toBeVisible();
    }

    // Validação acessível no cliente: HTML disfarçado é recusado antes do envio
    await page.getByLabel("Arquivo", { exact: true }).setInputFiles({
      name: "pagina-ficticia.html",
      mimeType: "text/html",
      buffer: Buffer.from("<html><body>fictício</body></html>", "utf8"),
    });
    await page.getByRole("button", { name: "Enviar documento" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Formato não aceito" })
    ).toBeVisible();

    // Upload real (PDF fictício mínimo) via multipart autenticado
    const uploaded = await uploadPdf(page);
    expect(uploaded.status).toBe(201);
    expect(uploaded.id).toBeTruthy();

    await expect(page.getByRole("status")).toContainText("Documento enviado");
    const downloadButton = page
      .getByRole("button", { name: /Baixar documento de/ })
      .first();
    await expect(downloadButton).toBeVisible();

    // O identificador interno do documento nunca aparece no texto da página
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain(uploaded.id as string);

    // Download autenticado: anexo, nosniff, sem cache compartilhado e conteúdo PDF real
    const [download, downloadResponse] = await Promise.all([
      page.waitForEvent("download"),
      page.waitForResponse(
        (r) => r.url().includes(`/api/paciente/documents/${uploaded.id}/download`),
        { timeout: 15_000 }
      ),
      downloadButton.click(),
    ]);

    expect(downloadResponse.status()).toBe(200);
    expect(downloadResponse.headers()["content-type"]).toContain("application/pdf");
    expect(downloadResponse.headers()["content-disposition"]).toContain("attachment");
    expect(downloadResponse.headers()["x-content-type-options"]).toBe("nosniff");
    expect(downloadResponse.headers()["cache-control"]).toContain("private");
    expect(downloadResponse.headers()["cache-control"]).toContain("no-store");
    expect(download.suggestedFilename()).toMatch(
      /^documento-\d{4}-\d{2}-\d{2}-\d{4}\.pdf$/
    );

    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const downloadedBytes = fs.readFileSync(downloadedPath as string);
    expect(downloadedBytes.subarray(0, 5).toString("utf8")).toBe("%PDF-");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    expect(consoleErrors).toEqual([]);

    await context.close();
  });

  test("equipe e titular não recebem o cofre do paciente (navegação, página e API)", async ({
    browser,
  }) => {
    if (!accounts?.titular || !accounts?.secretary) {
      throw new Error("Contas fictícias de titular e secretaria ausentes.");
    }

    const titularState = await ensureRoleStorageState(browser, "titular", accounts.titular);
    const secState = await ensureRoleStorageState(browser, "secretary", accounts.secretary);

    for (const storageState of [titularState, secState]) {
      const context = await browser.newContext({
        storageState,
        viewport: { width: 1280, height: 800 },
      });
      const page = await context.newPage();

      await page.goto("/painel");
      await expect(
        page
          .locator("#app-desktop-sidebar")
          .getByRole("link", { name: "Meus documentos" })
      ).toHaveCount(0);

      await page.goto("/painel/documentos");
      await expect(page).toHaveURL(/\/painel$/);

      const listStatus = await page.evaluate(async () => {
        const res = await fetch("/api/paciente/documents");
        return res.status;
      });
      expect(listStatus).toBe(403);

      await context.close();
    }
  });
});
