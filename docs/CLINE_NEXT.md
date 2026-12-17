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

## Registro da sessão atual — 17/12/2026 (Merge PRs #6/#7 + Auditoria Completa Desktop/Mobile: CSS Tokens, Swipe Guard, Focus Encadeado, Race Remoto e E2E)

1. **Consolidação inicial na `main`**:
   - PR `#6` mesclado na `main` (`--merge --delete-branch`); conflitos entre PR `#6` e PR `#7` (`fix/scheduling-a11y-touch-focus`) resolvidos, validados em `55/55` unitários *pure Node* e check `Vercel` `SUCCESS`, e PR `#7` mesclado na `main` (fila de PRs abertos zerada antes da auditoria local).

2. **Tokens CSS, camada visual e layout mobile (`src/app/globals.css`, `tests/design-tokens.test.mjs`)**:
   - Corrigido o token inexistente `var(--brand-sky)` para `var(--brand-light)` em `.agenda-band-resize-handle:focus-visible`.
   - Novo teste em `tests/design-tokens.test.mjs` garante que todos os `var(--*)` de `src/app/globals.css` sejam definidos em `src/styles/tokens.css`, `src/app/globals.css` ou `--font-dm-sans`/`--font-gantari`.
   - Centralizado texto de `.app-bottom-nav-action`; adicionado truncamento em `.agenda-band-block-label` e `.agenda-band-extra-label`; ajustado `z-index` entre `.agenda-band-block-remove` (`2`) e `.agenda-band-resize-handle` (`1`).

3. **Gestos mobile e estabilidade de foco encadeado (`src/components/dashboard/panel-tabs.tsx`, `panel-dialog.tsx`)**:
   - `PanelTabs.handleTouchEnd` ignora swipe iniciado em `.agenda-timegrid-scroll`, `.agenda-calendar-card`, `.data-table-scroll`, `.slot-day-strip` e `[data-no-tab-swipe='true']`.
   - `PanelDialog` só executa `restoreEl.focus()` dentro de `requestAnimationFrame` quando `!document.querySelector('[role="dialog"]') && restoreEl.isConnected`, evitando perda de foco ao fechar drawer abrindo um diálogo em sequência.

4. **Calendário, diálogos, race remoto e acessibilidade (`src/components/scheduling/agenda-calendar-view.tsx`, `staff-agenda-dialogs.tsx`, `staff-agenda-workspace.tsx`)**:
   - `CalendarBackgroundBand` ignora `onPointerMove` sem arraste (`resizingActiveRef`); `.agenda-day-lane` `onPointerUp` aplica checagem `movedTouch` antes de abrir agendamento em toque; busca do dock recebeu `minWidth: "min(220px, 100%)"`; `.agenda-month-mobile-detail` exibe resumo de consultas e solicitações do dia selecionado.
   - `NewAppointmentDialog` usa `prevSyncKeyRef` para não descartar alterações do usuário quando `patients`/`services` atualizam em segundo plano; `ConfirmStaffActionDialog` mantém `<PanelDialog open={Boolean(pending)}>` montado com fallbacks seguros.
   - `StaffAgendaWorkspace` adiciona `remoteFetchSeqRef` e `remoteWorkspaceRef` (evitando sobrescrita por respostas fora de ordem e estabilizando `handleVisibleRangeChange`), limpa estados residuais em `initialQuery?.acao === "nova-consulta"`, limpa `inspectPatientId` ao abrir `Detalhes` e acrescenta `aria-label` descritivo em `Detalhes` e `Ficha` no desktop e mobile.

5. **Testes e validação no ambiente atual (VM offline sem `node_modules`)**:
   - Adicionadas asserções estáticas em `tests/agenda-contracts.test.mjs` e `tests/panel-access.test.mjs` e novo teste E2E completo em `tests/e2e/scheduling-and-portal.spec.ts`.
   - **Unitários *pure Node* (11 arquivos)**: **56/56 passaram** (`fail 0`).
   - **`npm test`**: **56 passaram / 2 falharam** (`tests/privacy-and-retention.test.mjs` e `tests/security-contracts.test.mjs` bloqueados por `@prisma/client` ausente na VM offline).
   - **`npm run services:check` e `npm run auth:check -- --report-only`**: **exit 0**.
   - **`node --check src/modules/scheduling/calendar-layout.mjs`**: **exit 0**; `prettier --check` sem erros de sintaxe nos 10 arquivos alterados.
   - **`typecheck`, `build:next` e Playwright (`npm run e2e:frontend`)**: não executáveis na VM offline; build completo validado via check `Vercel` no PR antes do merge.

6. **Contexto consolidado (mantido para continuidade)**:
   - Produção (`https://drdouglasvaz.vercel.app`) configurada com `/primeiro-acesso` encerrado e conta titular única ativada; resta ao Dr. Douglas Vaz preencher `/painel/administracao/configuracoes` (CRM/RQE, canais e e-mail LGPD **D1**).
   - Escopo clínico Fase 6 (`docs/ROADMAP_CLINICAL.md`, Fases 6A–6F com *Gates* G1–G4) permanece bloqueado até fechamento formal dos Gates.

---

## Próxima tarefa — Validação Online Pós-Merge + Fechamento dos Gates G1–G4 (`docs/ROADMAP_CLINICAL.md`)

1. **Executar suíte completa em ambiente online com dependências e Postgres (`E2E_CONFIRM=E2E`)**:
   - Rodar `npm ci`, `npm test`, `npm run typecheck`, `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` e `npm run e2e:frontend` (validando desktop e mobile no Playwright para `tests/e2e/scheduling-and-portal.spec.ts`, incluindo foco drawer -> modal, swipe guards, `NewAppointmentDialog` sync, slider `ArrowDown`, `-30 min`/`+30 min` e `Detalhes`/`Ficha`).
2. **Fechamento dos Gates G1–G4 antes de abrir tabelas de saúde (`docs/ROADMAP_CLINICAL.md` §2)**:
   - Preencher em Produção (`/painel/administracao/configuracoes`) os dados institucionais confirmados pelo Dr. Douglas Vaz e o e-mail oficial LGPD (**D1**);
   - Obter aprovação formal para a política **D7** (retenção de 5 anos para `AppointmentRequest` decididas em `docs/PRIVACY.md` e `docs/DECISIONS.md`);
   - Definir junto ao responsável a modalidade de assinatura ICP-Brasil para a Fase 6B (integração embarcada Memed vs. PDF/A próprio + certificado ICP-Brasil em nuvem Vidaas/BirdID), o provedor de storage privado (Fase 6C) e o reforço de autenticação clínica (Passkey/WebAuthn ou reautenticação curta — Gate G4).
3. **Implementação da Onda 1 do Roadmap Clínico (somente após autorização explícita dos Gates G1–G4)**:
   - Construir a fundação de criptografia de envelope (`AES-256-GCM`) + storage privado autenticado (6C base) e iniciar o **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, integrado ao `AppointmentInspectDrawer` da Agenda Gráfica, mantendo `implemented: true` apenas após cobertura completa de testes unitários, RBAC negativo e Playwright).
