import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROLES } from "../src/modules/access/policy.mjs";
import {
  ARTICLE_STATUSES,
  availableEditorialActions,
  EDITORIAL_ACTIONS,
  evaluateEditorialTransition,
  isValidArticleSlug,
  slugifyTitle,
} from "../src/modules/content/workflow.mjs";

const ROOT = process.cwd();

test("slugifyTitle normalizes Portuguese accents and enforces canonical slug rules", () => {
  assert.equal(
    slugifyTitle("Higiene do Sono & Saúde Mental: O Que Esperar?"),
    "higiene-do-sono-saude-mental-o-que-esperar"
  );
  assert.equal(isValidArticleSlug("higiene-do-sono"), true);
  assert.equal(isValidArticleSlug("AB"), false);
  assert.equal(isValidArticleSlug("slug_invalido"), false);
  assert.equal(isValidArticleSlug("-hifen-inicio"), false);
});

test("workflow RBAC: ADMIN can prepare and submit to review, but only DOCTOR can publish or withdraw public articles", () => {
  const titular = { userId: "doc-1", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const adminOnly = { userId: "adm-1", roles: [ROLES.ADMIN] };
  const secretary = { userId: "sec-1", roles: [ROLES.SECRETARY] };
  const patient = { userId: "pat-1", roles: [ROLES.PATIENT] };

  // Secretary & Patient completely forbidden
  assert.equal(
    evaluateEditorialTransition(secretary, ARTICLE_STATUSES.DRAFT, EDITORIAL_ACTIONS.SUBMIT_REVIEW)
      .code,
    "FORBIDDEN"
  );
  assert.equal(
    evaluateEditorialTransition(patient, ARTICLE_STATUSES.DRAFT, EDITORIAL_ACTIONS.SUBMIT_REVIEW)
      .code,
    "FORBIDDEN"
  );

  // ADMIN can submit draft to review and return IN_REVIEW to DRAFT, but cannot PUBLISH
  assert.equal(
    evaluateEditorialTransition(adminOnly, ARTICLE_STATUSES.DRAFT, EDITORIAL_ACTIONS.SUBMIT_REVIEW)
      .nextStatus,
    ARTICLE_STATUSES.IN_REVIEW
  );
  assert.equal(
    evaluateEditorialTransition(adminOnly, ARTICLE_STATUSES.IN_REVIEW, EDITORIAL_ACTIONS.PUBLISH)
      .code,
    "FORBIDDEN"
  );
  assert.equal(
    evaluateEditorialTransition(
      adminOnly,
      ARTICLE_STATUSES.IN_REVIEW,
      EDITORIAL_ACTIONS.RETURN_TO_DRAFT
    ).nextStatus,
    ARTICLE_STATUSES.DRAFT
  );

  // ADMIN cannot unpublish or archive an already PUBLISHED article
  assert.equal(
    evaluateEditorialTransition(
      adminOnly,
      ARTICLE_STATUSES.PUBLISHED,
      EDITORIAL_ACTIONS.RETURN_TO_DRAFT
    ).code,
    "FORBIDDEN"
  );
  assert.equal(
    evaluateEditorialTransition(adminOnly, ARTICLE_STATUSES.PUBLISHED, EDITORIAL_ACTIONS.ARCHIVE)
      .code,
    "FORBIDDEN"
  );

  // Titular (DOCTOR + ADMIN) can publish, withdraw to draft, archive, and restore archived
  const publishRes = evaluateEditorialTransition(
    titular,
    ARTICLE_STATUSES.IN_REVIEW,
    EDITORIAL_ACTIONS.PUBLISH
  );
  assert.equal(publishRes.ok, true);
  assert.equal(publishRes.nextStatus, ARTICLE_STATUSES.PUBLISHED);
  assert.equal(publishRes.updatesPublishedAt, "SET_NOW");

  assert.equal(
    evaluateEditorialTransition(
      titular,
      ARTICLE_STATUSES.PUBLISHED,
      EDITORIAL_ACTIONS.RETURN_TO_DRAFT
    ).nextStatus,
    ARTICLE_STATUSES.DRAFT
  );
  assert.equal(
    evaluateEditorialTransition(titular, ARTICLE_STATUSES.PUBLISHED, EDITORIAL_ACTIONS.ARCHIVE)
      .nextStatus,
    ARTICLE_STATUSES.ARCHIVED
  );
  assert.equal(
    evaluateEditorialTransition(
      titular,
      ARTICLE_STATUSES.ARCHIVED,
      EDITORIAL_ACTIONS.RETURN_TO_DRAFT
    ).nextStatus,
    ARTICLE_STATUSES.DRAFT
  );

  // Invalid state self-transitions
  assert.equal(
    evaluateEditorialTransition(titular, ARTICLE_STATUSES.PUBLISHED, EDITORIAL_ACTIONS.PUBLISH)
      .code,
    "INVALID_TRANSITION"
  );
  assert.deepEqual(availableEditorialActions(titular, ARTICLE_STATUSES.ARCHIVED), [
    EDITORIAL_ACTIONS.RETURN_TO_DRAFT,
  ]);
});

test("security & LGPD guards: /painel/administracao and editorial pages enforce server permissions and never query patient/clinical models", () => {
  const adminPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/administracao/page.tsx"),
    "utf8"
  );
  const conteudosPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/conteudos/(lista)/page.tsx"),
    "utf8"
  );
  const novoPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/conteudos/novo/page.tsx"),
    "utf8"
  );
  const editarPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/conteudos/[id]/page.tsx"),
    "utf8"
  );
  const editorialStore = fs.readFileSync(
    path.join(ROOT, "src/modules/content/editorial-store.ts"),
    "utf8"
  );

  assert.match(adminPage, /requirePermissionPage\(PERMISSIONS\.SETTINGS_MANAGE\)/);
  assert.match(conteudosPage, /requirePermissionPage\(PERMISSIONS\.CONTENT_WRITE\)/);
  assert.match(novoPage, /requirePermissionPage\(PERMISSIONS\.CONTENT_WRITE\)/);
  assert.match(editarPage, /requirePermissionPage\(PERMISSIONS\.CONTENT_WRITE\)/);

  // Admin summary must never query patient, doctor, or careAssignment models
  assert.doesNotMatch(editorialStore, /prisma\.patient|prisma\.careAssignment|tx\.patient/);
});

test("public content delivery: prevents seed resurrection when DB has articles, uses force-dynamic, and validates editor inputs client-side", () => {
  const repository = fs.readFileSync(
    path.join(ROOT, "src/modules/content/repository.ts"),
    "utf8"
  );
  const blogPage = fs.readFileSync(path.join(ROOT, "src/app/blog/page.tsx"), "utf8");
  const blogSlugPage = fs.readFileSync(
    path.join(ROOT, "src/app/blog/[slug]/page.tsx"),
    "utf8"
  );
  const articlesApi = fs.readFileSync(
    path.join(ROOT, "src/app/api/articles/route.ts"),
    "utf8"
  );
  const editorForm = fs.readFileSync(
    path.join(ROOT, "src/components/editorial/article-editor-form.tsx"),
    "utf8"
  );

  assert.match(
    repository,
    /loadArticlesSource[\s\S]*?prisma\.article\.count\(\)[\s\S]*?if \(totalInDb > 0\)\s*\{\s*return \[\];/
  );

  for (const [label, source] of [
    ["blog page", blogPage],
    ["blog slug page", blogSlugPage],
    ["public articles API", articlesApi],
  ]) {
    assert.match(
      source,
      /export const dynamic = "force-dynamic";/,
      `Expected force-dynamic in ${label}`
    );
  }

  assert.match(editorForm, /isValidArticleSlug\(/);
  assert.match(editorForm, /aria-invalid/);
  assert.match(editorForm, /aria-describedby/);
});

test("blog/editorial routes force dynamic rendering and shells enforce accessible drawer trap + inert", () => {
  const dynamicRoutes = [
    "src/app/blog/page.tsx",
    "src/app/blog/[slug]/page.tsx",
    "src/app/api/articles/route.ts",
    "src/app/api/admin/articles/route.ts",
    "src/app/api/admin/articles/[id]/route.ts",
  ];

  for (const relPath of dynamicRoutes) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.match(
      content,
      /export\s+const\s+dynamic\s*=\s*"force-dynamic"/,
      `Expected force-dynamic export in ${relPath}`
    );
  }

  for (const shellRel of [
    "src/components/dashboard/app-shell.tsx",
    "src/components/site/site-shell.tsx",
  ]) {
    const shell = fs.readFileSync(path.join(ROOT, shellRel), "utf8");
    assert.match(shell, /drawerRef/);
    assert.match(shell, /event\.key\s*===\s*"Escape"/);
    assert.match(shell, /event\.key\s*===\s*"Tab"/);
    assert.match(shell, /matchMedia/);
    assert.match(shell, /inert:\s*true/);
  }
});
