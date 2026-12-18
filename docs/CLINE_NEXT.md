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

## Registro da sessão atual — 18/12/2026 (release 6A/6C em produção; 6B sem assinatura eletrônica; contatos de apoio com consentimento em produção; 124/124 Unit; Playwright 62/62; scheduling 27/27)

1. **Por que esta sessão:** o responsável deu autorização expressa para push, PR, merge e deploy, esclareceu que **D1 já está implementada no painel** (preenchida pelo médico depois, persistida em `ClinicSettings`), decidiu que **não haverá assinatura eletrônica** na 6B (documento preenchido no sistema, impresso e assinado/carimbado fisicamente) e autorizou o item 1.7 (contatos de apoio autorizados pelo paciente). Foram executadas três frentes: (a) registro da decisão de 6B com notas de supersessão; (b) release da branch `feat/fase6-onda1` em `main` + verificação do deploy; (c) implementação e release dos contatos de apoio na branch `feat/contatos-apoio`.

2. **Entregue:**
   - **Decisão de 6B (docs):** nova entrada em `docs/DECISIONS.md`; notas datadas de supersessão em `docs/GATES_G1_G4.md` (§2.1, §3 e formulário §6), `docs/ROADMAP_CLINICAL.md` (§2.1, §3 Fase 6B e §4) e `docs/SECURITY.md` (histórico de 17/12 preservado; nenhum teste dependia de ICP-Brasil/Vidaas/PDF-A).
   - **Release 6A/6C:** `feat/fase6-onda1` mesclada em `main` (merge `3ed6aed`, pushed) e publicada; build de produção aplicou as migrations clínicas aditivas, validou `inspect-schema` 24/24 e concluiu `next build`. Verificação em `https://drdouglasvaz.vercel.app`: públicas 200, `/painel*` 307 → `/login`, APIs clínicas 401, CSP/HSTS ativos, `/privacidade` com a seção 5. Registro em `docs/INTEGRATIONS.md` e `docs/PROGRESS.md`.
   - **Contatos de apoio (Fase 6A, item 1.7):** `PatientSupportContact` (25ª tabela, migration aditiva `20261218120000_add_patient_support_contact`); módulo puro `src/modules/clinical/support-contact-content.mjs` (+ `.d.mts`) com três campos fixos (nome ≤ 120, relação opcional ≤ 60, telefone 8–20 dígitos), canonização JSON e `SUPPORT_CONTACT_CONSENT_VERSION = "1"`; store `src/modules/clinical/support-contacts-store.ts` (`server-only`, permissão `patient.support-contact` exclusiva de `PATIENT` com titularidade da sessão, AES-256-GCM com AAD `clinical:PatientSupportContact:<id>:contact`, consentimento explícito versionado, limite de 5 ativos, revogação aditiva versionada, auditoria `SUPPORT_CONTACT_CREATED`/`SUPPORT_CONTACT_REVOKED`/`SUPPORT_CONTACT_REVOKE_DENIED` sem PII, e `loadActiveSupportContactsForClinicalView` usada só por `summary-store.ts` e `record-export.ts`); rotas `GET/POST /api/paciente/support-contacts` e `POST /api/paciente/support-contacts/[id]/revoke` (origem canônica, corpo limitado, Zod `.strict()`, `consentAccepted: true` + versão vigente, rate limit `patient:support-contacts-write` 10/min, `no-store`); página `/painel/contatos-apoio` + `patient-support-contacts.tsx` (novo módulo `support-contacts` do portal, `mobilePriority: null`, ícone `support`); leitura somente leitura no resumo clínico e na cópia integral; `/privacidade` com o bullet “Contatos de apoio”.
   - **Testes:** `tests/support-contacts.test.mjs` (6 casos), `tests/panel-access.test.mjs` (portal do paciente com 5 módulos), `tests/clinical-export.test.mjs` (contagem 25 páginas/38 route handlers) e `tests/e2e/support-contacts.spec.ts` (paciente registra contato ativo e revogado; médico vê apenas o ativo no resumo com step-up; secretaria e médico recebem 403 na página e na API).
   - **Documentação:** `ROUTES.md`, `PERMISSIONS.md`, `PRIVACY.md` (tabela de dados + terceira nota datada), `SECURITY.md`, `ARCHITECTURE.md`, `DATABASE.md`, `UX_NAVIGATION.md`, `DECISIONS.md`, `INTEGRATIONS.md`, `PROGRESS.md` e este arquivo.

3. **Validação executada (local/loopback, identidades fictícias):** `db:migrate:deploy` + `db:inspect:schema` `ready` (25/25 tabelas); `npm test` **124/124**; `npx tsc --noEmit` exit 0; `NEXT_DIST_DIR=.next-build npm run build:next` exit 0 com as três rotas novas no manifesto (`tsconfig.json` restaurado); Playwright completo **62/62** (7,6 min, desktop e mobile); `npm run e2e:scheduling -- --confirm E2E` com `failedChecks: []`; `scheduling:check` e `privacy:check` em `ready`. **Bug real corrigido no caminho:** `parseSupportContactCanonicalContent` rejeitava `relationship` vazia (campo opcional) e derrubava a listagem — corrigido com caso de regressão no teste. **Produção (após o deploy):** públicas 200, `/painel/contatos-apoio` 307 → `/login`, `GET /api/paciente/support-contacts` 401, `POST` sem origem 403, `/privacidade` exibindo “Contatos de apoio”. **Não executado:** `e2e:account` (código de conta intocado).


4. **Regra que não pode ser perdida:** produção com dados reais de saúde continua condicionada a D1 preenchida pelo médico (checklist 3/3 em `/painel/administracao/configuracoes`) e às credenciais em segredo de ambiente de Production (`CLINICAL_ENCRYPTION_KEY` + `CLINICAL_ENCRYPTION_KEY_VERSION`, `PRIVATE_STORAGE_PROVIDER=vercel-blob`, `BLOB_READ_WRITE_TOKEN` ou `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`); sem elas prontuário, resumo, cofre, contatos de apoio e cópia integral respondem `503`/`ENCRYPTION_UNAVAILABLE` (falha fechado). `.env.local` contém `CLINICAL_ENCRYPTION_KEY` fictícia e storage `local` — nunca versionar nem copiar para o chat; storage `local` é recusado em produção. **Banco local:** cluster `~/.local/share/douglas-vaz-pg17` em `127.0.0.1:5433`; `npm run dev` sobe cluster + `next dev` (um único `next dev` por diretório `.next`). Playwright exige host canônico `http://localhost:3000` (com `E2E_BASE_URL=http://127.0.0.1:3000` o login responde 403) e `NODE_OPTIONS="--dns-result-order=ipv4first"`; com servidor rodando, `E2E_REUSE_SERVER=1`. `e2e:scheduling` exige servidor local em `:3000`. Continua valendo: `loading.tsx` não pode existir acima nem dentro de rotas `/[id]` que usam `notFound()`; HSTS só em `security-headers.mjs` gateado por `VERCEL_ENV`; E2E cria dados fictícios que permanecem no banco local; step-up 5/15 min, upload do paciente 10/min, login 5/min por IP, contatos de apoio 10/min por ator, `scheduling:mutate` 10/min, resumo 30/min e cópia integral 10/min (≥60 s entre Playwright → `e2e:scheduling` → `e2e:account`; `e2e:account` mantém `.e2e-account.lock` por 16 min). Orçamento da cópia: 3 MiB e 20 arquivos embutidos. Contatos de apoio: máximo 5 ativos por paciente; `relationship` é opcional (string vazia é válida no canônico).

5. **Estado de Git (ao encerrar):** `main` em `488f5da` (merge de `feat/contatos-apoio`) e `feat/fase6-onda1` já mesclada; `feat/contatos-apoio` publicada; deploy de produção concluído e verificado. Sem pendências de merge.

---

## Próxima tarefa — Fase 6B imprimível (sem assinatura eletrônica) e, depois, 6D/6E/6F

**Contexto:** todas as rotas de 6A/6C e os contatos de apoio estão em produção (`main` = `488f5da`). O responsável decidiu que a 6B **não terá assinatura eletrônica**: o médico preenche o documento no sistema, imprime e assina/carimba fisicamente (sem ICP-Brasil, sem Memed, sem PDF/A assinado) — decisão registrada em `docs/DECISIONS.md` e `docs/ROADMAP_CLINICAL.md` §3 (Fase 6B).

1. **Fase 6B imprimível (executável localmente, sem credencial externa):** alinhar com o responsável quais tipos entram primeiro (receita simples, controle especial C1, atestado, pedido de exames, laudo — `docs/ROADMAP_CLINICAL.md` §3), modelar os documentos emitidos (schema novo + migration aditiva), gerar **documento imprimível** (HTML/layout de impressão, sem biblioteca de PDF nova), permitir arquivar o emitido em `PrivateDocument` com `kind: "ISSUED_DOCUMENT"` (tipo já suportado em DTO, UI, leitura clínica e cópia integral) e nunca afirmar validade eletrônica. Reaproveitar os padrões de RBAC/step-up/auditoria da 6A.
2. **Fases 6D (telemedicina), 6E (lembretes) e 6F (escalas/recibos):** seguem em `docs/ROADMAP_CLINICAL.md` e dependem de provedor externo (WebRTC/mensageria), DPA (D4) e revisão de CSP.
3. **Operação:** conferir em Production os segredos clínicos (`CLINICAL_ENCRYPTION_KEY`, `PRIVATE_STORAGE_PROVIDER`, credencial do Vercel Blob) e o preenchimento de D1 pelo médico; repetir Playwright + `e2e:scheduling` + `e2e:account` antes de qualquer mudança de infraestrutura.
4. **Pendências registradas:** `e2e:account` não foi executado nas últimas sessões (código de conta intocado); branch remota antiga `origin/feat/scheduling-outcomes` (commit `49a7b34`, 16/12) parece supersedida pelos desfechos já em `main` — verificar e apagar; `.e2e-account.lock` órfão no diretório (ignorado pelo Git).

**Estado de referência:** `main` em `488f5da` com deploy verificado; `npm test` **124/124**, typecheck 0, build limpo, Playwright **62/62** (desktop + mobile), `e2e:scheduling` **27/27** (`failedChecks: []`), `db:inspect:schema` `ready` (25/25 tabelas), `scheduling:check` e `privacy:check` `ready`.
