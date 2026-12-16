import test from "node:test";
import assert from "node:assert/strict";
import {
  filterPublicArticles,
  isPubliclyPublished,
  normalizeSearchText,
} from "../src/modules/content/publication.mjs";

const NOW = new Date("2026-12-16T12:00:00.000Z");

const FIXTURES = [
  {
    id: "internal-uuid-1",
    slug: "primeira-consulta",
    title: "Primeira consulta psiquiátrica",
    summary: "Preparação e escuta clínica.",
    category: "Orientação",
    readingMinutes: 4,
    status: "PUBLISHED",
    publishedAt: "2026-10-15T12:00:00.000Z",
    authorUserId: "secret-author-id",
  },
  {
    id: "internal-uuid-2",
    slug: "rascunho-secreto",
    title: "Rascunho não publicado",
    summary: "Não pode vazar.",
    category: "Orientação",
    readingMinutes: 3,
    status: "DRAFT",
    publishedAt: "2026-10-10T12:00:00.000Z",
  },
  {
    id: "internal-uuid-3",
    slug: "agendado-futuro",
    title: "Artigo futuro",
    summary: "Ainda não chegou a data.",
    category: "Orientação",
    readingMinutes: 5,
    status: "PUBLISHED",
    publishedAt: "2027-05-01T12:00:00.000Z",
  },
];

test("isPubliclyPublished rejects drafts, missing dates, invalid dates, and future timestamps", () => {
  assert.equal(isPubliclyPublished(FIXTURES[0], NOW), true);
  assert.equal(isPubliclyPublished(FIXTURES[1], NOW), false);
  assert.equal(isPubliclyPublished(FIXTURES[2], NOW), false);
  assert.equal(
    isPubliclyPublished({ status: "PUBLISHED", publishedAt: "not-a-date" }, NOW),
    false
  );
});

test("filterPublicArticles applies accent-insensitive search and projects strict allowlist", () => {
  assert.equal(normalizeSearchText("Psiquiátrica & Atenção"), "psiquiatrica & atencao");

  const results = filterPublicArticles(FIXTURES, {
    query: "psiquiatrica",
    category: "orientacao",
    now: NOW,
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].slug, "primeira-consulta");
  assert.deepEqual(Object.keys(results[0]).sort(), [
    "category",
    "publishedAt",
    "readingMinutes",
    "slug",
    "summary",
    "title",
  ]);
});
