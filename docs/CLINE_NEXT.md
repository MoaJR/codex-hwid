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

## Registro da sessão atual — 17/12/2026 (Consolidação de UX/A11y, Responsividade 320px, Blog Dinâmico, Agenda e Contorno de Erro — PRs #4, #3, #2 e #5)

1. **Entregas consolidadas (Marcos 1 a 5 + desfechos operacionais + hardening 17/12/2026)**:
   - **Marco 1 (`1ac1369`)**: fundação, tokens oficiais sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari`, site público, blog, Better Auth, RBAC e shells responsivas (`Painel profissional` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica (`/painel/conteudos*`) e painel institucional (`/painel/administracao`).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A (`btree_gist` + exclusion constraints GiST) e solicitações do paciente 5B (`/painel/agenda` e `/painel/acompanhamento`).
   - **Marco 4 (`911472d` + `32b0c20`)**: `privacy:check`, `retention:apply`, `local:bootstrap`, ensaio D5 e reconciliação única do schema legado na Vercel.
   - **Marco 5 (`2109f9e`)**: `/primeiro-acesso` (`POST /api/setup/owner`), `GET/POST /api/admin/staff` (`/painel/administracao`), `POST /api/medico/patients`, filtros da agenda e suíte Playwright de acessibilidade WCAG 2.2 AA.
   - **Desfechos operacionais (16/12/2026, `5a6b233`)**: estados `COMPLETED` e `NO_SHOW`, `/api/medico/appointments/[id]/outcome`, histórico clínico-operacional exato e `/login` dinâmico.
   - **Consolidação 17/12/2026 (PRs #4, #3, #2 e #5)**:
     - **Formulários e alertas**: substituição das classes inexistentes `.alert-banner*` em `SecretaryAccessPanel` e `InitialSetupForm` por `.context-notice*`, com validação client-side completa, `inputMode="email"`, `aria-invalid`, `aria-describedby` e `overflowWrap: "anywhere"`; aprimoramento de `AccountSecurityForms`, `ArticleEditorForm` (`isValidArticleSlug` + `.block-editor-select`), `StaffAgendaWorkspace` (`#novo-paciente-erro`, `Limpar filtros`, contador, tooltip em `Reagendar` e rolagem ao erro) e `PatientPortalWorkspace`.
     - **Blog público, APIs dinâmicas e alinhamento `.container`**: aninhamento de `.prose-stack` dentro de `.container` em `/privacidade`, `/tratamentos/[slug]` e `/blog/[slug]`; `export const dynamic = "force-dynamic";` nas páginas do blog e nas APIs `/api/articles` (com `Cache-Control: no-store`), `/api/admin/articles*`, `/api/medico/agenda` e `/api/medico/appointment-requests`; `repository.ts` evita ressuscitar `SEED_ARTICLES` quando já existem artigos não publicados no banco.
     - **Agenda e regras de negócio**: `getPatientPortalSchedulingView` e `createPatientAppointmentRequest` bloqueiam sobreposição com consultas ativas próprias do paciente (`SLOT_CONFLICT`); `rescheduleStaffAppointment` distingue `APPOINTMENT_FINALIZED` e `INVALID_STATUS` (`409`).
     - **Gavetas acessíveis, CSS 320px e Error Boundary**: trap de foco `Tab`/`Shift+Tab`, `inert` no fundo/headers, fechamento automático por `matchMedia` (`901px` / `980px`) e ícone SVG `close` em `AppShell` e `SiteShell`; `.kpi-grid` em `1fr` < `420px`, `min-width: 0` em painéis/campos e `code { overflow-wrap: anywhere; }` em `globals.css`; contorno seguro `src/app/painel/error.tsx`; documentação (`PRIVACY.md`, `ROUTES.md`, `UX_NAVIGATION.md`, `PROGRESS.md`) e testes unitários/E2E ampliados.

2. **Checks validados em 17/12/2026**:
   - Builds Vercel (Prisma generate + `next build` + TypeScript strict) aprovados nos PRs #4, #3 e #2, e verificado novamente no PR #5 antes do merge.
   - `node --test tests/design-tokens.test.mjs tests/editorial-workflow.test.mjs tests/panel-access.test.mjs tests/publication.test.mjs tests/role-matrix.test.mjs tests/scheduling-engine.test.mjs tests/web-provisioning.test.mjs`: **31/31** testes aprovados após consolidação.
   - **Limitação offline desta VM**: sem `node_modules` nem acesso ao registro npm (`EAI_AGAIN`), `tests/privacy-and-retention.test.mjs`, `tests/security-contracts.test.mjs` (importam `@prisma/client`) e Playwright (`npm run e2e:frontend`) ainda precisam ser executados em ambiente com dependências e PostgreSQL 17 local.

---

## Próxima tarefa — Validação Full E2E Local e Confirmação Institucional pelo Titular

1. **Validação completa local (ambiente com npm, Docker/PostgreSQL 17 e Playwright)**:
   - Executar `npm ci`, `npm run db:generate`, `npm run typecheck`, `npm test` (todas as 9 suítes `.test.mjs`), `npm run build:next` e `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend` (desktop + mobile `320px`/`375px`).
2. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
3. **Deploy em Produção e ativação inicial controlada**:
   - Verificar aplicação automática das migrations (`20261216180000_add_appointment_outcome_events`) no build de Produção (Vercel);
   - Validar `/login`, `/blog` e `/api/articles` dinâmicos em Produção e confirmar `/primeiro-acesso` pelo titular caso o banco ainda tenha zero contas.
