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

## Registro da sessão atual — 17/12/2026 (Fase 6C: leitura clínica do cofre privado pelo médico; 106/106 Unit; Playwright 60/60; scheduling 27/27; sem merge e sem deploy)

1. **Por que esta sessão:** a “Próxima tarefa” do handoff (PR para `main` e 6B ICP-Brasil) estava bloqueada, respectivamente, por autorização explícita e credencial contratada. Na avaliação de estado foi verificada uma lacuna real entre documentação e código: `docs/PERMISSIONS.md` e `docs/ROADMAP_CLINICAL.md` §4 declaravam o cofre privado (6C) acessível ao médico via `clinical.read`, mas `src/modules/clinical/documents-store.ts` só implementava o lado do paciente — exames enviados em `/painel/documentos` não podiam ser listados nem baixados pelo médico. O responsável autorizou commit/push na branch `feat/fase6-onda1`; merge em `main` e deploy continuam fora do escopo.

2. **Entregue (fecha o ciclo 6C entre paciente e médico, sem migration/dependência):**
   - **Domínio:** `listPatientDocumentsForDoctor` (metadados por allowlist, sem `storageKey`) e `openPatientDocumentForDoctor` (`clinical.read` exclusivo de `DOCTOR` + sessão fresca do Gate G4-A via `isClinicalStepUpFresh`; documento inexistente → `NOT_FOUND` auditado `PRIVATE_DOCUMENT_DOWNLOAD_DENIED`; download auditado `PRIVATE_DOCUMENT_DOWNLOADED` com `source: DOCTOR_DOCUMENT_DOWNLOAD`, sem PII/texto clínico).
   - **HTTP:** `GET /api/clinical/patients/[patientId]/documents` (UUID validado, rate limit `clinical:patient-document-list` 120/min, `no-store`) e `GET /api/clinical/documents/[id]/download` (rate limit `clinical:document-download` 60/min, `Content-Disposition: attachment`, `nosniff`, `private, no-store`, sem `patientId` do cliente); `clinicalDocumentErrorResponse` em `src/server/http/clinical-route.ts`, `500 INTERNAL_ERROR` genérico sem detalhe interno.
   - **UI:** seção “Documentos privados do paciente” (`src/components/clinical/doctor-patient-documents.tsx`) em `/painel/prontuarios?paciente=<id>`, sem item novo de menu/módulo; download por `fetch` autenticado + objeto local; em `403 STEP_UP_REQUIRED` o `ClinicalStepUpForm` existente retoma o download pendente.
   - **Testes:** novo `tests/clinical-documents-doctor.test.mjs` (4 casos); `tests/e2e/patient-documents.spec.ts` ampliado em desktop e mobile (médico com step-up, bytes `%PDF-`, cabeçalhos, sem UUID no corpo; negativas 403 de secretaria/paciente nas duas rotas); `tests/e2e/scheduling-and-portal.spec.ts` “desfechos operacionais” agora chama `prepareLocalStaffMutationWindow` antes das mutações (mesmo padrão dos outros testes do spec) para não colidir com o bucket `scheduling:mutate` (10/min) consumido pelo fluxo integrado anterior — ajuste apenas de fixture local.
   - **Documentação:** `ROUTES.md`, `PERMISSIONS.md`, `SECURITY.md`, `ARCHITECTURE.md`, `UX_NAVIGATION.md`, `DECISIONS.md`, `PROGRESS.md` e este arquivo.

3. **Validação executada (local/loopback, identidades fictícias):** `npm test` **106/106**; `npm run typecheck` exit 0; `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` exit 0 (as duas rotas no manifesto; `tsconfig.json` revertido com `git checkout`); `E2E_CONFIRM=E2E E2E_REUSE_SERVER=1 npm run e2e:frontend` **60/60** (7.0 min, desktop + mobile, `EXIT=0`); `npm run e2e:scheduling -- --confirm E2E` **27/27** (`failedChecks: []`); `db:inspect:schema`, `scheduling:check` e `privacy:check` em `ready`. **Não executado:** `e2e:account` (código de conta intocado; lock local de 16 min), PR para `main`, merge e deploy.

4. **Regra que não pode ser perdida:** nada desta branch vai para produção sem autorização explícita do responsável; `/privacidade` anuncia a base legal de saúde porque a Fase 6A existe em código, mas a operação com dados reais depende de D1 preenchida, credenciais de criptografia/storage em segredo de ambiente e autorização de deploy. `.env.local` contém `CLINICAL_ENCRYPTION_KEY` fictícia, `CLINICAL_ENCRYPTION_KEY_VERSION=1` e `PRIVATE_STORAGE_PROVIDER=local` — nunca versionar nem copiar para o chat; em produção o storage `local` é recusado e sem credencial o adapter falha fechado. Continua valendo: `loading.tsx` não pode existir acima nem dentro de rotas `/[id]` que usam `notFound()` (`/painel/conteudos/[id]` e `/painel/prontuarios/[id]`); HSTS só em `security-headers.mjs` gateado por `VERCEL_ENV`; **nunca** rodar um segundo `next dev` no mesmo diretório `.next`; E2E cria prontuários/documentos/consultas fictícias que permanecem no banco local (prontuário finalizado é imutável por desenho); step-up limita 5/15 min, upload do paciente 10/min, login 5/min por IP e `scheduling:mutate` 10/min por ator (deixar ≥60 s entre Playwright → `e2e:scheduling` → `e2e:account`; `e2e:account` mantém `.e2e-account.lock` por 16 min). Specs do staff devem filtrar pela busca exata quando a tabela paginar 50 linhas, specs que dependem de sessão sem step-up não devem compartilhar o `storageState` do fluxo clínico, e o `403` esperado do gate no download do médico é o único registro de console tolerado no spec (`allowedGateConsoleEntry`).

5. **Estado de Git (ao encerrar):** commits desta sessão (feature 6C clínica + testes + docs) na branch `feat/fase6-onda1`, push para `origin/feat/fase6-onda1`; `main` permanece em `6c009d9`, sem merge e sem deploy.

---

## Próxima tarefa — 6B (assinatura ICP-Brasil) condicionada a credencial e PR para `main` somente com autorização

**Contexto:** Gates G1–G4 liberados; branch `feat/fase6-onda1` com fundação 6C (API + UI do paciente e **leitura clínica do cofre pelo médico**), domínio 6A + HTTP/UI do prontuário, evidência autenticada local do PEP e **regressão completa verde** (Playwright 60/60, `e2e:scheduling` 27/27, `npm test` 106/106, typecheck 0, build limpo, `privacy:check`/`scheduling:check`/schema `ready`). Nada mesclado em `main` nem publicado.

1. **PR para `main`:** somente após autorização explícita do responsável (ação remota); usar o resumo da regressão verde desta sessão como evidência.
2. **6B — assinatura ICP-Brasil (PDF/A + Vidaas/BirdID)** somente após credencial contratada: adapter em `src/providers/signature/` com falha fechado sem credencial; proibido “assinatura caseira”; a emissão deve gravar `PrivateDocument` com `kind: "ISSUED_DOCUMENT"` (já suportado pelo DTO, pela lista do cofre do paciente e pela leitura clínica do médico), com auditoria sem PII.
3. **Antes de qualquer deploy:** confirmação do responsável; D1 preenchida pelo titular (checklist 3/3); `CLINICAL_ENCRYPTION_KEY` e `BLOB_READ_WRITE_TOKEN` somente em segredos da Vercel; repetir Playwright completo + `e2e:scheduling`/`e2e:account` no ambiente alvo local.

**Estado de referência:** branch `feat/fase6-onda1`, `npm test` **106/106**, typecheck 0, build seguro limpo, Playwright completo **60/60** (desktop + mobile, 7.0 min), `e2e:scheduling` **27/27** (`failedChecks: []`), `db:inspect:schema` `ready` (24/24 tabelas), `scheduling:check` e `privacy:check` `ready`; `.env.local` com chave clínica fictícia e storage `local`. Push da branch autorizado e executado nesta sessão; merge em `main` e deploy aguardam autorização do responsável.
