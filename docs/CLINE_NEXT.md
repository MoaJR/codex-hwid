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

## Registro da sessão atual — 18/12/2026 (Fase 6A: conteúdo dos documentos privados embutido na cópia integral; 118/118 Unit; Playwright 60/60; scheduling 27/27; sem merge e sem deploy)

1. **Por que esta sessão:** a “Próxima tarefa” do handoff (PR para `main` e Fase 6B ICP-Brasil) continuava bloqueada por autorização explícita e credencial contratada. Na avaliação de estado, o responsável escolheu entre as duas pendências registradas a de maior valor e menor risco: a cópia integral do prontuário trazia apenas **metadados** dos documentos privados, embora `docs/PRIVACY.md` §5 prometa “acesso e cópia integral e legível do prontuário e dos documentos emitidos”. A outra pendência (contatos de apoio com consentimento do titular no portal) ficou registrada para avaliação posterior. Sem migration, sem dependência nova, sem rota nova, sem item de menu novo e sem coleta de dado pessoal nova; commit/push autorizados na branch `feat/fase6-onda1`, sem PR, merge ou deploy.

2. **Entregue:**
   - **Módulo puro:** `src/modules/clinical/record-export-format.mjs` (+ `.d.mts`) — `RECORD_EXPORT_EMBEDDABLE_MIME_TYPES` (PDF/JPEG/PNG), `RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES` (3 MiB de bytes crus), `RECORD_EXPORT_EMBED_MAX_DOCUMENTS` (20) e `RECORD_EXPORT_EMBED_SKIP_LABELS` (`SIZE_LIMIT`, `DOCUMENT_LIMIT`, `STORAGE_UNAVAILABLE`); tabela de documentos com coluna “Conteúdo” e seção “Arquivos embutidos nesta cópia” (imagens em `<img src="data:…">`, PDFs em `<a href="data:application/pdf;base64,…" download="documento-NN.pdf">`); base64 em alfabeto estrito, allowlist de MIME, sem `<script>`/`<link>`/recurso externo e sem `storageKey`, nome original ou UUID.
   - **Domínio:** `src/modules/clinical/record-export.ts` — `buildDocumentExports` lê sequencialmente via `readPrivateObject` com teto rígido (`readBoundedPrivateBytes` cancela o stream ao exceder o orçamento), confere `sha256HexBytes` e `detectPrivateDocumentMimeType` antes de embutir (`409 INTEGRITY_MISMATCH` em divergência), não bloqueia a cópia quando o arquivo está ausente (`STORAGE_UNAVAILABLE`) e mantém as garantias anteriores (`clinical.read` exclusivo de `DOCTOR`, sessão fresca G4-A, `503 ENCRYPTION_UNAVAILABLE`, um único `PATIENT_RECORD_EXPORTED` sem texto clínico, PII, IP ou payload).
   - **UI:** só o texto de `src/components/clinical/record-export-button.tsx` mudou (documentos embutidos até o limite; acima dele, metadados).
   - **Testes:** novas asserções em `tests/clinical-export.test.mjs` (módulo puro e domínio) e E2E ampliado em `tests/e2e/clinical-record-flow.spec.ts` (paciente envia PDF fictício pelo cofre, médico exporta e o HTML contém `data:application/pdf;base64`, `download="documento-NN.pdf"` e a seção de arquivos embutidos, sem `storageKey`/`private-documents/`/nome original).
   - **Documentação:** `ROUTES.md`, `PRIVACY.md` (segunda nota datada, sem reescrever §5), `SECURITY.md`, `PERMISSIONS.md`, `ARCHITECTURE.md`, `UX_NAVIGATION.md`, `DECISIONS.md`, `PROGRESS.md` e este arquivo.

3. **Validação executada (local/loopback, identidades fictícias):** `npm test` **118/118**; `npx tsc --noEmit` exit 0; `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` exit 0 (`tsconfig.json` inalterado); Playwright completo **60/60** (7,3 min, desktop e mobile, com `next dev` local em `:3000` e `E2E_REUSE_SERVER=1`); `npm run e2e:scheduling -- --confirm E2E` com `failedChecks: []`; `db:inspect:schema`, `scheduling:check` e `privacy:check` em `ready`. **Não executado:** `e2e:account` (código de conta intocado), PR para `main`, merge e deploy.

4. **Regra que não pode ser perdida:** nada desta branch vai para produção sem autorização explícita do responsável; `/privacidade` anuncia a base legal de saúde porque a Fase 6A existe em código, mas a operação com dados reais depende de D1 preenchida, credenciais de criptografia/storage em segredo de ambiente e autorização de deploy. `.env.local` contém `CLINICAL_ENCRYPTION_KEY` fictícia, `CLINICAL_ENCRYPTION_KEY_VERSION=1` e `PRIVATE_STORAGE_PROVIDER=local` — nunca versionar nem copiar para o chat; em produção o storage `local` é recusado e sem credencial o adapter falha fechado. **Banco local:** o cluster `~/.local/share/douglas-vaz-pg17` atende em `127.0.0.1:5433`; `npm run dev` sobe cluster + `next dev` (um único `next dev` por diretório `.next`). O Playwright precisa do host canônico `http://localhost:3000` (com `E2E_BASE_URL=http://127.0.0.1:3000` o login responde `403` por origem canônica) e de `NODE_OPTIONS="--dns-result-order=ipv4first"`; com servidor já rodando, usar `E2E_REUSE_SERVER=1`. `e2e:scheduling` exige servidor local em `:3000`. Continua valendo: `loading.tsx` não pode existir acima nem dentro de rotas `/[id]` que usam `notFound()`; HSTS só em `security-headers.mjs` gateado por `VERCEL_ENV`; E2E cria prontuários/resumos/documentos/consultas fictícias que permanecem no banco local (prontuário finalizado é imutável por desenho); step-up limita 5/15 min, upload do paciente 10/min, login 5/min por IP, `scheduling:mutate` 10/min por ator, o resumo `clinical:patient-summary-write` 30/min e a cópia integral `clinical:patient-export` 10/min (deixar ≥60 s entre Playwright → `e2e:scheduling` → `e2e:account`; `e2e:account` mantém `.e2e-account.lock` por 16 min). Orçamento da cópia: 3 MiB de bytes crus e 20 arquivos embutidos; acima disso o documento fica com metadados e motivo explícito; divergência de `sha256`/MIME do arquivo falha fechado (`409`).

5. **Estado de Git (ao encerrar):** commits desta sessão (documentos embutidos na cópia integral + testes + docs) na branch `feat/fase6-onda1`, push para `origin/feat/fase6-onda1`; `main` permanece em `6c009d9`, sem merge e sem deploy.

---

## Próxima tarefa — contatos de apoio no portal, 6B (ICP-Brasil) condicionada a credencial e PR para `main` somente com autorização

**Contexto:** Gates G1–G4 liberados; branch `feat/fase6-onda1` com fundação 6C (API + UI do paciente e leitura clínica do cofre pelo médico), Fase 6A completa em código (prontuário, resumo clínico longitudinal com step-up, vínculo idempotente do prontuário com a consulta e **cópia integral do prontuário em HTML autenticado com o conteúdo dos documentos privados embutido**) e **regressão completa verde** (Playwright 60/60, `e2e:scheduling` 27/27, `npm test` 118/118, typecheck 0, build limpo, `privacy:check`/`scheduling:check`/schema `ready`). Nada mesclado em `main` nem publicado.

1. **Contatos de apoio autorizados pelo paciente (pendência 6A):** exige fluxo de consentimento do titular no portal. Proposta: migration aditiva `PatientSupportContact` (envelope AES-256-GCM com AAD próprio, consentimento com data/versão, revogação), nova permissão em `policy.mjs`, `GET/POST /api/paciente/support-contacts` (+ revogação) com titularidade derivada da sessão, seção no portal do paciente, leitura somente leitura no resumo clínico e na cópia integral, atualização de `DATABASE.md` (25 tabelas), `PERMISSIONS.md`, `PRIVACY.md`/`/privacidade` (dado pessoal de terceiro) e `scripts/inspect-schema.mjs`. Confirmar com o responsável campos, retenção e texto de consentimento antes de coletar.
2. **PR para `main`:** somente após autorização explícita do responsável (ação remota); usar o resumo da regressão verde desta sessão como evidência.
3. **6B — assinatura ICP-Brasil (PDF/A + Vidaas/BirdID)** somente após credencial contratada: adapter em `src/providers/signature/` com falha fechado sem credencial; proibido “assinatura caseira”; a emissão deve gravar `PrivateDocument` com `kind: "ISSUED_DOCUMENT"` (já suportado pelo DTO, pela lista do cofre do paciente, pela leitura clínica do médico e pela cópia integral), com auditoria sem PII.
4. **Antes de qualquer deploy:** confirmação do responsável; D1 preenchida pelo titular (checklist 3/3); `CLINICAL_ENCRYPTION_KEY` e `BLOB_READ_WRITE_TOKEN` somente em segredos da Vercel; repetir Playwright completo + `e2e:scheduling`/`e2e:account` no ambiente alvo local.
5. **Pendências registradas (fora do escopo acima):** Fase 6D (telemedicina), 6E (lembretes) e 6F (escalas/recibos) seguem no `docs/ROADMAP_CLINICAL.md`; o PDF embutido na cópia é link de download offline (não há renderização de PDF dentro do HTML, por ausência de dependência nova e por limite de navegador).

**Estado de referência:** branch `feat/fase6-onda1`, `npm test` **118/118**, typecheck 0, build seguro limpo, Playwright completo **60/60** (desktop + mobile, 7,3 min), `e2e:scheduling` **27/27** (`failedChecks: []`), `db:inspect:schema` `ready` (24/24 tabelas), `scheduling:check` e `privacy:check` `ready`; `.env.local` com chave clínica fictícia, storage `local` e banco local em `127.0.0.1:5433`. Push da branch autorizado e executado nesta sessão; merge em `main` e deploy aguardam autorização do responsável.
