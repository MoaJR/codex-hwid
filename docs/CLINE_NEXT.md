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

## Registro da sessão atual — 16/12/2026 (Marco 3 concluído: Agenda Operacional 5A e Solicitações do Paciente 5B)

Todo o escopo funcional canônico documentado para o sistema exclusivo do **Dr. Douglas Vaz** (Marcos 1, 2 e 3) encontra-se reconstruído do zero, integrado e validado:

1. **Commits anteriores registrados localmente**:
   - `1ac1369`: Marco 1 (fundação, identidade oficial `DM Sans` + `Gantari` + paleta institucional sem hex avulso em `globals.css`, site institucional, blog público, Better Auth, RBAC e cascas responsivas).
   - `490e189`: Marco 2 (CMS editorial `/painel/conteudos*`, `/painel/administracao` e APIs `/api/admin/articles*`).

2. **Banco de dados e integridade concorrente da Agenda (`20261216130000_add_operational_scheduling`)**:
   - Schema ampliado para **19 modelos** e **9 enums** (`AppointmentService`, `AvailabilityRule`, `AvailabilityException`, `Appointment`, `AppointmentEvent`, `AppointmentRequest`), sem modelos legados de 2FA.
   - Migration incremental aplicada em PostgreSQL 17 local (`127.0.0.1:5432`) com extensão `btree_gist`, 5 novos `CHECK`s SQL, **duas exclusion constraints GiST** em intervalos semiabertos `[)` (`Appointment_doctor_no_overlap_excl` sobre `[blockedFrom, blockedUntil)` e `Appointment_patient_no_overlap_excl` sobre `[startsAt, endsAt)` quando `status <> 'CANCELLED'`) e **dois índices únicos parciais** em `AppointmentRequest` pendente (`one_pending_per_patient` e `one_pending_per_doctor_slot`).
   - `scripts/inspect-schema.mjs` valida todas as 19 tabelas, 9 enums, 11 `CHECK`s, 2 constraints GiST e 2 índices parciais; `scripts/seed-scheduling.mjs` semeia de forma idempotente os 4 serviços clínicos; `scripts/check-scheduling.mjs` (`npm run scheduling:check`) audita invariantes somente por agregados.

3. **Motor de disponibilidade, store transacional e APIs (5A + 5B)**:
   - `src/modules/scheduling/availability.mjs`: conversão determinística `America/Sao_Paulo` ↔ UTC, intervalos `[início, fim)` contíguos, buffers do catálogo do servidor e liberação imediata em `CANCELLED`.
   - `src/modules/scheduling/scheduling-store.ts`: lock transacional por médico (`pg_advisory_xact_lock`), `Idempotency-Key` UUID, `version` otimista no reagendamento e nas decisões, cancelamento idempotente preservando histórico, expiração automática `PENDING → EXPIRED` no próprio fluxo e derivação estrita de `Patient.userId` a partir da sessão. Regras/exceções de disponibilidade restritas a `DOCTOR`; operação de consultas e fila habilitada para `DOCTOR` e `SECRETARY` (negada a `ADMIN` isolado e `PATIENT`).
   - 12 rotas implementadas: `/api/medico/agenda`, `/api/medico/availability`, `/api/medico/availability/[id]`, `/api/medico/appointments`, `/api/medico/appointments/[id]`, `/api/medico/appointments/[id]/cancel`, `/api/medico/appointment-requests`, `.../[id]/approve`, `.../[id]/reject`, `/api/paciente/appointment-requests`, `.../[id]/withdraw` e `/api/paciente/appointments/[id]/cancel`.

4. **Interfaces autenticadas e navegação completa**:
   - `/painel/agenda` (Painel profissional: fila "Aguardando confirmação", agendamento interno, consultas de 31 dias com reagendamento/cancelamento inline e regras/exceções de disponibilidade).
   - `/painel/acompanhamento` (Portal do paciente: próximos atendimentos confirmados com cancelamento próprio, solicitação não reservante do catálogo sem texto livre, retirada de pendência e histórico recente).
   - Todos os módulos de `src/modules/account/panel-access.mjs` agora estão `implemented: true`, e os redirects permanentes `308` (`/medico/agenda` → `/painel/agenda`, `/paciente` → `/painel/acompanhamento`) estão ativos em `next.config.mjs`.

5. **Checks validados em 16/12/2026**:
   - `npm test`: **25/25** passaram.
   - `npm run typecheck`: saída `0`.
   - `npm run db:inspect:schema` (19/19), `npm run db:seed:scheduling` (idempotente `4/0` → `0/4`) e `npm run scheduling:check` (`ready`): aprovados.
   - `npm run build:next`: compilado sem erros (43 rotas).
   - `npm run e2e:scheduling -- --confirm E2E`: **19/19 `ready`** (`failedChecks: []`).
   - `npm run e2e:patient-booking -- --confirm E2E`: **12/12 `ready`** (`failedChecks: []`).
   - `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend`: **26/26 specs Playwright aprovados** em `desktop-chromium` e `mobile-chromium`, além de revisão visual direta em 1280px e 375px.

---

## Próxima tarefa — Marco 4: Rotinas Operacionais de Privacidade/Retenção (`privacy:check` e `retention:apply`) e Preparação Institucional

Com todas as rotas públicas e autenticadas (Marcos 1, 2 e 3) operacionais e testadas, o próximo passo técnico de maior valor é:

1. **Inventário agregado de privacidade (`scripts/check-privacy.mjs` / `npm run privacy:check`)**:
   - Implementar leitura local somente-leitura (`SET TRANSACTION READ ONLY`, `RepeatableRead`, recusando qualquer `DATABASE_URL` fora de loopback sem ecoar credenciais) sobre o novo schema limpo de 19 tabelas, reportando exclusivamente contagens agregadas, idade em dias inteiros do registro mais antigo por categoria e booleanos de consistência (`DOCTOR`/`PATIENT` com perfil correspondente, consultas com evento e auditoria).
2. **Rotina local de retenção e expurgo efêmero (`scripts/apply-retention.mjs` / `npm run retention:apply`)**:
   - Implementar D3 em modo dry-run por padrão e execução somente com `--confirm RETENCAO` em banco loopback: expurgar sessões expiradas (`Session.expiresAt < now`), `Verification` expiradas e janelas vencidas de `ApiRateLimit`, reportando contagens de `Appointment`, `AppointmentRequest` (D7 ainda pendente de aprovação, sem exclusão física) e `AuditEvent` sem tocar registros sob guarda histórica (`Restrict`).
3. **Script de bootstrap local (`scripts/local-bootstrap.sh` / `npm run local:bootstrap`) e testes de contrato**:
   - Automatizar verificação do Docker/PostgreSQL 17 loopback, `migrate deploy`, `inspect:schema` e seeds idempotentes (`articles` + `scheduling`) sem gravar `.env.local` nem criar credenciais padrão, acompanhado de testes unitários para `privacy:check`, `retention:apply` e `local:bootstrap`.
4. **Pendências institucionais que dependem de informação do Dr. Douglas Vaz** (não inventar):
   - Canal oficial do titular para LGPD (D1) em `/privacidade` e canais de contato em `/contato`.
   - Dados confirmados de CRM/RQE e minibiografia acadêmica em `/sobre`.
   - Decisão formal sobre D7 (prazo de retenção de `AppointmentRequest` recusadas/retiradas/expiradas).
