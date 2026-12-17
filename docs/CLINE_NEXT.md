# CLINE_NEXT — continuidade de execução

**Este é o arquivo de handoff obrigatório entre chats.** Ele é vivo e deve ser atualizado no fim de cada tarefa.

## Instrução de entrada
1. Leia este arquivo inteiro antes de iniciar.
2. Leia `.clinerules/CLINE_START.md` e as regras específicas em `.clinerules/`.
3. Leia `docs/PRODUCT_BASELINE.md`, `docs/VISUAL_IDENTITY.md`, `docs/UX_NAVIGATION.md`, `docs/PROGRESS.md` e os documentos diretamente relacionados à tarefa.
4. Inspecione o código e os testes atuais. Não presuma que a documentação descreve perfeitamente o estado implementado.
5. Continue do item **Próxima tarefa** abaixo. Se estiver vazio ou obsoleto, faça uma avaliação breve do estado e escolha o próximo passo de maior valor, sem ficar parado pedindo um plano genérico.

## Autonomia
Você tem autonomia para investigar, planejar, implementar, refatorar, criar/editar arquivos, corrigir bugs, melhorar UX/UI, acessibilidade, responsividade, testes e documentação necessários ao objetivo. Não trate este documento como uma lista de proibições de produto. Se uma solução melhor exigir mudar a abordagem, explique e execute localmente quando seguro.

## Regra obrigatória de encerramento
Ao terminar qualquer tarefa:
1. Atualize o registro da sessão atual com fatos, não intenções.
2. Atualize **Próxima tarefa** com o próximo passo mais útil e específico.
3. Atualize `docs/PROGRESS.md` e demais documentos impactados.
4. Verifique que este arquivo continua sendo a primeira leitura do próximo chat.
5. Não marque como concluído o que não foi validado. Se a tarefa ficou incompleta, registre exatamente onde parou e como retomar.

Não apague o histórico útil deste arquivo: substitua apenas o registro da sessão atual e a próxima tarefa; mantenha decisões e contexto necessários para continuidade.

---

## Registro da sessão atual — 17/12/2026 (Agenda Gráfica e Interativa `Semana`/`Dia`/`Mês`, Verificação Pós-Deploy de Produção e Roadmap Clínico Fase 6 — 58/58 Unit + 38/38 Playwright + 27/27 Scheduling E2E)

1. **Verificação somente leitura de Produção (`https://drdouglasvaz.vercel.app`) concluída**:
   - `/api/health` (`200 OK`), `/api/auth/get-session` (`200 OK`, autenticação operacional), `/login` ativo e `/primeiro-acesso` encerrado (`"Ativação inicial já concluída"` — conta titular única já ativada em Produção).
   - `/sobre` e `/privacidade` respondendo `200 OK` com titulação dinâmica (`"Pós Graduado em Psiquiatria"`), aguardando apenas o preenchimento institucional pelo titular em `/painel/administracao/configuracoes` (CRM/RQE, biografia, canais e e-mail oficial LGPD **D1**).

2. **Agenda Gráfica e Interativa implementada em `/painel/agenda` (`src/modules/scheduling/calendar-layout.mjs`, `calendar-layout.d.mts`, `src/components/scheduling/agenda-calendar-view.tsx`, `staff-agenda-workspace.tsx`, `staff-agenda-dialogs.tsx`, `schemas.ts`, `scheduling-store.ts`, `/api/medico/agenda`, `globals.css`)**:
   - **Visões `Semana`, `Dia` e `Mês`** em `America/Sao_Paulo` (com adaptação automática para `Dia` + faixa rápida de 7 dias em viewports `< 760px`), navegação `Anterior` / `Hoje` / `Próximo` e busca sob demanda de períodos distantes via `GET /api/medico/agenda?from=YYYY-MM-DD&to=YYYY-MM-DD` (validada por `AgendaWindowQuerySchema`, limite máximo de 93 dias).
   - **Camadas visuais e interações diretas**: faixas de expediente aberto (`AvailabilityRule` / `EXTRA_OPENING`), bloqueios hachurados (`BLOCK` com liberação inline para `DOCTOR`), linha indicadora do horário atual ("Agora"), blocos proporcionais à duração com raias paralelas automáticas e cauda de buffer pós-consulta, solicitações pendentes (`PENDING`) diretamente na grade com decisão rápida (`RequestQuickInspectDialog`), clique em slot livre para agendar já pré-posicionado (com atalho `"Bloquear 1h neste horário"` para `DOCTOR`) e *drag-and-drop* para reagendar consultas confirmadas mediante diálogo de confirmação + versão otimista (mantendo alternativa completa por teclado e `DataTable` sincronizada logo abaixo).
   - Zero cores hexadecimais avulsas em `src/app/globals.css` e zero dependências externas pesadas adicionadas.

3. **Análise completa de novos serviços clínicos e operacionais documentada (`docs/ROADMAP_CLINICAL.md`) e referenciada nos docs canônicos**:
   - Detalhadas as Fases **6A** (Prontuário Eletrônico Psiquiátrico imutável com Exame do Estado Mental, adendos CFM 1.821/2007 e criptografia de envelope AES-256-GCM), **6B** (Receituário Digital simples e controle especial Portaria 344/98, atestados e exames com assinatura qualificada ICP-Brasil / Memed conforme Lei 14.063/2020), **6C** (Cofre privado de documentos e upload seguro de exames), **6D** (Telemedicina integrada às consultas `ONLINE` + TCLE CFM 2.314/2022), **6E** (Lembretes operacionais sem PII clínico e recados seguros) e **6F** (Escalas psiquiátricas longitudinais PHQ-9/GAD-7/ASRS-18/MDQ sob prescrição médica e recibos particulares / Receita Saúde), governadas pelos *Gates* **G1–G4** e mantendo isolamento estrito `ROLES.DOCTOR` (sem acesso clínico para `SECRETARY` ou `ADMIN` isolado).

4. **Checks validados em 17/12/2026**:
   - `npm test`: **58/58** testes unitários aprovados (`tests/calendar-layout.test.mjs` incluso).
   - `npm run typecheck`: saída `0`.
   - `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`: compilado sem erros nem avisos.
   - `npm run db:inspect:schema` (**20/20** tabelas), `npm run scheduling:check` (`ready`), `npm run privacy:check` (`ready`, `auditFreeOfEmailMarkers: true`) e `npm run e2e:scheduling -- --confirm E2E` (**27/27** checks `true`, `failedChecks: []`).
   - `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npm run e2e:frontend`: **38/38** testes Playwright aprovados em `desktop-chromium` e `mobile-chromium` (zero overflow de `320px` a `1280px`).

---

## Próxima tarefa — Fechamento dos Gates G1–G4 e Início da Onda 1 Clínica (`docs/ROADMAP_CLINICAL.md`)

1. **Fechamento dos Gates G1–G4 antes de abrir tabelas de saúde (`docs/ROADMAP_CLINICAL.md` §2)**:
   - Preencher em Produção (`/painel/administracao/configuracoes`) os dados institucionais confirmados pelo Dr. Douglas Vaz e o e-mail oficial LGPD (**D1**);
   - Obter aprovação formal para a política **D7** (retenção de 5 anos para `AppointmentRequest` decididas em `docs/PRIVACY.md` e `docs/DECISIONS.md`);
   - Definir junto ao responsável a modalidade de assinatura ICP-Brasil para a Fase 6B (integração embarcada Memed vs. PDF/A próprio + certificado ICP-Brasil em nuvem Vidaas/BirdID), o provedor de storage privado (Fase 6C) e o reforço de autenticação clínica (Passkey/WebAuthn ou reautenticação curta — Gate G4).
2. **Implementação da Onda 1 do Roadmap Clínico (após autorização explícita dos Gates)**:
   - Construir a fundação de criptografia de envelope (`AES-256-GCM`) + storage privado autenticado (6C base) e iniciar o **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, integrado ao `AppointmentInspectDrawer` da Agenda Gráfica, mantendo `implemented: true` apenas após cobertura completa de testes unitários, RBAC negativo e Playwright).
