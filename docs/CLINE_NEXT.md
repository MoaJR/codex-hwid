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

## Registro da sessão atual — 16/12/2026 (Marco 2 concluído: CMS Editorial e Painel de Gestão)

1. **Marco 1 commitado localmente (`1ac1369`) e preview ao vivo iniciado em `http://localhost:3000`** (`IsDaemon: true`).
2. **Domínio e APIs editoriais implementados (`src/modules/content/workflow.mjs`, `schemas.ts`, `editorial-store.ts` + `/api/admin/articles`, `/api/admin/articles/[id]`, `/api/admin/articles/[id]/transition`)**:
   - Workflow estrito `DRAFT` → `IN_REVIEW` → `PUBLISHED` (com retorno para `DRAFT` e arquivamento reversível `ARCHIVED`).
   - Edição de metadados e blocos permitida somente em `DRAFT`, com lock transacional por artigo (`pg_advisory_xact_lock`), concorrência otimista por `version`, validação de `Origin` canônica, rate limit em `ApiRateLimit` e auditoria mínima (`AuditEvent`) sem gravar corpo editorial no log.
   - RBAC: `DOCTOR` e `ADMIN` possuem `content.write`; somente `DOCTOR` possui `content.publish` (publicar ou retirar/arquivar artigos publicados). `SECRETARY` e `PATIENT` são bloqueados tanto nas páginas quanto nas APIs (`403`).
3. **Páginas autenticadas e navegação ativadas**:
   - `/painel/conteudos` (listagem responsiva com filtros por status), `/painel/conteudos/novo` (criação de rascunho) e `/painel/conteudos/[id]` (editor acessível de blocos estruturados `PARAGRAPH | HEADING | LIST_ITEM | CALLOUT` com reordenação por botões e transições com confirmação contextual).
   - `/painel/administracao` (`requirePermissionPage(PERMISSIONS.SETTINGS_MANAGE)`): indicadores reais por status editorial, regras de governança, alcances da conta e conteúdos recentes, **sem consultar pacientes, agenda ou dados clínicos**.
   - `content` e `admin` ativados (`implemented: true`) em `src/modules/account/panel-access.mjs`: Dr. Douglas Vaz (`DOCTOR` + `ADMIN`) vê menu unificado com 4 módulos (`Visão geral`, `Conteúdos`, `Administração`, `Minha conta e segurança`), sem duplicação, e barra inferior mobile com `Início`, `Conteúdos`, `Conta` e botão `Mais` (mantendo `Administração` na gaveta).
   - Redirects permanentes `308` adicionados em `next.config.mjs`: `/admin` → `/painel/administracao` e `/medico/conteudos*` → `/painel/conteudos*`.
4. **Validação executada em 16/12/2026**:
   - `npm test`: **22/22** passaram (incluindo `tests/editorial-workflow.test.mjs` e guarda de zero hex em `globals.css`).
   - `npm run typecheck`: saída `0`.
   - `npm run build:next`: compilado sem erros (27 rotas).
   - `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend`: **20/20 specs Playwright passaram** em `desktop-chromium` e `mobile-chromium` (redirects 308, bloqueio de `SECRETARY` e `PATIENT`, ciclo completo `DRAFT → IN_REVIEW → PUBLISHED (200 em /blog/[slug]) → ARCHIVED (404 público)` e revisão visual em 1280px e 375px).

---

## Próxima tarefa — Marco 3: Agenda Operacional Interna (`5A`) e Solicitação de Horário pelo Paciente (`5B`)

Implementar os dois últimos módulos canônicos previstos no produto (`/painel/agenda` para médico/secretaria e `/painel/acompanhamento` no Portal do paciente):

1. **Migration incremental de agenda (`prisma/schema.prisma` + nova migration em `prisma/migrations/`)**:
   - Adicionar `AppointmentService`, `AvailabilityRule`, `AvailabilityException`, `Appointment`, `AppointmentEvent` e `AppointmentRequest`, com extensão PostgreSQL `btree_gist` e as duas **exclusion constraints GiST** (bloqueio de sobreposição do médico considerando `[blockedFrom, blockedUntil)` e bloqueio de sobreposição do paciente quando `status <> 'CANCELLED'`), além dos dois índices únicos parciais de `AppointmentRequest` pendente (um por paciente, um por par médico+horário).
   - Atualizar `scripts/inspect-schema.mjs` para verificar as novas tabelas, enums, constraints e índices GiST, e criar `scripts/seed-scheduling.mjs` (`npm run db:seed:scheduling`) idempotente para os serviços do Dr. Douglas Vaz.
2. **Motor puro de disponibilidade e transações (`src/modules/scheduling/`)**:
   - Calcular janelas disponíveis em `America/Sao_Paulo` e persistir timestamps em UTC (`TIMESTAMPTZ`); derivar duração, modalidade e buffers exclusivamente do catálogo do servidor.
   - Criação com `Idempotency-Key` UUID, lock transacional por médico, reagendamento com `version` otimista, cancelamento idempotente sem exclusão física, e fila de `AppointmentRequest` do paciente (aprovação cria a consulta na mesma transação; recusa não coleta motivo nem texto livre; expiração automática quando `expiresAt <= now`).
3. **APIs e telas responsivas**:
   - APIs equipe (`appointment.write` — `DOCTOR` e `SECRETARY`, nunca `ADMIN` isolado): `GET /api/medico/agenda`, `POST /api/medico/appointments`, `PATCH /api/medico/appointments/[id]`, `POST /api/medico/appointments/[id]/cancel`, `POST /api/medico/availability`, `DELETE /api/medico/availability/[id]`, `GET /api/medico/appointment-requests`, `POST .../[id]/approve`, `POST .../[id]/reject`.
   - APIs paciente (`Patient.userId` derivado exclusivamente da sessão): `POST /api/paciente/appointment-requests`, `POST .../[id]/withdraw`, `POST /api/paciente/appointments/[id]/cancel`.
   - Telas: `/painel/agenda` (Painel profissional: médico e secretaria) e `/painel/acompanhamento` (Portal do paciente), ativando `implemented: true` para `schedule` e `patient` em `src/modules/account/panel-access.mjs` e redirects `308` (`/paciente` → `/painel/acompanhamento`, `/medico/agenda` → `/painel/agenda`).
4. **Validação obrigatória**:
   - Testes unitários do motor de agenda e concorrência, `scripts/check-scheduling.mjs` (`scheduling:check`), aceites HTTP `e2e:scheduling` + `e2e:patient-booking` e specs Playwright em desktop e mobile.
