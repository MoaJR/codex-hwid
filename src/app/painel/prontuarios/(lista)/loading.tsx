import { PanelLoadingSkeleton } from "@/components/dashboard/panel-loading";

/**
 * Boundary de carregamento escopado apenas à lista de prontuários.
 * Fica dentro do route group `(lista)` para não envolver `/painel/prontuarios/[id]`,
 * cujo `notFound()` precisa preservar o status 404 real.
 */
export default function PainelProntuariosLoading() {
  return <PanelLoadingSkeleton />;
}
