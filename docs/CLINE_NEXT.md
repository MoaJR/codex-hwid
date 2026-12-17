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

## Registro da sessão atual — 17/12/2026 (Hardening de UI/UX responsiva, Acessibilidade de Drawers, Conflito Próprio de Agendamento e Rotas Dinâmicas)

1. **Entregas consolidadas (Marcos 1 a 5 + desfechos + hardening 17/12/2026)**:
   - **Marco 1 (`1ac1369`)**: fundação, tokens oficiais sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari`, site público, blog, Better Auth, RBAC e shells responsivas (`Painel profissional` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica (`/painel/conteudos*`) e painel institucional (`/painel/administracao`).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A (`btree_gist` + exclusion constraints GiST) e solicitações do paciente 5B (`/painel/agenda` e `/painel/acompanhamento`).
   - **Marco 4 (`911472d` + `32b0c20`)**: `privacy:check`, `retention:apply`, `local:bootstrap`, ensaio D5 e reconciliação única do schema legado na Vercel.
   - **Marco 5 (`2109f9e`)**: `/primeiro-acesso` (`POST /api/setup/owner`), `GET/POST /api/admin/staff` (`/painel/administracao`), `POST /api/medico/patients`, filtros da agenda e suíte Playwright de acessibilidade WCAG 2.2 AA.
   - **Desfechos operacionais (`5a6b233`)**: migration `20261216180000_add_appointment_outcome_events`, desfechos `COMPLETED`/`NO_SHOW` auditados e imutáveis (`/api/medico/appointments/[id]/outcome`), filtros nos 4 estados e `/login` dinâmico.
   - **Nesta sessão (`17/12/2026`)**:
     - **Banners e formulários acessíveis:** substituída classe CSS inexistente `.alert-banner*` pelos padrões `.context-notice*` + `.form-error` em `src/components/admin/secretary-access-panel.tsx` e `src/components/auth/initial-setup-form.tsx`; adicionados validação no cliente, `autoComplete`/`inputMode`, `aria-invalid` e `aria-describedby` em ambos os formulários, em `src/components/account/account-security-forms.tsx` e no cadastro de paciente de `src/components/scheduling/staff-agenda-workspace.tsx`, além de scroll automático aos banners de erro (`ArticleEditorForm` / `StaffAgendaWorkspace`) e botão `Limpar filtros` na agenda.
     - **Acessibilidade de drawers e layout 320px:** focus trap `Tab`/`Shift+Tab`, `inert` em skip-links e headers móveis com drawer aberto e fechamento automático por `matchMedia` ao redimensionar para desktop em `src/components/dashboard/app-shell.tsx` e `src/components/site/site-shell.tsx`; ajustes em `src/app/globals.css` e `ArticleEditorForm` para prevenir overflow horizontal em `320px`, mantendo zero cores hex fora de `tokens.css`.
     - **Regra de agendamento e renderização dinâmica:** `getPatientPortalSchedulingView` e `createPatientAppointmentRequest` em `src/modules/scheduling/scheduling-store.ts` agora bloqueiam solicitações que sobreponham consultas ativas do próprio paciente (`SLOT_CONFLICT`); adicionado `export const dynamic = "force-dynamic";` em `/blog`, `/blog/[slug]`, `/api/articles`, `/api/admin/articles`, `/api/admin/articles/[id]`, `/api/medico/agenda` e `/api/medico/appointment-requests`.
     - **Novos testes de regressão offline:** adicionados checks permanentes em `tests/design-tokens.test.mjs`, `tests/editorial-workflow.test.mjs` e `tests/scheduling-engine.test.mjs`.

2. **Checks validados e limitações de ambiente em 17/12/2026**:
   - **Executado nesta VM:** `node --test tests/design-tokens.test.mjs tests/editorial-workflow.test.mjs tests/panel-access.test.mjs tests/publication.test.mjs tests/role-matrix.test.mjs tests/scheduling-engine.test.mjs tests/web-provisioning.test.mjs` -> **27/27** subtestes aprovados (`pass 27, fail 0`).
   - **Bloqueado pelo sandbox offline:** `npm ci` falhou sem DNS para `registry.npmjs.org` (`EAI_AGAIN`), mantendo a VM sem `node_modules/` e `@prisma/client`. Em `npm test`, os **27** subtestes puros passaram e **2** suítes falharam por ausência de `@prisma/client` (`tests/privacy-and-retention.test.mjs` e `tests/security-contracts.test.mjs`). `npm run typecheck`, `npm run build:next` e Playwright (`e2e:frontend`) não puderam ser executados offline neste ambiente.

---

## Próxima tarefa — Revalidação Completa em Ambiente com Dependências, Confirmação dos Dados Institucionais e Pós-Deploy

1. **Revalidação local completa (com `node_modules` instalados via `npm ci`) e verificação do deploy**:
   - Rodar `npm test && npm run typecheck && npm run build:next` em ambiente com dependências instaladas (e confirmar o build deste push na Vercel);
   - Executar a suíte end-to-end desktop (`1280x800`) e mobile (`375x812`) `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend` (além de checagem visual em `320px`) para validar `typecheck`, rotas `force-dynamic`, focus trap de drawers e alertas corrigidos em browser real.
2. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
3. **Produção e ativação inicial controlada**:
   - Confirmar a migration `20261216180000_add_appointment_outcome_events` e o status do deploy automático na Vercel após este push;
   - Validar `/login` dinâmico e, caso o banco de Produção ainda tenha zero contas, confirmar a ativação única em `/primeiro-acesso` pelo titular (sem criar credenciais fictícias em produção).
