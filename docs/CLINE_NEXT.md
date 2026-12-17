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

## Registro da sessão atual — 17/12/2026 (Consolidação PRs #6 e #7: Hardening de Estado, Foco em Modais, Rolagem Touch, A11y Slider/Botões e Preservação de Janela Remota)

1. **Correções de estado em diálogos e ações da agenda (PR #6 — `src/components/scheduling/staff-agenda-dialogs.tsx`, `staff-agenda-workspace.tsx`)**:
   - `NewAppointmentDialog`: `useEffect` redefine `patientId`, `serviceCode` e `slotIso` na abertura quando `initialServiceCode`/`initialSlotIso` vêm vazios e removeu `patientId` das dependências do efeito (evitando reversão ao trocar paciente no `<select>`).
   - `NewPatientDialog`: limpa `name`, `email`, `password`, `submitting` e `errorMsg` nas transições de abertura/fechamento.
   - `RescheduleAppointmentDialog`: zera `selectedSlot` sempre que `appointment?.id` muda.
   - `StaffAgendaWorkspace`: `handleQuickBlockSlot` convertido em função assíncrona regular (sem closure obsoleta sobre `handleAddException`), e ações `+ Agendar` (lista/cards de pacientes e `onOpenNewAppointmentForPatient`) limpam `newApptServiceCode`, `newApptSlotIso`, `clickedSlotLabel` e `clickedSlotStartsAt`.
   - `AgendaCalendarView`: botões inline `.agenda-band-block-remove` receberam `aria-label` descritivo (`"Liberar bloqueio de horário"` / `"Remover turno extra de horário"`).

2. **Estabilidade de foco no `PanelDialog` (PR #7 — `src/components/dashboard/panel-dialog.tsx`)**:
   - `onClose` movido para `onCloseRef` atualizado via `useEffect`, removendo `onClose` das dependências do efeito de foco/teclado (`[open]`). Elimina perda/roubo de foco durante re-renderizações periódicas do pai (ex.: ticker de 30s em `StaffAgendaWorkspace`).

3. **Rolagem touch vertical, controle slider por teclado e guarda anti-*PATCH* no-op (PRs #6 e #7 — `src/modules/scheduling/calendar-layout.mjs`, `calendar-layout.d.mts`, `src/components/scheduling/agenda-calendar-view.tsx`, `src/app/globals.css`)**:
   - Criado `computeSteppedExceptionBounds` para ajuste incremental seguro de duração de exceções (`changed` booleano + limites configuráveis).
   - Em `.agenda-day-lane`, interações com `e.pointerType === "touch"` não capturam ponteiro nem acionam seleção por arraste ao rolar a grade; toques curtos sem deslocamento continuam abrindo agendamento no slot, mantendo `drag-to-create` completo em mouse/caneta.
   - Alça `.agenda-band-resize-handle` passou a expor `role="slider"`, `tabIndex={0}`, `aria-orientation="vertical"`, `aria-valuetext` e ajuste por setas (`ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight`), com foco visível via token em `src/app/globals.css` (zero hex literal).
   - Soltura (`executeLaneDrop`) e fim de redimensionamento (`onEndResize`) verificam alteração efetiva de timestamp (`unchanged`, null-safe) antes de chamar `onUpdateException`.

4. **Acessibilidade por teclado/toque e consistência de janela remota (PR #7 — `src/components/scheduling/staff-agenda-workspace.tsx`, `src/components/scheduling/staff-availability-tab.tsx`)**:
   - `StaffAvailabilityTab` passou a oferecer botões `-30 min` e `+30 min` (`onUpdateException`) tanto na tabela desktop quanto nos cards mobile.
   - Adicionados botões focáveis `Detalhes` (consultas, incluindo mobile para todos os status) e `Ficha` (solicitações e pacientes) em desktop e mobile.
   - `handleAddException` memoizado com `useCallback` e `activeRemoteRangeRef` preservando/ressincronizando a janela remota navegada (`?from=&to=`) após `router.refresh()`.

5. **Contexto consolidado (mantido para continuidade)**:
   - Produção (`https://drdouglasvaz.vercel.app`) verificada anteriormente em leitura: `/api/health` `200`, `/api/auth/get-session` `200`, `/primeiro-acesso` encerrado com conta titular única ativada; `/sobre` e `/privacidade` com `"Pós Graduado em Psiquiatria"` dinâmico; resta ao titular preencher `/painel/administracao/configuracoes` (CRM/RQE, canais e e-mail LGPD **D1**).
   - Agenda Gráfica base (`Semana`/`Dia`/`Mês`, `TimeGrid`, drag-and-drop avançado, `PATCH /api/medico/availability/[id]`) e Roadmap Clínico Fase 6 (`docs/ROADMAP_CLINICAL.md`, Fases 6A–6F com *Gates* G1–G4) vigentes; escopo clínico permanece bloqueado até o fechamento dos Gates.

---

## Próxima tarefa — Validação Online Completa das Melhorias + Fechamento dos Gates G1–G4 (`docs/ROADMAP_CLINICAL.md`)

1. **Executar suíte completa em ambiente com dependências e Postgres (`E2E_CONFIRM=E2E`)**:
   - Rodar `npm ci`, `npm test`, `npm run typecheck`, `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` e `npm run e2e:frontend` (desktop e mobile no Playwright para resets de diálogos, `PanelDialog`, rolagem touch na grade, slider por setas e botões `-30 min`/`+30 min` / `Detalhes` / `Ficha`).
2. **Fechamento dos Gates G1–G4 antes de abrir tabelas de saúde (`docs/ROADMAP_CLINICAL.md` §2)**:
   - Preencher em Produção (`/painel/administracao/configuracoes`) os dados institucionais confirmados pelo Dr. Douglas Vaz e o e-mail oficial LGPD (**D1**);
   - Obter aprovação formal para a política **D7** (retenção de 5 anos para `AppointmentRequest` decididas em `docs/PRIVACY.md` e `docs/DECISIONS.md`);
   - Definir junto ao responsável a modalidade de assinatura ICP-Brasil para a Fase 6B (integração embarcada Memed vs. PDF/A próprio + certificado ICP-Brasil em nuvem Vidaas/BirdID), o provedor de storage privado (Fase 6C) e o reforço de autenticação clínica (Passkey/WebAuthn ou reautenticação curta — Gate G4).
3. **Implementação da Onda 1 do Roadmap Clínico (somente após autorização explícita dos Gates G1–G4)**:
   - Construir a fundação de criptografia de envelope (`AES-256-GCM`) + storage privado autenticado (6C base) e iniciar o **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, integrado ao `AppointmentInspectDrawer` da Agenda Gráfica, mantendo `implemented: true` apenas após cobertura completa de testes unitários, RBAC negativo e Playwright).
