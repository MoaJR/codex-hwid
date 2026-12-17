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

## Registro da sessão atual — 17/12/2026 (Hardening de UX/A11y, Responsividade 320px, Alinhamento Desktop, Rotas Dinâmicas e Reagendamento)

1. **Entregas consolidadas (Marcos 1 a 5 + desfechos operacionais + hardening 17/12/2026)**:
   - **Marco 1 (`1ac1369`)**: fundação, tokens oficiais sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari`, site público, blog, Better Auth, RBAC e shells responsivas (`Painel profissional` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica (`/painel/conteudos*`) e painel institucional (`/painel/administracao`).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A (`btree_gist` + exclusion constraints GiST) e solicitações do paciente 5B (`/painel/agenda` e `/painel/acompanhamento`).
   - **Marco 4 (`911472d` + `32b0c20`)**: `privacy:check`, `retention:apply`, `local:bootstrap`, ensaio D5 e reconciliação única do schema legado na Vercel.
   - **Marco 5 (`2109f9e`)**: `/primeiro-acesso` (`POST /api/setup/owner`), `GET/POST /api/admin/staff` (`/painel/administracao`), `POST /api/medico/patients`, filtros da agenda e suíte Playwright de acessibilidade WCAG 2.2 AA.
   - **Sessão 16/12/2026**: desfechos operacionais (`COMPLETED`/`NO_SHOW`), `POST /api/medico/appointments/[id]/outcome`, `/login` dinâmico.
   - **Sessão atual (17/12/2026)**:
     - Substituídas classes CSS inexistentes `alert-banner*` pelas classes reais `.context-notice*` em `SecretaryAccessPanel` e `InitialSetupForm`, com validação client-side, `inputMode="email"`, `aria-invalid`, `aria-describedby` e `overflowWrap: "anywhere"`.
     - Adicionados trap de foco `Tab`/`Shift+Tab`, atributo `inert` sobre fundo da página, fechamento automático em resize desktop (`matchMedia`) nos drawers mobile de `AppShell` (`901px`) e `SiteShell` (`980px`), e ícone SVG `"close"` em `PanelIcon` no lugar de `"✕"`.
     - Corrigido o alinhamento desktop centralizado em `/privacidade`, `/tratamentos/[slug]` e `/blog/[slug]` (`container` envolvendo `prose-stack`); eliminados riscos de overflow em 320px em `globals.css` (`.kpi-grid` em `1fr` < `420px`, `min-width: 0` em painéis/cards/fields/inputs, `code { overflow-wrap: anywhere; }`, `.block-editor-select` responsiva), `/painel/conta` e `/painel/administracao`.
     - Adicionado `export const dynamic = "force-dynamic";` às páginas públicas do blog e rotas `/api/articles`, `/api/admin/articles*`, `/api/medico/agenda` e `/api/medico/appointment-requests`.
     - Aprimorado `StaffAgendaWorkspace` (validação inline `#novo-paciente-erro`, `"Limpar filtros"`, contador filtrado, `title` no botão `Reagendar` sem horários e rolagem suave de erro respeitando `prefers-reduced-motion` também em `PatientPortalWorkspace`).
     - Refinado `rescheduleStaffAppointment` / `PATCH /api/medico/appointments/[id]` para retornar `APPOINTMENT_FINALIZED` e `INVALID_STATUS` (`409`) ao tentar reagendar consultas finalizadas/canceladas em vez de `SLOT_CONFLICT`.
     - Ampliação dos testes unitários (`design-tokens`, `scheduling-engine`, `web-provisioning`) e especificações E2E (`shells-and-roles`, `a11y-structure`).

2. **Checks executados em 17/12/2026 (VM offline sem `node_modules`)**:
   - `node --test tests/design-tokens.test.mjs tests/editorial-workflow.test.mjs tests/panel-access.test.mjs tests/publication.test.mjs tests/role-matrix.test.mjs tests/scheduling-engine.test.mjs tests/web-provisioning.test.mjs`: **26/26** testes aprovados.
   - **Não executados / bloqueados nesta VM offline** (`node_modules` ausente e DNS para `registry.npmjs.org` retornando `EAI_AGAIN`): `tests/privacy-and-retention.test.mjs` e `tests/security-contracts.test.mjs` (`ERR_MODULE_NOT_FOUND: @prisma/client`), `npm run typecheck`, `npm run build:next`, scripts Docker/Postgres e Playwright (`tests/e2e/*`).

---

## Próxima tarefa — Validação Full Build/E2E em Ambiente Online e Confirmação Institucional em Produção

1. **Validação obrigatória em ambiente online/Docker após os ajustes de 17/12/2026**:
   - Executar `npm ci`, `npm test` (completo, incluindo `privacy-and-retention` e `security-contracts`), `npm run typecheck`, `npm run build:next` e a suíte Playwright `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend` (desktop + mobile `320px`/`375px`, validando especialmente o trap de foco / `inert` do drawer mobile e o zero overflow nas novas rotas).
2. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
3. **Deploy em Produção e ativação inicial controlada**:
   - Verificar aplicação automática das migrations (`20261216180000_add_appointment_outcome_events`) no build de Produção (Vercel);
   - Validar `/login` dinâmico, blog/APIs dinâmicas e, caso o banco de Produção ainda tenha zero contas, confirmar a ativação única em `/primeiro-acesso` pelo titular (sem criar credenciais fictícias em produção).
