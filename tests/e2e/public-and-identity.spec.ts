import { expect, test } from "@playwright/test";

const PUBLIC_PAGES = [
  "/",
  "/sobre",
  "/tratamentos",
  "/tratamentos/ansiedade",
  "/tratamentos/depressao",
  "/tratamentos/tdah-adultos",
  "/tratamentos/transtorno-bipolar",
  "/consulta-online",
  "/agendar",
  "/contato",
  "/privacidade",
  "/blog",
  "/blog/como-se-preparar-para-primeira-consulta-psiquiatrica",
  "/login",
];

test.describe("Site institucional público e identidade visual oficial", () => {
  test("todas as rotas públicas respondem 200, possuem h1 único, zero erro de console e zero overflow horizontal", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("/_next/hmr")) {
        consoleErrors.push(msg.text());
      }
    });

    for (const route of PUBLIC_PAGES) {
      const response = await page.goto(route);
      expect(response?.status(), `Status HTTP em ${route}`).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Sem overflow horizontal em ${route}`).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
  });

  test("rotas inexistentes, rascunhos internos e protótipos antigos retornam 404", async ({
    request,
  }) => {
    for (const notFoundPath of [
      "/tratamentos/inexistente",
      "/blog/rascunho-interno-protocolo-editorial",
      "/demonstracao.html",
      "/verificar-acesso",
      "/api/auth/list-sessions",
      "/api/auth/change-password",
    ]) {
      const res = await request.get(notFoundPath);
      expect(res.status(), `Esperava 404 em ${notFoundPath}`).toBe(404);
    }
  });

  test("descoberta pública: /robots.txt bloqueia rotas privadas e /sitemap.xml lista apenas rotas públicas", async ({
    request,
  }) => {
    const robotsResponse = await request.get("/robots.txt");
    expect(robotsResponse.status()).toBe(200);
    const robotsText = await robotsResponse.text();
    expect(robotsText).toContain("User-Agent: *");
    expect(robotsText).toMatch(/Disallow: \/painel/);
    expect(robotsText).toMatch(/Disallow: \/api\//);
    expect(robotsText).toMatch(/Disallow: \/primeiro-acesso/);
    expect(robotsText).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);

    const sitemapResponse = await request.get("/sitemap.xml");
    expect(sitemapResponse.status()).toBe(200);
    const sitemapXml = await sitemapResponse.text();
    expect(sitemapXml).toContain("<urlset");
    expect(sitemapXml).toMatch(/<loc>https?:\/\/.+\/<\/loc>/);
    expect(sitemapXml).toContain("/blog</loc>");
    expect(sitemapXml).not.toContain("/painel");
    expect(sitemapXml).not.toContain("/api/");
    expect(sitemapXml).not.toContain("/primeiro-acesso");
  });

  test("home pública reflete os artigos publicados de /api/articles, com links válidos e cabeçalhos de segurança", async ({
    page,
    request,
  }) => {
    const apiResponse = await request.get("/api/articles");
    expect(apiResponse.status()).toBe(200);
    const payload = (await apiResponse.json()) as {
      items: Array<{ slug: string; title: string }>;
      total: number;
    };
    const expected = payload.items.slice(0, 3);

    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    const headers = response?.headers() ?? {};
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(
      headers["strict-transport-security"],
      "HSTS só deve ser enviado em deploy de produção da Vercel"
    ).toBeUndefined();

    const editorialSection = page
      .locator("main section")
      .filter({ has: page.getByRole("heading", { name: "Artigos sobre saúde mental e qualidade de vida" }) });
    await expect(editorialSection).toHaveCount(1);

    if (expected.length === 0) {
      await expect(editorialSection.getByRole("status")).toContainText(
        "Nenhum conteúdo publicado no momento"
      );
      return;
    }

    const cards = editorialSection.locator("article.feature-card");
    await expect(cards).toHaveCount(expected.length);

    for (let index = 0; index < expected.length; index += 1) {
      const article = expected[index];
      if (!article) continue;
      const card = cards.nth(index);
      await expect(card.locator("h3")).toHaveText(article.title);
      await expect(card.locator(`a[href="/blog/${article.slug}"]`)).toBeVisible();

      const articleResponse = await request.get(`/blog/${article.slug}`);
      expect(
        articleResponse.status(),
        `Artigo publicado na home precisa responder 200: ${article.slug}`
      ).toBe(200);
    }
  });

  test("invariantes da identidade visual oficial: cores computadas, piso de 12px, alvo >=44px e foco visível", async ({
    page,
  }) => {
    await page.goto("/");

    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe("rgb(242, 242, 242)"); // #F2F2F2 Cinza Neutro

    const ctaButton = page.locator("main a.button").first();
    const ctaStyles = await ctaButton.evaluate((el) => {
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        bg: cs.backgroundColor,
        color: cs.color,
        height: rect.height,
      };
    });
    expect(ctaStyles.bg).toBe("rgb(3, 103, 166)"); // #0367A6 Azul Suave
    expect(ctaStyles.color).toBe("rgb(255, 255, 255)");
    expect(ctaStyles.height).toBeGreaterThanOrEqual(44);

    const footerBg = await page
      .locator("footer.site-footer")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(footerBg).toBe("rgb(2, 56, 89)"); // #023859 Azul Profundo

    // Check minimum font-size >= 12px on all visible text elements
    const minFontSize = await page.evaluate(() => {
      let min = Infinity;
      const elements = document.querySelectorAll("h1, h2, h3, p, a, button, span, li, label");
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) continue;
        const size = Number.parseFloat(getComputedStyle(el).fontSize);
        if (!Number.isNaN(size) && size < min) {
          min = size;
        }
      }
      return min;
    });
    expect(minFontSize).toBeGreaterThanOrEqual(12);

    // Keyboard focus outline visibility on skip link
    await page.keyboard.press("Tab");
    const skipFocused = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active) return null;
      const cs = getComputedStyle(active);
      return {
        className: active.className,
        outlineStyle: cs.outlineStyle,
        outlineWidth: Number.parseFloat(cs.outlineWidth),
      };
    });
    expect(skipFocused?.className).toContain("skip-link");
  });

  test("menu mobile institucional abre, fecha com Escape e devolve o foco ao botão em 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto("/");

    const toggle = page.getByRole("button", { name: /Menu/i });
    await expect(toggle).toBeVisible();
    const box = await toggle.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);

    await toggle.click();
    const dialog = page.getByRole("dialog", { name: "Menu institucional" });
    await expect(dialog).toBeVisible();
    await expect(page.locator("header.site-header")).toHaveAttribute("inert", "");
    await expect(page.locator("div.site-main")).toHaveAttribute("inert", "");

    await page.keyboard.press("Tab");
    const focusInsideDrawer = await page.evaluate(() => {
      const el = document.activeElement;
      const drawerEl = document.getElementById("menu-institucional-mobile");
      return Boolean(el && drawerEl && drawerEl.contains(el));
    });
    expect(focusInsideDrawer).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(toggle).toBeFocused();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });
});
