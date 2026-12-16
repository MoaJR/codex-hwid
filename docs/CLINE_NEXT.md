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

## Registro da sessão atual — 16/12/2026 (Marcos 1, 2, 3 e 4 concluídos e sincronizados em `origin/main`)

Toda a reconstrução limpa do zero do sistema exclusivo do **Dr. Douglas Vaz** (instância única, médico e administrador unificados na mesma conta e no mesmo `Painel profissional`, secretaria restrita ao escopo operacional e `Portal do paciente` isolado por titular) está concluída, validada e documentada:

1. **Histórico de entregas consolidadas**:
   - **Marco 1 (`1ac1369`)**: fundação Next.js 15 + React 19 + TypeScript estrito + Prisma 6.19 + Better Auth, tokens oficiais (`#0367A6`, `#023859`, `#0378A6`, `#049DBF`, `#F2F2F2`) sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari` auto-hospedadas, site institucional público, blog estruturado, RBAC puro, segurança da conta (`/painel/conta`) e cascas responsivas distintas (`Painel profissional` com sidebar recolhível `284px ↔ 76px` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica explícita (`/painel/conteudos*`, `/api/admin/articles*`) e painel institucional (`/painel/administracao` sem acesso a pacientes ou agenda).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A e solicitações de horário do paciente 5B sobre PostgreSQL 17 com `btree_gist`, 2 exclusion constraints GiST `[)`, 2 índices parciais de fila `PENDING`, motor puro `America/Sao_Paulo`, store transacional com `pg_advisory_xact_lock` + `Idempotency-Key` + `version`, 12 rotas `/api/medico/*` e `/api/paciente/*`, interfaces `/painel/agenda` e `/painel/acompanhamento`, todos os 6 módulos do catálogo ativos (`implemented: true`) e redirects `308` legados.
   - **Marco 4 (nesta sessão)**:
     - `scripts/check-privacy.mjs` (`npm run privacy:check`): inventário LGPD local somente leitura (`RepeatableRead` + `SET TRANSACTION READ ONLY`, fora do build de produção) reportando contagens agregadas, idade inteira em dias do registro mais antigo e 6 invariantes booleanas de consistência sem expor PII.
     - `scripts/apply-retention.mjs` (`npm run retention:apply`): rotina D3 com dry-run por padrão e execução via `--confirm RETENCAO` em banco loopback, expurgando artefatos efêmeros vencidos (`Session`, `Verification`, `ApiRateLimit`), transicionando `AppointmentRequest` pendentes vencidas para `EXPIRED` (`SYSTEM_EXPIRY`), registrando `AuditEvent(RETENTION_EPHEMERAL_PURGED)` e preservando `Appointment` (20 anos), `AppointmentRequest` (D7 pendente), `AuditEvent` (5 anos) e `Article`.
     - `scripts/local-bootstrap.sh`, `scripts/lib/bootstrap-env-check.mjs` e `scripts/migrate-deploy.mjs` (`npm run local:bootstrap` e `npm run db:migrate:deploy` com guarda loopback automática e carregamento seguro de `.env.local` sem exibir segredos nem criar contas padrão).
     - Ensaio D5 de backup e restauração (`pg_dump` → `douglas_vaz_restore_test` → conferência agregada `20/20` tabelas base e descarte) registrado em `docs/BACKUP_RESTORE.md`.
     - Ajuste factual em `src/app/privacidade/page.tsx` descrevendo os fluxos operacionais da agenda em tempo presente, mantendo o canal oficial do titular em confirmação.
     - `scripts/reconcile-clean-baseline.mjs` integrado ao `scripts/build.mjs` (autorizado pelo responsável) para limpar uma única vez o schema legado de out/nov no banco da Vercel antes de aplicar `20261216000000_init_foundation` e permanecer estritamente no-op (`clean_baseline_present`) em todos os deploys seguintes.

2. **Checks validados em 16/12/2026**:
   - `npm test`: **29/29** testes unitários aprovados (incluindo `tests/privacy-and-retention.test.mjs`).
   - `npm run typecheck`: saída `0`.
   - `npm run build:next`: compilado sem erros (43 rotas).
   - `npm run local:bootstrap`: concluído de ponta a ponta (6 etapas, saída `0`).
   - `npm run privacy:check`: **`ready`** (`readOnly: true`, 6/6 invariantes `true`).
   - `npm run retention:apply` e `npm run retention:apply -- --confirm RETENCAO`: aprovados.
   - Playwright `tests/e2e/public-and-identity.spec.ts` (desktop + mobile) aprovado após o ajuste em `/privacidade`, somando-se às suítes completas `e2e:account` (14/14), `e2e:scheduling` (19/19), `e2e:patient-booking` (12/12) e `e2e:frontend` (26/26).

---

## Próxima tarefa — Prontidão Institucional para Dados Reais e Evolução Pós-Fundação

Toda a baseline técnica e funcional prevista nos Marcos 1 a 4 está concluída. Os próximos passos dividem-se entre **confirmações institucionais obrigatórias do Dr. Douglas Vaz** (que nunca devem ser inventadas) e **melhorias técnicas opcionais de operação**:

1. **Publicação de dados institucionais confirmados pelo Dr. Douglas Vaz (pré-requisito para uso com pacientes reais)**:
   - Assim que o titular informar os dados oficiais:
     - Publicar o **canal oficial do titular para pedidos LGPD (D1)** em `src/app/privacidade/page.tsx` e atualizar `docs/PRIVACY.md` (§5 e §8) + testes de contrato.
     - Publicar canais oficiais de atendimento/endereço em `src/config/doctor.ts` e `src/app/contato/page.tsx`.
     - Publicar **CRM/RQE** e minibiografia acadêmica confirmada em `src/config/doctor.ts` e `src/app/sobre/page.tsx`.
     - Registrar decisão formal sobre **D7** (prazo de retenção de `AppointmentRequest` recusadas/retiradas/expiradas, proposta atual de 5 anos) em `docs/DECISIONS.md` e `docs/PRIVACY.md`.

2. **Aprimoramento técnico recomendado caso ainda não haja os dados institucionais acima**:
   - Expandir a cobertura Playwright de acessibilidade estrutural (`tests/e2e/a11y-structure.spec.ts`) sobre todas as rotas públicas e autenticadas (`/painel`, `/painel/agenda`, `/painel/conteudos*`, `/painel/administracao`, `/painel/acompanhamento` e `/painel/conta`), validando hierarquia de headings, landmarks ARIA, labels de formulários, foco por teclado, `aria-live` em feedbacks assíncronos e ausência de overflow em `320px`, `375px`, `768px`, `1024px` e `1440px`.
   - Adicionar no `Painel profissional` (`/painel/agenda` ou seção dedicada de pacientes para `DOCTOR`/`SECRETARY`) listagem operacional somente-leitura dos pacientes cadastrados (nome/e-mail mínimo de agendamento, sem prontuário clínico) e filtro por período/status na agenda conforme necessidade operacional da clínica.
