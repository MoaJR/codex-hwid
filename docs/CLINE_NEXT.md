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

## Registro da sessão atual — 17/12/2026 (Correções locais de acessibilidade modal, CSS responsivo, formulários, blog dinâmico e contorno de erro)

1. **Entregas consolidadas (Marcos 1 a 5 + desfechos operacionais + passada de robustez 17/12/2026)**:
   - **Marco 1 (`1ac1369`)**: fundação, tokens oficiais sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari`, site público, blog, Better Auth, RBAC e shells responsivas (`Painel profissional` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica (`/painel/conteudos*`) e painel institucional (`/painel/administracao`).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A (`btree_gist` + exclusion constraints GiST) e solicitações do paciente 5B (`/painel/agenda` e `/painel/acompanhamento`).
   - **Marco 4 (`911472d` + `32b0c20`)**: `privacy:check`, `retention:apply`, `local:bootstrap`, ensaio D5 e reconciliação única do schema legado na Vercel.
   - **Marco 5 (`2109f9e`)**: `/primeiro-acesso` (`POST /api/setup/owner`), `GET/POST /api/admin/staff` (`/painel/administracao`), `POST /api/medico/patients`, filtros da agenda e suíte Playwright de acessibilidade WCAG 2.2 AA.
   - **Desfechos operacionais (16/12/2026, `5a6b233`)**: estados `COMPLETED` e `NO_SHOW`, `/api/medico/appointments/[id]/outcome`, histórico clínico-operacional exato e `/login` dinâmico.
   - **Nesta sessão (17/12/2026)**:
     - **Formulários e alertas**: substituição das classes mortas `.alert-banner*` em `src/components/admin/secretary-access-panel.tsx` e `src/components/auth/initial-setup-form.tsx` por `.context-notice*`, com validação client-side completa, `aria-invalid`, `aria-describedby` e `inputMode="email"`; validação e atributos ARIA aprimorados em `src/components/account/account-security-forms.tsx`, `src/components/editorial/article-editor-form.tsx` (`isValidArticleSlug` e `maxWidth: "100%"` no select de bloco) e `src/components/scheduling/staff-agenda-workspace.tsx` (validação de cadastro de paciente, `autoComplete="off"`, `aria-busy` em `Desativar` e `Remover`).
     - **Blog público e alinhamento `.container`**: aninhamento de `.prose-stack` dentro de `.container` em `src/app/privacidade/page.tsx`, `src/app/tratamentos/[slug]/page.tsx` e `src/app/blog/[slug]/page.tsx`; `export const dynamic = "force-dynamic";` em `src/app/blog/page.tsx`, `src/app/blog/[slug]/page.tsx` e `src/app/api/articles/route.ts` (`Cache-Control: no-store`); ajuste de `src/modules/content/repository.ts` para não retornar `SEED_ARTICLES` quando o banco já possui registros arquivados/não publicados.
     - **Gavetas acessíveis, CSS responsivo e Error Boundary**: `inert` no header/sidebar/conteúdo + `Tab`/`Shift+Tab` contidos + auto-fechamento via `matchMedia` ao expandir para desktop + foco restaurado pós-commit em `src/components/dashboard/app-shell.tsx` (`PanelIcon name="close"` em `src/components/dashboard/icons.tsx`) e `src/components/site/site-shell.tsx`; nova classe `.agenda-filters-grid`, `.kpi-grid` 1-col < `420px`, compactação mobile e regras de wrapping em `src/app/globals.css`; novo contorno `src/app/painel/error.tsx` sem vazamento de `error.message`/stack; testes unitários/E2E e documentação (`PRIVACY.md`, `ROUTES.md`, `UX_NAVIGATION.md`, `PROGRESS.md`) alinhados.

2. **Checks validados em 17/12/2026**:
   - `node --test tests/design-tokens.test.mjs tests/editorial-workflow.test.mjs tests/panel-access.test.mjs tests/publication.test.mjs tests/role-matrix.test.mjs tests/scheduling-engine.test.mjs tests/web-provisioning.test.mjs`: **27/27** aprovados.
   - Auditoria em Chromium headless (`/usr/bin/google-chrome` via CDP) usando `src/styles/tokens.css` e `src/app/globals.css` em `320px`, `360px`, `375px`, `768px`, `1024px`, `1280px` e `1440px`: overflow `<= 0` em todas as larguras, desalinhamento de `.container > .prose-stack` igual a `0px`, grades `.kpi-grid` (`1`/`2`/`4` cols) e `.agenda-filters-grid` (`1`/`2`/`3` cols), além de ocultação dos drawers no desktop confirmadas.
   - Sintaxe TypeScript validada via Node `stripTypeScriptTypes` nos arquivos `.ts` alterados (`src/modules/content/repository.ts`, `src/app/api/articles/route.ts`).
   - **Limitação offline desta VM (não validado aqui)**: sem `node_modules` nem acesso ao registro npm (`npm ci` falhou com `EAI_AGAIN registry.npmjs.org`). `npm run typecheck`, `npm run build:next`, `tests/privacy-and-retention.test.mjs` e `tests/security-contracts.test.mjs` (que importam `@prisma/client`), comandos de banco e `npm run e2e:frontend` não puderam ser executados neste ambiente e permanecem obrigatórios no próximo ambiente com rede/PostgreSQL.

---

## Próxima tarefa — Validação Completa Pós-Dependências/Build e Confirmação Institucional pelo Titular

1. **Validação técnica local (ambiente com npm, Docker/PostgreSQL 17 e Playwright)**:
   - Executar `npm ci`, `npm run db:generate`, `npm run typecheck`, `npm test` (todas as 9 suítes `.test.mjs`), `npm run build:next` e `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend` (desktop e mobile) para validar em runtime completo todas as alterações JSX/CSS/E2E de 17/12/2026.
2. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
3. **Deploy em Produção e ativação inicial controlada**:
   - Verificar aplicação automática da migration `20261216180000_add_appointment_outcome_events` no build de Produção (Vercel);
   - Validar `/login`, `/blog` e `/api/articles` dinâmicos em Produção e confirmar `/primeiro-acesso` pelo titular caso o banco ainda tenha zero contas.
