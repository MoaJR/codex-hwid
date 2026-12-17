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

## Registro da sessão atual — 16/12/2026 (Auditoria de consistência editorial, acessibilidade e responsividade mobile)

1. **Entregas consolidadas (Marcos 1 a 5 + desfechos operacionais + auditoria atual)**:
   - **Marco 1 (`1ac1369`)**: fundação, tokens oficiais sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari`, site público, blog, Better Auth, RBAC e shells responsivas (`Painel profissional` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica (`/painel/conteudos*`) e painel institucional (`/painel/administracao`).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A (`btree_gist` + exclusion constraints GiST) e solicitações do paciente 5B (`/painel/agenda` e `/painel/acompanhamento`).
   - **Marco 4 (`911472d` + `32b0c20`)**: `privacy:check`, `retention:apply`, `local:bootstrap`, ensaio D5 e reconciliação única do schema legado na Vercel.
   - **Marco 5 (`2109f9e`)**: `/primeiro-acesso` (`POST /api/setup/owner`), `GET/POST /api/admin/staff` (`/painel/administracao`), `POST /api/medico/patients`, filtros da agenda e suíte Playwright de acessibilidade WCAG 2.2 AA.
   - **Desfechos operacionais (`5a6b233`)**: migration `20261216180000_add_appointment_outcome_events`, máquina `COMPLETED`/`NO_SHOW` com guarda temporal e `409` imutável, UI `/painel/agenda` e `/painel/acompanhamento`, e `/login` com `force-dynamic`.
   - **Nesta sessão**:
     - **Conteúdo público sem ressuscitação do seed e entrega dinâmica**: `loadArticlesSource()` (`src/modules/content/repository.ts`) agora consulta `prisma.article.count()` quando nenhum artigo publicado é retornado e devolve `[]` caso `totalInDb > 0`; `src/app/blog/page.tsx`, `src/app/blog/[slug]/page.tsx` e `src/app/api/articles/route.ts` passaram a exportar `dynamic = "force-dynamic"`.
     - **Classes CSS e formulários alinhados ao servidor**: removidas classes inexistentes `alert-banner*` em `InitialSetupForm` e `SecretaryAccessPanel` em favor de `context-notice*` + `.form-error`; adicionada validação client-side com `aria-invalid`, `aria-describedby` e `inputMode="email"` em `InitialSetupForm`, `SecretaryAccessPanel`, `ArticleEditorForm` (`isValidArticleSlug`) e `StaffAgendaWorkspace` (`+ Cadastrar paciente`); rolagem automática de feedback sem gap fantasma e `router.refresh()` em conflitos `409` (`StaffAgendaWorkspace`, `PatientPortalWorkspace`, `ArticleEditorForm`).
     - **Gavetas mobile e prevenção de overflow (`320px`–`1440px`)**: `SiteShell` e `AppShell` implementaram aprisionamento de foco (`Tab` / `Shift+Tab`) nas gavetas abertas com `inert` no header/topbar e `aria-hidden="true"` no ícone `✕`; `src/app/globals.css` e `src/app/painel/conta/page.tsx` ajustaram breakpoint desktop público para `1024px`, `.kpi-grid` para 1 coluna abaixo de `480px`, `.form-grid` com `minmax(0, 1fr)`, `min-width: 0` / `overflow-wrap: anywhere` e seletor editorial fluido, mantendo zero hexadecimais literais em `globals.css`.
     - **Regressão em testes puros**: ampliados `tests/editorial-workflow.test.mjs` e `tests/web-provisioning.test.mjs` para cobrir essas garantias.

2. **Checks validados em 16/12/2026 (nesta VM offline, sem `node_modules/` nem Docker)**:
   - `node --test tests/design-tokens.test.mjs tests/editorial-workflow.test.mjs tests/panel-access.test.mjs tests/publication.test.mjs tests/role-matrix.test.mjs tests/scheduling-engine.test.mjs tests/web-provisioning.test.mjs`: **26/26** subtestes aprovados (saída `0`).
   - Auditoria estática em `src/` (`globals.css` + classes TSX): **0 hexadecimais** literais em `src/app/globals.css` e **0 classes estáticas indefinidas** em `src/`.
   - `npm test`: **26 aprovados / 2 falhas** — exclusivamente `tests/privacy-and-retention.test.mjs` e `tests/security-contracts.test.mjs` falharam ao importar `@prisma/client` porque `node_modules/` não está presente e `npm ci` não resolve registry sem rede neste sandbox.
   - **Pendentes de execução neste ciclo (dependem de `node_modules` / PostgreSQL 17):** `npm run typecheck`, `npm run build:next`, scripts de banco/segurança (`db:inspect:schema`, `privacy:check`, `scheduling:check`, `e2e:scheduling`, `e2e:patient-booking`) e Playwright `e2e:frontend`.

---

## Próxima tarefa — Validação Completa Pós-Alterações, Confirmações Institucionais e Produção

1. **Validação técnica em ambiente completo (`node_modules` instalado e PostgreSQL 17 local ativo)**:
   - Executar `npm ci && npm run db:generate`;
   - Rodar `npm run typecheck`, `npm test` (validando **34/34** incluindo `privacy-and-retention.test.mjs` e `security-contracts.test.mjs`) e `npm run build:next`;
   - Rodar `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend` em `desktop-chromium` (`1280x800`) e `mobile-chromium` (`375x812`), além de confirmar visualmente a barra inferior mobile, gavetas (`Tab` + `Escape`) e quebra de e-mail longo em `/painel/conta` (`320px`).
2. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
3. **Deploy em Produção e ativação inicial controlada**:
   - Verificar aplicação automática das migrations (inclusive `20261216180000_add_appointment_outcome_events`) no build de Produção (Vercel);
   - Validar `/login` e `/blog` dinâmicos em produção e, caso o banco de Produção ainda tenha zero contas, confirmar a ativação única em `/primeiro-acesso` pelo titular (sem criar credenciais fictícias em produção).

