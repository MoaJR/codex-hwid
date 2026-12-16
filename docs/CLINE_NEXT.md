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

## Registro da sessão atual — 16/12/2026 (Marco 6 implementado: Desfecho Operacional de Consultas `COMPLETED` / `NO_SHOW`, Proteção contra Cancelamento Pós-Desfecho e Histórico do Paciente)

1. **Entregas consolidadas (Marcos 1 a 6)**:
   - **Marcos 1 a 5 (`1ac1369`, `490e189`, `1403365`, `911472d`, `32b0c20`, `2109f9e`)**: fundação com tokens oficiais, `DM Sans` + `Gantari`, site público/blog, Better Auth/RBAC, shells responsivas (`Painel profissional` e `Portal do paciente`), CMS editorial, agenda 5A/5B com GiST, governança LGPD (`privacy:check`, `retention:apply`, `local:bootstrap`), ativação inicial web (`/primeiro-acesso`) e cadastro web de secretaria/pacientes.
   - **Marco 6 (nesta sessão)**:
     - Migration aditiva `prisma/migrations/20261216180000_add_appointment_outcome_events/migration.sql` + `prisma/schema.prisma`: adiciona `COMPLETED` e `NO_SHOW` ao enum `AppointmentEventKind` sem alterar migrations anteriores ou constraints GiST (`status <> 'CANCELLED'`). `scripts/inspect-schema.mjs` agora confere também os 5 valores de `AppointmentEventKind` e `scripts/check-scheduling.mjs` reporta `appointmentsCompleted` e `appointmentsNoShow`.
     - Domínio puro `src/modules/scheduling/outcomes.mjs` (+ `.d.mts`) e `RecordAppointmentOutcomeSchema` (`src/modules/scheduling/schemas.ts`): política pura `evaluateAppointmentOutcomeTransition` (exige `DOCTOR` ou `SECRETARY`, `status === CONFIRMED`, `startsAt <= now`, `version` otimista e alvo `COMPLETED` | `NO_SHOW`), `canRecordAppointmentOutcome`, `summarizeAppointmentStatuses`, `filterStaffAppointments` e mapas de rótulo/badge para equipe e paciente.
     - Store transacional e APIs: `recordStaffAppointmentOutcome` em `src/modules/scheduling/scheduling-store.ts` com `pg_advisory_xact_lock`, `AppointmentEvent` e `AuditEvent` atômicos, mais `POST /api/medico/appointments/[id]/outcome` (`src/app/api/medico/appointments/[id]/outcome/route.ts`). `cancelStaffAppointment` e `POST /api/medico/appointments/[id]/cancel` passam a bloquear (`409 CANNOT_CANCEL`) cancelamento de consultas já finalizadas em `COMPLETED` ou `NO_SHOW`.
     - Interface e correções pontuais: `getStaffSchedulingWorkspace` amplia janela passada para `-7` dias e envia `canRecordOutcome` determinístico; `StaffAgendaWorkspace` (`src/components/scheduling/staff-agenda-workspace.tsx`) adiciona filtro pelos 4 estados (`Confirmadas`, `Concluídas`, `Não compareceu`, `Canceladas`), badges específicos e confirmação inline para `Marcar concluída` / `Não compareceu`; `PatientPortalWorkspace` (`src/components/scheduling/patient-portal-workspace.tsx`) exibe todos os estados no histórico recente; corrigidos os banners `alert-banner` sem estilo CSS para `context-notice` em `src/components/admin/secretary-access-panel.tsx` e `src/components/auth/initial-setup-form.tsx`.
     - Testes adicionados/atualizados: `tests/scheduling-outcome.test.mjs`, `scripts/e2e-scheduling.mjs` e `tests/e2e/scheduling-and-portal.spec.ts`.

2. **Checks executados e limitações observadas em 16/12/2026**:
   - **Aprovados nesta VM:** **27/27** testes unitários puros executados com `node --test` nas 8 suítes sem dependência de `@prisma/client` (`tests/design-tokens.test.mjs`, `tests/editorial-workflow.test.mjs`, `tests/panel-access.test.mjs`, `tests/publication.test.mjs`, `tests/role-matrix.test.mjs`, `tests/scheduling-engine.test.mjs`, `tests/scheduling-outcome.test.mjs`, `tests/web-provisioning.test.mjs`) e `node --check` em todos os arquivos `.mjs` alterados/criados.
   - **Não executados por restrição de ambiente (VM sem `node_modules`, sem acesso DNS a `registry.npmjs.org` (`EAI_AGAIN`) e sem imagem Docker local do PostgreSQL 17):** `tests/privacy-and-retention.test.mjs` e `tests/security-contracts.test.mjs` (dependem de `@prisma/client`), `npm run typecheck`, `npm run build:next`, `npm run db:migrate:deploy`, `npm run db:inspect:schema`, `npm run scheduling:check`, `npm run e2e:scheduling` e suíte Playwright `npm run e2e:frontend`.

---

## Próxima tarefa — Validação Completa do Marco 6 em Ambiente Local/CI e Dados Institucionais Confirmados

1. **Validação completa com dependências e PostgreSQL 17 local (bloqueada na VM offline anterior)**:
   - Instalar dependências e aplicar a migration aditiva `20261216180000_add_appointment_outcome_events`: `npm ci`, `npm run db:generate`, `npm run db:migrate:deploy`, `npm run db:inspect:schema`.
   - Executar todos os checks estáticos, de banco, HTTP e navegador (desktop e mobile): `npm test`, `npm run typecheck`, `npm run build:next`, `npm run scheduling:check`, `npm run privacy:check`, `npm run e2e:scheduling` e `npm run e2e:frontend` (incluindo inspeção visual em desktop `1280px` e mobile `320px`/`375px` de `/painel/agenda` e `/painel/acompanhamento` com registros `COMPLETED` e `NO_SHOW`).
2. **Dados institucionais pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar)**:
   - Canal oficial LGPD do titular (D1) em `/privacidade`; canais de contato/endereço em `/contato`; CRM/RQE e minibiografia em `/sobre`; aprovação formal de D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas).
