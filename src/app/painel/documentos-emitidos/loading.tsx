import { PanelLoadingSkeleton } from "@/components/dashboard/panel-loading";

/**
 * Carregamento explícito de `/painel/documentos-emitidos` (Fase 6B), dentro da casca
 * já montada. Não existe rota `[id]` abaixo deste diretório, então o boundary não
 * envolve nenhum `notFound()`.
 */
export default function PainelDocumentosEmitidosLoading() {
  return <PanelLoadingSkeleton />;
}
