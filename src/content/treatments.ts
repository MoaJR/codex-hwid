export interface TreatmentTopic {
  slug: "ansiedade" | "depressao" | "tdah-adultos" | "transtorno-bipolar";
  title: string;
  shortTitle: string;
  summary: string;
  whenToSeekHelp: string[];
  howCareWorks: string[];
  importantBoundaries: string;
}

export const TREATMENTS: readonly TreatmentTopic[] = [
  {
    slug: "ansiedade",
    title: "Transtornos de ansiedade",
    shortTitle: "Ansiedade",
    summary:
      "Compreensão clínica de quadros ansiosos persistentes, crises de pânico e preocupação excessiva que interferem no sono, no trabalho e nas relações.",
    whenToSeekHelp: [
      "Preocupação constante e difícil de desacelerar na maior parte dos dias.",
      "Sintomas físicos recorrentes, como taquicardia, tensão muscular, falta de ar ou insônia.",
      "Evitação de situações cotidianas, profissionais ou sociais por receio de mal-estar.",
    ],
    howCareWorks: [
      "Avaliação diagnóstica detalhada da história clínica, contexto de vida e comorbidades.",
      "Construção compartilhada do plano terapêutico, integrando psicoterapia e farmacoterapia quando indicada.",
      "Monitoramento periódico de resposta clínica, tolerabilidade e qualidade de vida.",
    ],
    importantBoundaries:
      "Este conteúdo tem finalidade exclusivamente educativa e não substitui consulta médica presencial ou por telemedicina para diagnóstico individual.",
  },
  {
    slug: "depressao",
    title: "Depressão e transtornos do humor",
    shortTitle: "Depressão",
    summary:
      "Avaliação cuidadosa de tristeza persistente, perda de interesse, fadiga, alterações cognitivas e impacto funcional no cotidiano.",
    whenToSeekHelp: [
      "Redução sustentada de energia, prazer ou motivação em atividades antes significativas.",
      "Alterações importantes de sono, apetite, concentração ou autoestima por semanas.",
      "Sensação frequente de sobrecarga emocional ou desesperança.",
    ],
    howCareWorks: [
      "Escuta estruturada para diferenciar episódios depressivos, condições clínicas associadas e outros transtornos do humor.",
      "Definição clara de objetivos terapêuticos, orientações sobre tempo de resposta e possíveis ajustes.",
      "Acompanhamento contínuo voltado à recuperação funcional e prevenção de recaídas.",
    ],
    importantBoundaries:
      "Informações educativas auxiliam a reconhecer sinais de alerta, mas toda conduta terapêutica depende de avaliação médica individualizada.",
  },
  {
    slug: "tdah-adultos",
    title: "TDAH em adultos",
    shortTitle: "TDAH em adultos",
    summary:
      "Investigação longitudinal de desatenção, desorganização, impulsividade e sobrecarga executiva ao longo da vida adulta.",
    whenToSeekHelp: [
      "Dificuldade crônica para iniciar, priorizar e concluir tarefas desde a infância ou adolescência.",
      "Prejuízos recorrentes em prazos, gestão do tempo, estudos ou desempenho profissional.",
      "Inquietação interna constante, esquecimentos frequentes e desgaste emocional secundário.",
    ],
    howCareWorks: [
      "Anamnese longitudinal criteriosa, avaliando trajetória escolar, profissional e diagnóstico diferencial.",
      "Diferenciação cuidadosa frente a ansiedade, privação de sono, depressão e sobrecarga ocupacional.",
      "Plano multimodal com estratégias comportamentais, psicoeducação e tratamento medicamentoso quando clinicamente indicado.",
    ],
    importantBoundaries:
      "Sintomas de desatenção têm múltiplas causas clínicas e contextuais; o diagnóstico de TDAH nunca deve ser feito por autotriagem isolada.",
  },
  {
    slug: "transtorno-bipolar",
    title: "Transtorno bipolar e estabilidade do humor",
    shortTitle: "Transtorno bipolar",
    summary:
      "Diagnóstico diferencial e acompanhamento longitudinal voltados à estabilização do humor, proteção do ritmo biológico e autonomia.",
    whenToSeekHelp: [
      "Oscilações marcantes de energia, necessidade reduzida de sono, aceleração de pensamento ou impulsividade.",
      "Alternância entre períodos de humor elevado/irritável e fases depressivas prolongadas.",
      "Histórico familiar de transtorno bipolar associado a episódios depressivos de difícil manejo.",
    ],
    howCareWorks: [
      "Revisão detalhada da linha do tempo dos episódios de humor e resposta a tratamentos prévios.",
      "Planejamento farmacológico baseado em estabilização segura de curto e longo prazo.",
      "Psicoeducação sobre rotina de sono, sinais precoces de descompensação e acompanhamento regular.",
    ],
    importantBoundaries:
      "Nunca inicie, ajuste ou interrompa medicações estabilizadoras ou antidepressivas sem orientação médica direta.",
  },
] as const;

export function findTreatmentBySlug(slug: string): TreatmentTopic | null {
  return TREATMENTS.find((item) => item.slug === slug) ?? null;
}
