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

## Registro da sessão atual — 17/12/2026 (Agenda Interativa Avançada com Drag-and-Drop Completo, `PATCH /api/medico/availability/[id]`, Dock de Pacientes e Hardening de Fixtures — 60/60 Unit + 38/38 Playwright + 27/27 Scheduling E2E)

1. **Novas funções puras de geometria e validação (`src/modules/scheduling/calendar-layout.mjs`, `calendar-layout.d.mts`, `tests/calendar-layout.test.mjs`)**:
   - `validateDropSlot` (reaproveita `isSlotAvailableForBooking` no cliente com rótulos por motivo: `Horário já decorrido`, `Fora do expediente`, `Período bloqueado`, `Conflito com consulta/preparo`), `computeDraggedRange` (normaliza arraste para cima/baixo com encaixe no passo escolhido), `computeResizedExceptionRange` (redimensionamento mantendo o início fixo), `computeDayOccupancy` (minutos abertos, agendados e `%` de ocupação diária) e `findNextAvailableSlot` (localiza a próxima vaga livre no catálogo).

2. **Backend seguro para mover/redimensionar exceções (`src/modules/scheduling/schemas.ts`, `scheduling-store.ts`, `src/app/api/medico/availability/[id]/route.ts`)**:
   - `UpdateAvailabilityExceptionSchema` (Zod `.strict()`, `endsAt > startsAt`, duração máxima de 24h), `updateAvailabilityException` com `ROLES.DOCTOR` exclusivo (negado a `SECRETARY`/`PATIENT`), `pg_advisory_xact_lock` por médico e `AuditEvent(AVAILABILITY_EXCEPTION_UPDATED)` sem PII; rota `PATCH /api/medico/availability/[id]` com `validateCanonicalOrigin`, `readBoundedJson(4096)`, rate limit `scheduling:mutate` e status estáveis (`400/401/403/404/429`).

3. **Cinco fluxos de *drag-and-drop* e produtividade na grade (`src/components/scheduling/agenda-calendar-view.tsx`, `staff-agenda-workspace.tsx`, `staff-agenda-dialogs.tsx`, `staff-appointment-drawer.tsx`, `src/app/globals.css`)**:
   - **Drag-and-drop semântico de consultas e solicitações**: prévia ao vivo verde (`✓ horário livre`) ou vermelha (`✕ motivo do conflito`) com bloqueio de soltura inválida e feedback textual acessível; consultas continuam exigindo confirmação + versão otimista antes do `PATCH`.
   - **Drag-to-create por ponteiro (mouse/toque)**: seleção vertical em área livre (`Semana`/`Dia`) abre `SlotRangeActionDialog` para `+ Agendar consulta`, `Bloquear período` ou `Abrir turno extra` no intervalo exato arrastado.
   - **Drag-to-move e drag-to-resize de `BLOCK` e `EXTRA_OPENING`**: faixas ganham arraste e alça inferior de redimensionamento persistindo via `PATCH /api/medico/availability/[id]` (exclusivo `DOCTOR`), com opção de remover/liberar inline.
   - **Dock `Arrastar paciente`**: chips de pacientes pesquisáveis e arrastáveis direto para horários livres da grade (ou clique para agendar na próxima vaga/padrão).
   - **Produtividade e acessibilidade**: alternância `5 dias (Seg–Sex)` ↔ `7 dias (Seg–Dom)`, seletor de passo `15m/30m/60m`, filtros de camadas `Canceladas` e `Bloqueios`, barra de ocupação por dia, botão `Próxima vaga` com rolagem e destaque temporário, auto-scroll inicial para o início do expediente, e deslocamento rápido por teclado no `AppointmentInspectDrawer` (`-30 min`, `+30 min`, `+1 dia`). Zero cores hexadecimais literais em `globals.css`.

4. **Correções de robustez descobertas no aceite**:
   - `getPatientPortalSchedulingView` separou `upcomingRows` (`CONFIRMED` futuras) e `historyRows` (`status != CONFIRMED` ou `startsAt < now`, `orderBy updatedAt desc`, `take: 100`, `slice(0, 80)`), garantindo que desfechos recém-registrados nunca sejam ocultados em pacientes com histórico extenso.
   - `POST /api/setup/owner` responde `409 SETUP_ALREADY_COMPLETED` (quando já há usuário) antes de consumir a cota de rate limit.
   - Fixtures locais (`tests/e2e/scheduling-and-portal.spec.ts` e `scripts/e2e-scheduling.mjs`) passaram a buscar janelas livres em passo mais granular (75 min / 45 min em até 13 dias), sem afrouxar limites do servidor; o teste Playwright limpa exceções residuais no banco local e aguarda a janela de `ApiRateLimit`.
   - Servidor local `next dev` reiniciado com `npm run dev` em background (`/tmp/codex-hwid-dev.pid`, log `/tmp/codex-hwid-dev.log`) para descartar cache obsoleto do Turbopack em `scheduling-store.ts`.

5. **Contexto consolidado (sessão anterior de 17/12/2026, mantido)**:
   - Produção (`https://drdouglasvaz.vercel.app`) verificada somente leitura: `/api/health` `200`, `/api/auth/get-session` `200`, `/primeiro-acesso` encerrado com conta titular única já ativada; `/sobre` e `/privacidade` com `"Pós Graduado em Psiquiatria"` dinâmico; resta ao titular preencher `/painel/administracao/configuracoes` (CRM/RQE, canais e e-mail LGPD **D1**).
   - Agenda Gráfica base (`Semana`/`Dia`/`Mês`, `TimeGrid`, janela navegável `?from=&to=` até 93 dias) e Roadmap Clínico Fase 6 (`docs/ROADMAP_CLINICAL.md`, Fases 6A–6F com *Gates* G1–G4) permanecem vigentes.

6. **Checks validados em 17/12/2026**:
   - `npm test`: **60/60** testes unitários aprovados (`tests/calendar-layout.test.mjs` com 9 testes, incluindo `validateDropSlot`, `computeDraggedRange`, `computeResizedExceptionRange`, `computeDayOccupancy`, `findNextAvailableSlot` e guarda do `PATCH /api/medico/availability/[id]`).
   - `npm run typecheck`: saída `0`.
   - `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`: compilado sem erros nem avisos (`tsconfig.json` restaurado após o build).
   - `npm run db:inspect:schema` (**20/20** tabelas), `npm run scheduling:check` (`ready`), `npm run privacy:check` (`ready`, `auditFreeOfEmailMarkers: true`) e `npm run e2e:scheduling -- --confirm E2E` (**27/27** checks `true`, `failedChecks: []`).
   - `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npm run e2e:frontend`: **38/38** testes Playwright aprovados em `desktop-chromium` e `mobile-chromium` (drag-to-create e drag-to-resize reais via mouse, alternância 5d/7d, passo 15m/30m, dock de pacientes, RBAC `403` do `SECRETARY` no PATCH e zero overflow em `320px`/`768px`/`1280px`).

---

## Próxima tarefa — Fechamento dos Gates G1–G4 e Início da Onda 1 Clínica (`docs/ROADMAP_CLINICAL.md`)

1. **Fechamento dos Gates G1–G4 antes de abrir tabelas de saúde (`docs/ROADMAP_CLINICAL.md` §2)**:
   - Preencher em Produção (`/painel/administracao/configuracoes`) os dados institucionais confirmados pelo Dr. Douglas Vaz e o e-mail oficial LGPD (**D1**);
   - Obter aprovação formal para a política **D7** (retenção de 5 anos para `AppointmentRequest` decididas em `docs/PRIVACY.md` e `docs/DECISIONS.md`);
   - Definir junto ao responsável a modalidade de assinatura ICP-Brasil para a Fase 6B (integração embarcada Memed vs. PDF/A próprio + certificado ICP-Brasil em nuvem Vidaas/BirdID), o provedor de storage privado (Fase 6C) e o reforço de autenticação clínica (Passkey/WebAuthn ou reautenticação curta — Gate G4).
2. **Implementação da Onda 1 do Roadmap Clínico (após autorização explícita dos Gates)**:
   - Construir a fundação de criptografia de envelope (`AES-256-GCM`) + storage privado autenticado (6C base) e iniciar o **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, integrado ao `AppointmentInspectDrawer` da Agenda Gráfica, mantendo `implemented: true` apenas após cobertura completa de testes unitários, RBAC negativo e Playwright).
