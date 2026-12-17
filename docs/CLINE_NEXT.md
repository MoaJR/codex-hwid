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

## Registro da sessão atual — 17/12/2026 (Gates G1–G4 registrados + Fundação 6C + Domínio 6A na branch `feat/fase6-onda1`; sem deploy)

1. **Por que esta sessão:** o responsável autorizou expressamente o desenvolvimento das fases G1–G4 e respondeu ao dossiê indicando que dados dependentes de confirmação do titular ficam em `/painel/administracao/configuracoes` para preenchimento posterior. O agente explicitou que autorização ≠ fechamento dos gates e pediu confirmação do pacote de decisões; o responsável confirmou (evidência: mensagens no chat de 17/12/2026) o pacote recomendado **em branch/PR, sem deploy até nova autorização**.

2. **Decisões registradas e guarda liberada (`d7b7cee`):**
   - **D7** aprovada como redigida (5 anos, `automaticPurge: false`; `scripts/apply-retention.mjs` → `status: "approved"`, `retentionYears: 5`).
   - **G2/D8** aprovada (aditivo Art. 11, II, “f” transcrito em `docs/PRIVACY.md` §5/§8; **não publicado** em `/privacidade`).
   - **G3** = PDF/A próprio + certificado em nuvem (Vidaas/BirdID) + storage privado Vercel Blob.
   - **G4** = A (reautenticação recente / *fresh session*, janela de 15 min).
   - **G1** liberado para desenvolvimento; **D1** pendente do titular no painel (checklist 3/3, único bloqueio para dados reais em produção).
   - `docs/ROADMAP_CLINICAL.md` §2.1 → gates **Fechado**; `docs/GATES_G1_G4.md` §6 preenchido; `tests/clinical-gates.test.mjs` exige status coerente, formulário preenchido e `/privacidade` só anuncia dados de saúde quando a Fase 6A existir no código; `tests/privacy-and-retention.test.mjs` exige D7/D8 aprovadas.

3. **Onda 1 entregue na branch `feat/fase6-onda1` (3 commits, sem merge em `main`):**
   - **6C fundação (`2e73269`):** `crypto.mjs` (AES-256-GCM, AAD, keyVersion, sha256, chave só do ambiente), `document-files.mjs` (magic bytes PDF/JPEG/PNG, 10 MiB, chave opaca), `storage-config.mjs` + `src/providers/storage/private-storage.ts` (Vercel Blob privado; `local` só em dev; produção sem credencial → `null`), `PrivateDocument` + migration `20261217190000_add_private_document`, `documents-store.ts`, `POST/GET /api/paciente/documents` e `GET /api/paciente/documents/[id]/download`; política `patient.document` (próprio paciente) e `clinical.read`/`clinical.write` (só `DOCTOR`); `@vercel/blob@^2.9.0`.
   - **6A domínio (`7d3311d`):** `ClinicalEncounterStatus`, `Session.clinicalStepUpAt`, `PatientClinicalSummary`, `ClinicalEncounter`, `ClinicalEncounterAddendum` + migration `20261217200000_add_clinical_encounters`; `encounter-content.mjs`, `step-up.mjs`, `encounters-store.ts` (versão otimista, criptografia com AAD, `contentSha256` reverificado, `FINALIZED` imutável, adendos, auditoria sem texto clínico), `POST /api/clinical/step-up`.
   - **Testes:** `tests/clinical-foundation.test.mjs`, `tests/clinical-encounters.test.mjs`, `tests/role-matrix.test.mjs` (+1).
   - **Banco local:** migrations aplicadas, `db:inspect:schema` `ready` com **24/24 tabelas**.

4. **Regra que não pode ser perdida:** nada desta branch vai para produção sem autorização explícita do responsável (`scripts/build.mjs` roda `prisma migrate deploy` em `VERCEL_ENV=production`). `/privacidade` continua declarando “Sem prontuário eletrônico neste marco” até a Fase 6A ter UI/API em operação; só então a seção pública aprovada em D8 entra. Continua valendo: `loading.tsx` não pode existir acima nem dentro de `/painel/conteudos/[id]`; HSTS só em `security-headers.mjs` gateado por `VERCEL_ENV`.

5. **Validação executada nesta sessão (branch):** `npm test` **94/94**; `npm run typecheck` exit 0; `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` exit 0 (`tsconfig.json` revertido); `npm run db:validate`, `npm run db:migrate:deploy`, `npm run db:inspect:schema` ok. **Não executado:** Playwright desta branch (depende de reiniciar o servidor local com as novas envs de criptografia/storage se for testar upload/prontuário), merge, push em `main` e deploy.

6. **Estado de Git:** `main` = `origin/main` (`6c009d9`); branch `feat/fase6-onda1` com 3 commits à frente (`d7b7cee`, `2e73269`, `7d3311d`). Push da branch (preview) aguarda decisão do responsável.

---


## Próxima tarefa — Continuar a Onda 1 na branch feat/fase6-onda1 (sem deploy até autorização)

**Contexto:** Gates G1–G4 liberados em 17/12/2026; main = origin/main (6c009d9) e a branch feat/fase6-onda1 tem 3 commits (decisões, 6C fundação, 6A domínio). Nada foi mesclado nem publicado. Deploy depende de autorização do responsável.

1. **6A — API HTTP e UI do prontuário (/painel/prontuarios, só DOCTOR):**
   - Rotas /api/clinical/encounters (POST criar, GET listar por patientId validado), /api/clinical/encounters/[id] (GET abrir com step-up, PATCH salvar rascunho, POST finalizar) e /api/clinical/encounters/[id]/addendums (POST), todas com validateCanonicalOrigin, getVerifiedActor, clinical.read/clinical.write, rate limit, Zod .strict(), allowlist e erros estáveis (STEP_UP_REQUIRED → UI pede reautenticação via POST /api/clinical/step-up).
   - Módulo prontuarios em PANEL_MODULES (roles: [DOCTOR], implemented: true) + loading.tsx em route group escopado (nunca acima de conteudos/[id]), atalho “Abrir prontuário” no AppointmentInspectDrawer, estados vazio/erro/loading, acessibilidade e mobile.
   - **Ao ativar o módulo:** /privacidade publica a seção aprovada em D8 (Art. 11, II, “f”, “tutela da saúde”) e retira “Sem prontuário eletrônico neste marco”; o tests/clinical-gates.test.mjs já cobre a transição.
   - Testes: unit/contrato + Playwright desktop/mobile com identidades fictícias; atualizar contagens de módulos em tests/panel-access.test.mjs; atualizar docs/UX_NAVIGATION.md, ROUTES.md, PERMISSIONS.md, DATABASE.md.
2. **6C — UI do paciente (/painel/documentos):** módulo no portal consumindo POST/GET /api/paciente/documents e o download; estados e testes. Para testes locais, definir CLINICAL_ENCRYPTION_KEY (base64 de 32 bytes) e PRIVATE_STORAGE_PROVIDER=local somente em .env.local — nunca commitar valores.
3. **6B — documentos assinados (PDF/A + Vidaas/BirdID)** somente após credencial contratada; adapter em src/providers/signature/, falha fechado sem credencial; proibido “assinatura caseira”.
4. **Antes de qualquer deploy:** confirmação do responsável; D1 preenchida pelo titular no painel (checklist 3/3); CLINICAL_ENCRYPTION_KEY e BLOB_READ_WRITE_TOKEN somente em segredos da Vercel (produção/preview); Playwright completo + e2e:scheduling/e2e:account; PR para main.

**Estado de referência:** branch feat/fase6-onda1 (3 commits à frente de main), npm test **94/94**, typecheck 0, build limpo, db:inspect:schema ready com 24/24 tabelas em PostgreSQL local. Push da branch (preview) e merge/deploy aguardam autorização do responsável.
