"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Reorder, useDragControls } from "framer-motion";
import { GripVertical } from "lucide-react";
import { ArticleStatusBadge } from "@/components/editorial/status-badge";
import {
  ARTICLE_STATUS_LABELS,
  isValidArticleSlug,
  slugifyTitle,
  type ArticleStatusName,
  type EditorialActionName,
} from "@/modules/content/workflow.mjs";
import type { StaticBlockKind } from "@/content/articles";
import type { EditorialArticleDetail } from "@/modules/content/editorial-store";

interface EditableBlock {
  clientId: string;
  kind: StaticBlockKind;
  text: string;
}

const BLOCK_KIND_LABELS: Record<StaticBlockKind, string> = {
  PARAGRAPH: "Parágrafo",
  HEADING: "Subtítulo (H2)",
  LIST_ITEM: "Item de lista",
  CALLOUT: "Nota / destaque educativo",
};

const TRANSITION_METADATA: Record<
  EditorialActionName,
  {
    buttonLabel: string;
    confirmTitle: string;
    confirmText: string;
    danger?: boolean;
  }
> = {
  SUBMIT_REVIEW: {
    buttonLabel: "Enviar para revisão",
    confirmTitle: "Enviar rascunho para revisão clínica?",
    confirmText:
      "Enquanto estiver em revisão, o texto fica bloqueado para edição até ser publicado ou devolvido para rascunho.",
  },
  PUBLISH: {
    buttonLabel: "Publicar no blog",
    confirmTitle: "Confirmar publicação pública no blog?",
    confirmText:
      "O artigo passará a ficar imediatamente visível em /blog e na API pública de leitura.",
  },
  RETURN_TO_DRAFT: {
    buttonLabel: "Retornar para rascunho",
    confirmTitle: "Retornar artigo para rascunho?",
    confirmText:
      "Se o artigo estiver publicado, ele deixará de aparecer no blog público enquanto estiver em edição.",
    danger: true,
  },
  ARCHIVE: {
    buttonLabel: "Arquivar artigo",
    confirmTitle: "Arquivar este artigo?",
    confirmText:
      "O arquivamento é reversível e retira o item da listagem pública caso esteja publicado.",
    danger: true,
  },
};

function DraggableBlockItem({
  block,
  index,
  total,
  isEditableDraft,
  saving,
  onUpdate,
  onMove,
  onRemove,
}: {
  block: EditableBlock;
  index: number;
  total: number;
  isEditableDraft: boolean;
  saving: boolean;
  onUpdate: (patch: Partial<EditableBlock>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={block}
      dragListener={false}
      dragControls={dragControls}
      style={{ listStyle: "none" }}
      className="block-editor-card"
    >
      <div className="block-editor-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap", minWidth: 0, width: "100%" }}>
          {isEditableDraft && total > 1 && (
            <button
              type="button"
              className="block-drag-handle"
              onPointerDown={(e) => dragControls.start(e)}
              aria-label={`Arrastar bloco ${index + 1} para reordenar`}
              title="Arraste para reordenar"
            >
              <GripVertical className="site-icon-sm" aria-hidden="true" focusable="false" />
            </button>
          )}
          <strong style={{ fontSize: "var(--text-sm)", color: "var(--brand-deep)" }}>
            Bloco {index + 1}
          </strong>
          <label htmlFor={`bloco-tipo-${index}`} className="sr-only">
            Tipo do bloco {index + 1}
          </label>
          <select
            id={`bloco-tipo-${index}`}
            value={block.kind}
            onChange={(e) => onUpdate({ kind: e.target.value as StaticBlockKind })}
            className="field-select block-editor-select"
            disabled={!isEditableDraft || saving}
          >
            {(Object.keys(BLOCK_KIND_LABELS) as StaticBlockKind[]).map((k) => (
              <option key={k} value={k}>
                {BLOCK_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        {isEditableDraft && (
          <div className="block-editor-actions">
            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={() => onMove(-1)}
              disabled={saving || index === 0}
              aria-label={`Subir bloco ${index + 1}`}
            >
              ↑ Subir
            </button>
            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={() => onMove(1)}
              disabled={saving || index === total - 1}
              aria-label={`Descer bloco ${index + 1}`}
            >
              ↓ Descer
            </button>
            <button
              type="button"
              className="button button-danger button-sm"
              onClick={onRemove}
              disabled={saving || total <= 1}
              aria-label={`Remover bloco ${index + 1}`}
            >
              Remover
            </button>
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor={`bloco-texto-${index}`} className="field-label">
          Texto do bloco {index + 1}
        </label>
        <textarea
          id={`bloco-texto-${index}`}
          rows={block.kind === "HEADING" ? 2 : 4}
          maxLength={4000}
          required
          value={block.text}
          onChange={(e) => onUpdate({ text: e.target.value })}
          className="field-textarea"
          disabled={!isEditableDraft || saving}
        />
      </div>
    </Reorder.Item>
  );
}

export function ArticleEditorForm({
  mode,
  initialArticle,
  canPublish,
}: {
  mode: "create" | "edit";
  initialArticle?: EditorialArticleDetail;
  canPublish: boolean;
}) {
  const router = useRouter();

  const [title, setTitle] = useState(initialArticle?.title ?? "");
  const [slug, setSlug] = useState(initialArticle?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [category, setCategory] = useState(initialArticle?.category ?? "Orientação ao paciente");
  const [readingMinutes, setReadingMinutes] = useState(
    String(initialArticle?.readingMinutes ?? 4)
  );
  const [summary, setSummary] = useState(initialArticle?.summary ?? "");
  const [status, setStatus] = useState<ArticleStatusName>(
    initialArticle?.status ?? "DRAFT"
  );
  const [version, setVersion] = useState<number>(initialArticle?.version ?? 1);
  const [blocks, setBlocks] = useState<EditableBlock[]>(() => {
    if (initialArticle && initialArticle.blocks.length > 0) {
      return initialArticle.blocks.map((b, idx) => ({
        clientId: `blk-${idx}-${b.position}`,
        kind: b.kind,
        text: b.text,
      }));
    }
    return [
      {
        clientId: "blk-initial-0",
        kind: "PARAGRAPH",
        text: "",
      },
    ];
  });

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const feedbackAnchorRef = useRef<HTMLDivElement | null>(null);

  const [pendingTransition, setPendingTransition] =
    useState<EditorialActionName | null>(null);
  const [transitionBusy, setTransitionBusy] = useState(false);

  const isEditableDraft = mode === "create" || status === "DRAFT";

  function showError(msg: string) {
    setErrorMessage(msg);
    setSuccessMessage(null);
    window.requestAnimationFrame(() => {
      feedbackAnchorRef.current?.scrollIntoView({ behavior: "auto", block: "nearest" });
    });
  }

  function computeAllowedTransitions(): EditorialActionName[] {
    if (mode === "create") return [];
    const actions: EditorialActionName[] = [];
    if (status === "DRAFT") {
      actions.push("SUBMIT_REVIEW");
      if (canPublish) actions.push("PUBLISH");
      actions.push("ARCHIVE");
    } else if (status === "IN_REVIEW") {
      if (canPublish) actions.push("PUBLISH");
      actions.push("RETURN_TO_DRAFT");
      actions.push("ARCHIVE");
    } else if (status === "PUBLISHED") {
      if (canPublish) {
        actions.push("RETURN_TO_DRAFT");
        actions.push("ARCHIVE");
      }
    } else if (status === "ARCHIVED") {
      actions.push("RETURN_TO_DRAFT");
    }
    return actions;
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (!slugTouched) {
      setSlug(slugifyTitle(nextTitle));
    }
  }

  function addBlock(kind: StaticBlockKind = "PARAGRAPH") {
    setBlocks((prev) => [
      ...prev,
      {
        clientId: `blk-${Date.now()}-${prev.length}`,
        kind,
        text: "",
      },
    ]);
  }

  function updateBlock(index: number, patch: Partial<EditableBlock>) {
    setBlocks((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function moveBlock(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const current = copy[index];
      const other = copy[target];
      if (!current || !other) return prev;
      copy[index] = other;
      copy[target] = current;
      return copy;
    });
  }

  function removeBlock(index: number) {
    if (blocks.length <= 1) return;
    setBlocks((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSaveDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !isEditableDraft) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanTitle = title.trim();
    const cleanSlug = slug.trim().toLowerCase();
    const cleanCategory = category.trim();
    const cleanSummary = summary.trim();

    if (cleanTitle.length < 4 || cleanTitle.length > 160) {
      showError("O título do artigo deve ter entre 4 e 160 caracteres.");
      return;
    }
    if (!isValidArticleSlug(cleanSlug)) {
      showError(
        "O endereço público (slug) deve ter entre 3 e 120 caracteres usando apenas letras minúsculas, números e hífens."
      );
      return;
    }
    if (cleanCategory.length < 2 || cleanCategory.length > 60) {
      showError("Informe uma categoria editorial entre 2 e 60 caracteres.");
      return;
    }

    const parsedMinutes = Number.parseInt(readingMinutes, 10);
    if (Number.isNaN(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 180) {
      showError("Informe um tempo de leitura válido entre 1 e 180 minutos.");
      return;
    }

    if (cleanSummary.length < 12 || cleanSummary.length > 420) {
      showError("O resumo introdutório deve ter entre 12 e 420 caracteres.");
      return;
    }

    const cleanedBlocks = blocks.map((b) => ({
      kind: b.kind,
      text: b.text.trim(),
    }));

    if (cleanedBlocks.some((b) => b.text.length === 0)) {
      showError("Preencha o texto de todos os blocos ou remova blocos em branco.");
      return;
    }

    setSaving(true);
    try {
      const endpoint =
        mode === "create"
          ? "/api/admin/articles"
          : `/api/admin/articles/${initialArticle!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const payload =
        mode === "create"
          ? {
              title: cleanTitle,
              slug: cleanSlug,
              summary: cleanSummary,
              category: cleanCategory,
              readingMinutes: parsedMinutes,
              blocks: cleanedBlocks,
            }
          : {
              title: cleanTitle,
              slug: cleanSlug,
              summary: cleanSummary,
              category: cleanCategory,
              readingMinutes: parsedMinutes,
              blocks: cleanedBlocks,
              version,
            };

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; article?: EditorialArticleDetail; message?: string }
        | null;

      if (!response.ok || !data?.ok || !data.article) {
        showError(
          data?.message ?? "Não foi possível salvar o rascunho. Verifique os campos preenchidos."
        );
        setSaving(false);
        return;
      }

      if (mode === "create") {
        router.replace(`/painel/conteudos/${data.article.id}`);
        router.refresh();
        return;
      }

      setVersion(data.article.version);
      setStatus(data.article.status);
      setSlug(data.article.slug);
      setSuccessMessage(`Rascunho salvo com sucesso (versão ${data.article.version}).`);
      router.refresh();
    } catch {
      showError("Falha de comunicação com o servidor ao salvar o rascunho.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmTransition() {
    if (!pendingTransition || transitionBusy || !initialArticle) return;
    setTransitionBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(
        `/api/admin/articles/${initialArticle.id}/transition`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: pendingTransition,
            version,
          }),
        }
      );

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; article?: EditorialArticleDetail; message?: string }
        | null;

      if (!response.ok || !data?.ok || !data.article) {
        showError(
          data?.message ?? "Não foi possível concluir a mudança de estado do artigo."
        );
        if (response.status === 409) {
          router.refresh();
        }
        setTransitionBusy(false);
        return;
      }

      setStatus(data.article.status);
      setVersion(data.article.version);
      setPendingTransition(null);
      setSuccessMessage(
        `Estado atualizado para "${ARTICLE_STATUS_LABELS[data.article.status]}" (versão ${data.article.version}).`
      );
      router.refresh();
    } catch {
      showError("Falha de conexão ao alterar o estado do artigo.");
    } finally {
      setTransitionBusy(false);
    }
  }

  const allowedTransitions = computeAllowedTransitions();
  const titleReady = title.trim().length >= 4 && title.trim().length <= 160;
  const slugReady = isValidArticleSlug(slug.trim().toLowerCase());
  const summaryReady = summary.trim().length >= 12 && summary.trim().length <= 420;
  const blocksReady = blocks.length > 0 && blocks.every((b) => b.text.trim().length > 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
      <div
        ref={feedbackAnchorRef}
        hidden={!errorMessage && !successMessage}
        style={!errorMessage && !successMessage ? { display: "none" } : undefined}
      >
        {errorMessage && (
          <div id="editorial-form-error" className="context-notice context-notice-danger" role="alert">
            <p className="form-error">{errorMessage}</p>
          </div>
        )}

        {successMessage && (
          <div className="context-notice context-notice-success" role="status">
            <p style={{ fontWeight: 600 }}>{successMessage}</p>
          </div>
        )}
      </div>

      <div className="workspace-split">
        <div className="workspace-main">
          {!isEditableDraft && (
            <div className="context-notice" role="note">
              <strong style={{ color: "var(--brand-deep)" }}>
                Conteúdo protegido contra edição direta
              </strong>
              <p className="muted">
                Este artigo está como <strong>{ARTICLE_STATUS_LABELS[status]}</strong>. Para alterar
                título, resumo ou blocos de texto, retorne-o primeiro ao estado de{" "}
                <strong>Rascunho</strong> no painel lateral.
              </p>
            </div>
          )}

      <form className="panel form-stack" onSubmit={handleSaveDraft} noValidate>
        <h2 style={{ fontSize: "var(--text-lg)" }}>Metadados do artigo</h2>

        <div className="form-grid form-grid-2">
          <div className="field">
            <label htmlFor="artigo-titulo" className="field-label">
              Título do artigo
            </label>
            <input
              id="artigo-titulo"
              name="title"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              className="field-input"
              disabled={!isEditableDraft || saving}
              aria-invalid={errorMessage ? "true" : undefined}
              aria-describedby={errorMessage ? "editorial-form-error" : undefined}
            />
          </div>

          <div className="field">
            <label htmlFor="artigo-slug" className="field-label">
              Endereço público (slug)
            </label>
            <input
              id="artigo-slug"
              name="slug"
              type="text"
              required
              maxLength={120}
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              className="field-input"
              disabled={!isEditableDraft || saving}
              aria-invalid={errorMessage ? "true" : undefined}
              aria-describedby={errorMessage ? "dica-slug editorial-form-error" : "dica-slug"}
            />
            <span id="dica-slug" className="field-hint">
              Apenas letras minúsculas, números e hífens (ex.: sono-e-saude-mental).
            </span>
          </div>
        </div>

        <div className="form-grid form-grid-2">
          <div className="field">
            <label htmlFor="artigo-categoria" className="field-label">
              Categoria editorial
            </label>
            <input
              id="artigo-categoria"
              name="category"
              type="text"
              required
              maxLength={60}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="field-input"
              disabled={!isEditableDraft || saving}
              aria-invalid={errorMessage ? "true" : undefined}
              aria-describedby={errorMessage ? "editorial-form-error" : undefined}
            />
          </div>

          <div className="field">
            <label htmlFor="artigo-minutos" className="field-label">
              Tempo estimado de leitura (minutos)
            </label>
            <input
              id="artigo-minutos"
              name="readingMinutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={180}
              required
              value={readingMinutes}
              onChange={(e) => setReadingMinutes(e.target.value)}
              className="field-input"
              disabled={!isEditableDraft || saving}
              aria-invalid={errorMessage ? "true" : undefined}
              aria-describedby={errorMessage ? "editorial-form-error" : undefined}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="artigo-resumo" className="field-label">
            Resumo introdutório
          </label>
          <textarea
            id="artigo-resumo"
            name="summary"
            rows={3}
            required
            maxLength={420}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="field-textarea"
            disabled={!isEditableDraft || saving}
            aria-invalid={errorMessage ? "true" : undefined}
            aria-describedby={errorMessage ? "editorial-form-error" : undefined}
          />
        </div>

        <div
          style={{
            paddingTop: "var(--space-4)",
            borderTop: "1px solid var(--color-border)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-4)",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
            <div>
              <h2 style={{ fontSize: "var(--text-lg)" }}>Blocos estruturados de conteúdo</h2>
              <p className="muted">
                O texto é renderizado com segurança por componentes React, sem HTML arbitrário.
              </p>
            </div>

            {isEditableDraft && (
              <div className="action-cluster">
                <button
                  type="button"
                  className="button button-secondary button-sm"
                  onClick={() => addBlock("PARAGRAPH")}
                  disabled={saving || blocks.length >= 40}
                >
                  + Parágrafo
                </button>
                <button
                  type="button"
                  className="button button-secondary button-sm"
                  onClick={() => addBlock("HEADING")}
                  disabled={saving || blocks.length >= 40}
                >
                  + Subtítulo
                </button>
                <button
                  type="button"
                  className="button button-secondary button-sm"
                  onClick={() => addBlock("CALLOUT")}
                  disabled={saving || blocks.length >= 40}
                >
                  + Destaque
                </button>
              </div>
            )}
          </div>

          <Reorder.Group
            axis="y"
            values={blocks}
            onReorder={(next) => {
              if (isEditableDraft && !saving) setBlocks(next);
            }}
            className="block-editor-list"
            style={{ margin: 0, padding: 0 }}
          >
            {blocks.map((block, index) => (
              <DraggableBlockItem
                key={block.clientId}
                block={block}
                index={index}
                total={blocks.length}
                isEditableDraft={isEditableDraft}
                saving={saving}
                onUpdate={(patch) => updateBlock(index, patch)}
                onMove={(dir) => moveBlock(index, dir)}
                onRemove={() => removeBlock(index)}
              />
            ))}
          </Reorder.Group>
        </div>

        {isEditableDraft && (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-3)", paddingTop: "var(--space-2)" }}>
            <button
              type="submit"
              className="button"
              disabled={saving}
              aria-busy={saving}
            >
              {saving
                ? "Salvando rascunho..."
                : mode === "create"
                  ? "Criar rascunho"
                  : "Salvar alterações do rascunho"}
            </button>
            <Link href="/painel/conteudos" className="button button-secondary">
              Voltar para lista
            </Link>
          </div>
        )}
      </form>
      </div>

      <aside className="workspace-aside workspace-aside-sticky">
        {mode === "edit" && (
          <section
            className="panel"
            aria-label="Estado e fluxo editorial"
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
          >
            <h2 style={{ fontSize: "var(--text-lg)" }}>Fluxo editorial</h2>
            <div className="action-cluster">
              <ArticleStatusBadge status={status} />
              <span className="muted">Versão {version}</span>
            </div>

            {status === "PUBLISHED" && (
              <Link href={`/blog/${slug}`} className="inline-action-link">
                Ver artigo publicado no blog →
              </Link>
            )}

            {allowedTransitions.length > 0 && !pendingTransition && (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                {allowedTransitions.map((act) => {
                  const meta = TRANSITION_METADATA[act];
                  return (
                    <button
                      key={act}
                      type="button"
                      className={
                        act === "PUBLISH"
                          ? "button"
                          : meta.danger
                            ? "button button-danger"
                            : "button button-secondary"
                      }
                      onClick={() => {
                        setErrorMessage(null);
                        setSuccessMessage(null);
                        setPendingTransition(act);
                      }}
                    >
                      {meta.buttonLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {pendingTransition && (
              <div className="soft-panel" role="region" aria-label="Confirmação de transição editorial" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <strong style={{ color: "var(--brand-deep)" }}>
                  {TRANSITION_METADATA[pendingTransition].confirmTitle}
                </strong>
                <p className="muted">{TRANSITION_METADATA[pendingTransition].confirmText}</p>
                <div className="action-cluster">
                  <button
                    type="button"
                    className={
                      TRANSITION_METADATA[pendingTransition].danger
                        ? "button button-danger"
                        : "button"
                    }
                    onClick={handleConfirmTransition}
                    disabled={transitionBusy}
                    aria-busy={transitionBusy}
                  >
                    {transitionBusy
                      ? "Aplicando..."
                      : TRANSITION_METADATA[pendingTransition].buttonLabel}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setPendingTransition(null)}
                    disabled={transitionBusy}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        <section className="panel" aria-label="Checklist de prontidão editorial" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <h2 style={{ fontSize: "var(--text-lg)" }}>Prontidão do artigo</h2>
          <ul className="password-checklist">
            <li className={titleReady ? "password-check-item password-check-item-ok" : "password-check-item"}>
              <span aria-hidden="true">{titleReady ? "✓" : "•"}</span>
              <span>Título (4 a 160 caracteres)</span>
            </li>
            <li className={slugReady ? "password-check-item password-check-item-ok" : "password-check-item"}>
              <span aria-hidden="true">{slugReady ? "✓" : "•"}</span>
              <span>Slug válido sem espaços</span>
            </li>
            <li className={summaryReady ? "password-check-item password-check-item-ok" : "password-check-item"}>
              <span aria-hidden="true">{summaryReady ? "✓" : "•"}</span>
              <span>Resumo introdutório (12+ caracteres)</span>
            </li>
            <li className={blocksReady ? "password-check-item password-check-item-ok" : "password-check-item"}>
              <span aria-hidden="true">{blocksReady ? "✓" : "•"}</span>
              <span>{blocks.length} bloco(s) preenchido(s)</span>
            </li>
          </ul>
        </section>
      </aside>
      </div>
    </div>
  );
}
