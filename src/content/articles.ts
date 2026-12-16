export type StaticBlockKind = "PARAGRAPH" | "HEADING" | "LIST_ITEM" | "CALLOUT";

export interface StaticArticleBlock {
  position: number;
  kind: StaticBlockKind;
  text: string;
}

export interface StaticArticle {
  slug: string;
  title: string;
  summary: string;
  category: string;
  readingMinutes: number;
  status: "PUBLISHED" | "DRAFT";
  publishedAt: string | null;
  blocks: StaticArticleBlock[];
}

export const SEED_ARTICLES: readonly StaticArticle[] = [
  {
    slug: "como-se-preparar-para-primeira-consulta-psiquiatrica",
    title: "Como se preparar para a primeira consulta psiquiátrica",
    summary:
      "Orientações práticas para organizar sua história clínica, dúvidas principais e medicações em uso antes do primeiro atendimento.",
    category: "Orientação ao paciente",
    readingMinutes: 4,
    status: "PUBLISHED",
    publishedAt: "2026-10-15T12:00:00.000Z",
    blocks: [
      {
        position: 0,
        kind: "PARAGRAPH",
        text: "Buscar avaliação psiquiátrica pela primeira vez costuma despertar dúvidas naturais sobre como será a conversa. O atendimento é um espaço estruturado de escuta, acolhimento e investigação clínica cuidadosa — sem julgamentos.",
      },
      {
        position: 1,
        kind: "HEADING",
        text: "O que vale organizar antes do encontro",
      },
      {
        position: 2,
        kind: "LIST_ITEM",
        text: "Principais sintomas percebidos, há quanto tempo começaram e como impactam rotina, sono e trabalho.",
      },
      {
        position: 3,
        kind: "LIST_ITEM",
        text: "Lista de medicamentos contínuos, tratamentos anteriores e exames recentes já realizados.",
      },
      {
        position: 4,
        kind: "LIST_ITEM",
        text: "Perguntas ou receios que você gostaria de esclarecer durante a consulta.",
      },
      {
        position: 5,
        kind: "CALLOUT",
        text: "Conteúdo informativo sujeito a revisão contínua: informações educativas ajudam na preparação, mas não substituem avaliação médica individual.",
      },
    ],
  },
  {
    slug: "higiene-do-sono-e-saude-mental-no-cotidiano",
    title: "Ritmo biológico, sono e saúde mental no cotidiano",
    summary:
      "Por que a regularidade do sono funciona como pilar de proteção emocional e cognitiva, e quando a insônia merece investigação médica.",
    category: "Qualidade de vida",
    readingMinutes: 5,
    status: "PUBLISHED",
    publishedAt: "2026-10-18T12:00:00.000Z",
    blocks: [
      {
        position: 0,
        kind: "PARAGRAPH",
        text: "Alterações persistentes do sono raramente são apenas um detalhe isolado: elas podem tanto anteceder quanto manter quadros de ansiedade, depressão e desgaste cognitivo.",
      },
      {
        position: 1,
        kind: "HEADING",
        text: "Hábitos que apoiam a regulação do ciclo vigília-sono",
      },
      {
        position: 2,
        kind: "LIST_ITEM",
        text: "Manter horários relativamente estáveis para despertar, inclusive aos fins de semana.",
      },
      {
        position: 3,
        kind: "LIST_ITEM",
        text: "Expor-se à luz natural pela manhã e reduzir estímulos luminosos intensos próximo ao horário de dormir.",
      },
      {
        position: 4,
        kind: "LIST_ITEM",
        text: "Observar o consumo de cafeína e estimulantes a partir do início da tarde.",
      },
      {
        position: 5,
        kind: "CALLOUT",
        text: "Quando a dificuldade para iniciar ou manter o sono persiste por semanas e causa prejuízo diurno, recomenda-se avaliação clínica individualizada.",
      },
    ],
  },
  {
    slug: "acompanhamento-psiquiatrico-continuado-o-que-esperar",
    title: "Acompanhamento psiquiátrico continuado: o que esperar ao longo do cuidado",
    summary:
      "Entenda as etapas de avaliação, ajuste terapêutico, monitoramento de segurança e construção conjunta de autonomia.",
    category: "Cuidado clínico",
    readingMinutes: 4,
    status: "PUBLISHED",
    publishedAt: "2026-10-21T12:00:00.000Z",
    blocks: [
      {
        position: 0,
        kind: "PARAGRAPH",
        text: "Em psiquiatria, decisões seguras apoiam-se no acompanhamento ao longo do tempo. Observar evolução clínica, contexto de vida e tolerabilidade permite ajustes precisos e evita condutas precipitadas.",
      },
      {
        position: 1,
        kind: "HEADING",
        text: "Decisão compartilhada e clareza em cada etapa",
      },
      {
        position: 2,
        kind: "PARAGRAPH",
        text: "Um bom plano terapêutico explica com transparência o objetivo de cada intervenção, o prazo esperado para observar resposta e os sinais que justificam reavaliação.",
      },
      {
        position: 3,
        kind: "CALLOUT",
        text: "Jamais interrompa ou modifique doses de medicamentos prescritos por conta própria; converse sempre com seu médico assistente.",
      },
    ],
  },
  {
    slug: "rascunho-interno-protocolo-editorial",
    title: "Rascunho interno — revisão editorial pendente",
    summary:
      "Item interno em rascunho mantido para validar que conteúdos não publicados jamais aparecem no blog ou na API pública.",
    category: "Interno",
    readingMinutes: 3,
    status: "DRAFT",
    publishedAt: null,
    blocks: [
      {
        position: 0,
        kind: "PARAGRAPH",
        text: "Este bloco está em estado DRAFT e deve permanecer invisível para leitores anônimos e páginas públicas.",
      },
    ],
  },
] as const;
