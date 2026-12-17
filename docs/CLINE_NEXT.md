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

## Registro da sessão atual — 17/12/2026 (Validação Completa, Consistência Documental, Commit e Push das Configurações Institucionais `/painel/administracao/configuracoes` — 50/50 Unit + 36/36 Playwright)

1. **Configurações Institucionais no Painel Administrativo (`/painel/administracao/configuracoes` e `/api/admin/settings`) auditadas, documentadas e publicadas no repositório**:
   - **Schema e migration (`prisma/schema.prisma`, `20261217130000_add_clinic_settings`)**: enum `ProfessionalTitleMode` (`PSYCHIATRIST` | `POSTGRAD_PSYCHIATRY`) e tabela singleton `ClinicSettings` (`singletonKey = 'default'`, `version >= 1`, checks `ClinicSettings_singleton_chk` e `ClinicSettings_version_positive_chk`) armazenando titulação pública, `crm`, `rqe`, `biography`, `contactEmail`, `contactPhone`, `clinicAddress`, `serviceHours`, `lgpdContactEmail` e `lgpdControllerName`, sem pré-popular dados inventados e sem tocar modelos clínicos/pacientes (`20/20` tabelas e `10` enums em `db:inspect:schema`).
   - **Domínio puro e persistência auditada (`src/modules/settings/institutional.mjs`, `institutional.d.mts`, `settings-store.ts`, `src/app/api/admin/settings/route.ts`)**:
     - Toggle **`Psiquiatra` ↔ `Pós Graduado em Psiquiatria`** adapta rótulos da Home, `/sobre` e rodapé global, ocultando automaticamente a exibição pública do `RQE` quando em `Pós Graduado em Psiquiatria` (preservando o valor salvo no banco).
     - `PATCH /api/admin/settings` exige origem canônica, sessão autenticada, `PERMISSIONS.SETTINGS_MANAGE`, `readBoundedJson(8192)`, Zod `.strict()`, rate limit `admin:update-settings`, `tx.$executeRaw` com `pg_advisory_xact_lock`, versão otimista (`409 VERSION_CONFLICT`), `AuditEvent(CLINIC_SETTINGS_UPDATED)` livre de PII e `revalidatePath("/", "layout")`.
   - **UI administrativa, integração pública e documentação (`src/app/painel/administracao/configuracoes/page.tsx`, `src/components/admin/institutional-settings-form.tsx`, `src/components/admin/admin-subnav.tsx`, `src/components/site/public-site-shell.tsx`, `docs/PRIVACY.md`, `docs/UX_NAVIGATION.md`, `docs/ROUTES.md`, `docs/DATABASE.md`)**:
     - Subnavegação `AdminSubnav` em `/painel/administracao*` (`Governança e equipe` | `Configurações institucionais`), breadcrumb contextual na `AppShell`, atalho rápido em `/painel`, `role="switch"` acessível + pílulas `aria-pressed`, pré-visualização pública ao vivo e checklist `0/3 .. 3/3`, mantendo **zero cores hexadecimais avulsas** em `src/app/globals.css`.
     - Alinhadas `docs/PRIVACY.md` (`20 tabelas e 10 enums`), `docs/UX_NAVIGATION.md` (`AdminSubnav`) e `tsconfig.json` (`.next-build` em `exclude`).

2. **Checks validados em 17/12/2026 antes do commit e push em `origin/main`**:
   - `prisma validate` + `npm run db:inspect:schema`: schema válido e **20/20** tabelas, **10** enums e **13** checks `ready`.
   - `npm run scheduling:check` e `npm run privacy:check`: ambos `"status": "ready"` (6/6 invariantes `true`, `auditFreeOfEmailMarkers: true`).
   - `npm test`: **50/50** testes aprovados (`tests/institutional-settings.test.mjs` incluso).
   - `npm run typecheck`: saída `0`.
   - `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`: compilado sem erros nem avisos.
   - `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npm run e2e:frontend`: **36/36** testes Playwright aprovados em `desktop-chromium` e `mobile-chromium`.
   - Commit (`dc9d898`) e `git push origin main` concluídos com árvore limpa e zero arquivos sensíveis (`.env*` e relatórios E2E fora do Git).
   - Removida, por decisão explícita do responsável em 17/12/2026, a regra que bloqueava a conexão de agentes/ferramentas em `.clinerules/05-security-privacy-lgpd.md`, `.clinerules/07-database-prisma-migrations.md`, `.clinerules/13-automation-agent-safety.md` e `docs/PRIVACY.md` (registrada em `docs/DECISIONS.md`), mantendo proteção contra exposição de segredos e operações destrutivas.
   - **Diagnóstico e hardening de variáveis de ambiente de autenticação na Vercel (`src/modules/account/auth-env.mjs`, `src/server/auth/config.ts`, `src/modules/account/provisioning.ts`, `src/app/primeiro-acesso/page.tsx`, `scripts/auth-check.mjs`, `scripts/build.mjs`)**:
     - Inspeção remota em `https://drdouglasvaz.vercel.app` comprovou que `DATABASE_URL` e `BETTER_AUTH_URL` já estão operacionais em Produção, enquanto `/api/auth/get-session` retornava `503 AUTH_DISABLED` por `AUTH_ENABLED` ou `BETTER_AUTH_SECRET`.
     - Implementado `evaluateAuthEnvironment` com sanitização segura de espaços/quebras/aspas externas (`"true"`, `TRUE`, `1`, URLs `prisma+postgres://` e `BETTER_AUTH_SECRET` colados de exemplos `.env`), log booleano `auth-check --report-only` no build de Produção e checklist somente-booleano (zero exposição de valores) em `/primeiro-acesso` enquanto a autenticação não estiver pronta (**51/51** testes unitários aprovados).

---

## Próxima tarefa — Validação de Produção Pós-Push, Preenchimento pelo Titular e Decisão D7

1. **Verificação pós-deploy da migration `20261217130000_add_clinic_settings` e preenchimento institucional pelo Dr. Douglas Vaz**:
   - Confirmar a conclusão do build na Vercel disparado pelo push em `origin/main` (aplicação automática de `20261217130000_add_clinic_settings` e `inspect-schema` 20/20 em `scripts/build.mjs`);
   - Caso a instância ainda não tenha conta criada, realizar a ativação única do titular em `/primeiro-acesso` e preencher em `/painel/administracao/configuracoes` a titulação oficial (`Psiquiatra` ou `Pós Graduado em Psiquiatria`), CRM/RQE, minibiografia, canais de atendimento e e-mail oficial LGPD (D1) antes de qualquer operação com dados reais de pacientes.
2. **Governança LGPD — Decisão D7 e rotina de retenção**:
   - Obter aprovação formal do responsável para a política **D7** (retenção de 5 anos após decisão para `AppointmentRequest` recusadas, retiradas e expiradas em `docs/PRIVACY.md`, `docs/DECISIONS.md` e `scripts/apply-retention.mjs`);
   - Quando encerrar o servidor `dev`, executar opcionalmente um passe contra build otimizado `next start` (`E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend`) para paridade estrita com runtime compilado.
