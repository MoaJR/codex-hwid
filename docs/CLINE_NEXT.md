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

## Registro da sessão atual — 17/12/2026 (Hardening de Estado da Agenda Gráfica, Guardas *No-op* de Exceções, A11y e Testes de Contrato — 53/53 Pure-Node Unit Pass; Bloqueio Offline para `npm ci`/TS/Playwright nesta VM)

1. **Correções de estado e UX nos diálogos e ações da agenda (`src/components/scheduling/staff-agenda-dialogs.tsx`, `src/components/scheduling/staff-agenda-workspace.tsx`)**:
   - `NewAppointmentDialog`: `useEffect` passa a redefinir `patientId`, `serviceCode` e `slotIso` de forma limpa na abertura quando `initialServiceCode`/`initialSlotIso` vêm vazios, e removeu `patientId` das dependências do efeito (corrigindo o bug em que trocar o paciente no `<select>` revertia para `initialPatientId`).
   - `NewPatientDialog`: limpa `name`, `email`, `password`, `submitting` e `errorMsg` nas transições de abertura/fechamento.
   - `RescheduleAppointmentDialog`: zera `selectedSlot` sempre que `appointment?.id` muda, evitando reuso acidental do slot selecionado em consulta anterior.
   - `StaffAgendaWorkspace`: converteu `handleQuickBlockSlot` para função assíncrona sem closure obsoleta (`useCallback(..., [])`) sobre `handleAddException`, e limpou `newApptServiceCode`, `newApptSlotIso`, `clickedSlotLabel` e `clickedSlotStartsAt` nos acionadores `+ Agendar` (lista/cards de pacientes e `onOpenNewAppointmentForPatient` no drawer).

2. **Guardas de rede e acessibilidade na grade (`src/components/scheduling/agenda-calendar-view.tsx`)**:
   - `executeLaneDrop` e `onEndResize` passam a ignorar solturas/redimensionamentos *no-op* de exceções (`startsAt` e `endsAt` inalterados, com checagem *null-safe* de `rawEx`), evitando requisições redundantes `PATCH /api/medico/availability/[id]`, consumo de `ApiRateLimit` e auditorias desnecessárias.
   - Botões inline `.agenda-band-block-remove` receberam `aria-label` explícito (`"Liberar bloqueio de horário"` / `"Remover turno extra de horário"`).

3. **Cobertura de testes de contrato (`tests/agenda-contracts.test.mjs`)**:
   - Adicionados 3 testes puros Node verificando os resets dos três diálogos, remoção da closure obsoleta de `handleQuickBlockSlot`, limpeza do estado de slot clicado nas ações de paciente, segurança de `rawEx` nulo, guarda *no-op* em ambos os fluxos de exceção e `aria-label` nos botões de bloqueio/abertura extra.

4. **Contexto consolidado (sessão anterior de 17/12/2026 e produção, mantido)**:
   - Agenda Gráfica Interativa Avançada com Drag-and-Drop (`src/modules/scheduling/calendar-layout.mjs`, `PATCH /api/medico/availability/[id]`, dock de pacientes, alternância 5d/7d, passo `15m/30m/60m`, barra de ocupação, `Semana`/`Dia`/`Mês`, janela navegável `?from=&to=` até 93 dias) e Roadmap Clínico Fase 6 (`docs/ROADMAP_CLINICAL.md`, Fases 6A–6F com *Gates* G1–G4) permanecem vigentes; escopo clínico continua estritamente bloqueado até o fechamento dos *Gates*.
   - Produção (`https://drdouglasvaz.vercel.app`) verificada em sessão anterior (somente leitura): `/primeiro-acesso` encerrado com conta titular única ativada; `/sobre` e `/privacidade` com `"Pós Graduado em Psiquiatria"` dinâmico; resta ao titular preencher `/painel/administracao/configuracoes` (CRM/RQE, canais e e-mail LGPD **D1**).

5. **Checks validados em 17/12/2026 (fatos observados nesta VM)**:
   - `node --test` nos 11 arquivos de teste puros Node (`tests/agenda-contracts.test.mjs`, `calendar-layout`, `design-tokens`, `dev-live-reload`, `editorial-workflow`, `institutional-settings`, `panel-access`, `publication`, `role-matrix`, `scheduling-engine`, `web-provisioning`): **53/53 aprovados (`fail 0`)**, incluindo verificação de tokens visuais (`tokens.css` oficial, zero hex em `globals.css`, classes CSS e suporte `320px`).
   - `prettier --check` nos 3 arquivos `.tsx` editados: parsing sintático válido sem erros JSX/TSX.
   - `npm run services:check` e `npm run auth:check -- --report-only`: executados (`AUTH_ENABLED=false`, `DATABASE_URL` ausente).
   - **Limitações de ambiente não validadas nesta VM**: `registry.npmjs.org` inacessível (`EAI_AGAIN`), portanto `npm ci`, `tests/privacy-and-retention.test.mjs` e `tests/security-contracts.test.mjs` (`ERR_MODULE_NOT_FOUND: @prisma/client`, resultando em `53 pass / 2 fail` no `npm test` geral), `npm run typecheck`, `npm run build:next`, PostgreSQL local (`db:inspect:schema`/`scheduling:check`/`privacy:check`) e `npm run e2e:frontend` (Playwright desktop/mobile) **não puderam ser executados aqui** e devem rodar antes da liberação final.

---

## Próxima tarefa — Validação completa em ambiente online (`typecheck`/`build`/Playwright) e Fechamento dos Gates G1–G4 (`docs/ROADMAP_CLINICAL.md`)

1. **Validação obrigatória das alterações recentes em ambiente com npm registry + PostgreSQL 17 local**:
   - Executar `npm ci`, `npm test`, `npm run typecheck`, `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` (restaurando `tsconfig.json` se alterado) e a suíte Playwright em `desktop-chromium` e `mobile-chromium` (`E2E_CONFIRM=E2E npm run e2e:frontend`) para confirmar visualmente em `1280px`/`768px`/`375px`/`320px` e adicionar testes E2E interativos dos fluxos de reset de diálogo, `handleQuickBlockSlot` e soltura *no-op* de exceções em `tests/e2e/scheduling-and-portal.spec.ts`.
2. **Fechamento dos Gates G1–G4 antes de abrir tabelas de saúde (`docs/ROADMAP_CLINICAL.md` §2)**:
   - Preencher em Produção (`/painel/administracao/configuracoes`) os dados institucionais confirmados pelo Dr. Douglas Vaz e o e-mail oficial LGPD (**D1**);
   - Obter aprovação formal para a política **D7** (retenção de 5 anos para `AppointmentRequest` decididas em `docs/PRIVACY.md` e `docs/DECISIONS.md`);
   - Definir junto ao responsável a modalidade de assinatura ICP-Brasil para a Fase 6B (integração embarcada Memed vs. PDF/A próprio + certificado ICP-Brasil em nuvem Vidaas/BirdID), o provedor de storage privado (Fase 6C) e o reforço de autenticação clínica (Passkey/WebAuthn ou reautenticação curta — Gate G4).
3. **Implementação da Onda 1 do Roadmap Clínico (somente após autorização explícita dos Gates G1–G4)**:
   - Construir a fundação de criptografia de envelope (`AES-256-GCM`) + storage privado autenticado (6C base) e iniciar o **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, integrado ao `AppointmentInspectDrawer` da Agenda Gráfica, mantendo `implemented: true` apenas após cobertura completa de testes unitários, RBAC negativo e Playwright).
