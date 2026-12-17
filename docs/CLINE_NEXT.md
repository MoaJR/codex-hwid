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

## Registro da sessão atual — 17/12/2026 (Fase 6C UI do paciente + evidência autenticada do PEP em local na branch `feat/fase6-onda1`; sem merge e sem deploy)

1. **Por que esta sessão:** seguindo o handoff anterior, foram executados os itens 1 e 2 da “Próxima tarefa”: UI do cofre privado do paciente (`/painel/documentos`) e evidência autenticada completa do PEP em ambiente local. O responsável autorizou commit/push na branch `feat/fase6-onda1`; merge em `main` e deploy continuam fora do escopo.

2. **Entregue no código (Fase 6C — UI do paciente):**
   - **Navegação:** módulo `documents` (`Meus documentos`, `/painel/documentos`) em `PANEL_MODULES` com `experience: "patient"`, `patientGroup: "Meu acompanhamento"`, `roles: [PATIENT]`, `mobilePriority: 3`, `implemented: true`; ícone monoline `documents` em `src/components/dashboard/icons.tsx` e `PanelIconName` (`panel-access.d.mts`). O paciente passa a 4 módulos; no mobile a barra inferior mostra `Início`, `Agenda` (`Meus atendimentos`), `Documentos` + `Mais`, e `Minha conta e segurança` fica no drawer.
   - **Guard:** `requirePatientDocumentPage()` em `src/server/auth/guards.ts` exige `patient.document` com `patientUserId: actor.userId` e redireciona para `/painel`.
   - **Página/componente:** `src/app/painel/documentos/page.tsx` + `loading.tsx` (`PanelLoadingSkeleton`); `src/components/clinical/patient-documents-workspace.tsx` (upload `multipart/form-data` para `POST /api/paciente/documents` com limite/tipos importados de `document-files.mjs`, lista sem UUID/nome original, download autenticado por `fetch` + objeto local com nome `documento-AAAA-MM-DD-HHmm.ext`, estados vazio/erro/sucesso/ocupado, `role="alert"`, `aria-live`, `aria-busy`, `aria-invalid`/`aria-describedby`). CSS `.field-input[type="file"]` em `globals.css` só com tokens.

3. **Entregue no ambiente/teste (evidência do PEP em local):** `.env.local` (gitignored, sem exibir valores) recebeu `CLINICAL_ENCRYPTION_KEY` fictícia (base64 de 32 bytes), `CLINICAL_ENCRYPTION_KEY_VERSION=1` e `PRIVATE_STORAGE_PROVIDER=local`; o `next dev --turbopack` local foi reiniciado uma única vez. Novo `tests/e2e/clinical-record-flow.spec.ts` cobre reautenticação (Gate G4-A) → preencher → salvar rascunho (versão incrementa) → finalizar com confirmação (somente leitura) → adendo (201) → `PATCH` em prontuário finalizado com `409 IMMUTABLE_ENCOUNTER`. Novo `tests/e2e/patient-documents.spec.ts` cobre o cofre do paciente (validação acessível de tipo, upload 201, download 200 com `attachment`/`nosniff`/`private, no-store` e bytes `%PDF-`, negativa de titular/secretaria em navegação, página e API).

4. **Testes/validação executados:** `npm test` **102/102** (novo `tests/patient-documents-ui.test.mjs`; `panel-access` e `site-states-and-discovery` atualizados); `npm run typecheck` exit 0; build seguro (`NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`) exit 0 com `/painel/documentos` no manifesto e `tsconfig.json` revertido; Playwright local com identidades fictícias (`E2E_CONFIRM=E2E E2E_REUSE_SERVER=1`): `tests/e2e/patient-documents.spec.ts` **4/4**, `tests/e2e/clinical-record-flow.spec.ts` **2/2**, `tests/e2e/clinical-record.spec.ts` **4/4** + `tests/e2e/shells-and-roles.spec.ts` **6/6** (10/10 juntos, inclui 320 px do portal do paciente) e `tests/e2e/a11y-structure.spec.ts` **6/6** (inclui `/painel/documentos`). **Não executado:** suíte Playwright inteira, `e2e:scheduling`, `e2e:account`, `privacy:check`, merge e deploy.

5. **Regra que não pode ser perdida:** nada desta branch vai para produção sem autorização explícita do responsável; `/privacidade` anuncia a base legal de saúde porque a Fase 6A existe em código, mas a operação com dados reais depende de D1 preenchida, credenciais de criptografia/storage em segredo de ambiente e autorização de deploy. `.env.local` passou a conter `CLINICAL_ENCRYPTION_KEY` fictícia, `CLINICAL_ENCRYPTION_KEY_VERSION=1` e `PRIVATE_STORAGE_PROVIDER=local` — nunca versionar nem copiar para o chat; em produção o storage `local` é recusado e sem credencial o adapter falha fechado. Continua valendo: `loading.tsx` não pode existir acima nem dentro de rotas `/[id]` que usam `notFound()` (`/painel/conteudos/[id]` e `/painel/prontuarios/[id]`); HSTS só em `security-headers.mjs` gateado por `VERCEL_ENV`; **nunca** rodar um segundo `next dev` no mesmo diretório `.next` (para carregar `.env.local` novo, encerre e suba um único servidor). E2E cria prontuários/documentos fictícios que permanecem no banco local (prontuário finalizado é imutável por desenho); step-up limita 5/15 min e upload do paciente 10/min, e os specs aguardam `Retry-After` quando recebem `429`.

6. **Estado de Git (ao encerrar):** commits da Fase 6C UI + evidência do PEP + docs na branch `feat/fase6-onda1`, push para `origin/feat/fase6-onda1`; `main` permanece em `6c009d9`, sem merge.

---

## Próxima tarefa — regressão completa antes do PR e 6B (assinatura ICP-Brasil) condicionada a credencial

**Contexto:** Gates G1–G4 liberados; branch `feat/fase6-onda1` com fundação 6C (API + UI do paciente em `/painel/documentos`), domínio 6A + HTTP/UI do prontuário e evidência autenticada local do PEP (rascunho → finalização → adendo → `409 IMMUTABLE_ENCOUNTER`). Nada mesclado em `main` nem publicado.

1. **Regressão completa antes do PR:** com o servidor local único ativo e identidades fictícias, executar `npm run e2e:frontend` (suíte completa), `npm run e2e:scheduling`, `npm run e2e:account` e `npm run privacy:check`; investigar qualquer divergência causada pelo portal do paciente agora com 4 módulos e barra mobile `Início`/`Agenda`/`Documentos` + `Mais`.
2. **6B — assinatura ICP-Brasil (PDF/A + Vidaas/BirdID)** somente após credencial contratada: adapter em `src/providers/signature/` com falha fechado sem credencial; proibido “assinatura caseira”; documentos emitidos (`ISSUED_DOCUMENT`) já são suportados pelo DTO e pela lista do cofre 6C.
3. **Antes de qualquer deploy:** confirmação do responsável; D1 preenchida pelo titular (checklist 3/3); `CLINICAL_ENCRYPTION_KEY` e `BLOB_READ_WRITE_TOKEN` somente em segredos da Vercel; Playwright completo + `e2e:scheduling`/`e2e:account`; PR para `main`.

**Estado de referência:** branch `feat/fase6-onda1`, `npm test` **102/102**, typecheck 0, build seguro limpo, Playwright local `patient-documents` 4/4, `clinical-record-flow` 2/2, `clinical-record` 4/4 + `shells-and-roles` 6/6, `a11y-structure` 6/6; PostgreSQL local com 24/24 tabelas; `.env.local` com chave clínica fictícia e storage `local`. Push da branch autorizado e executado nesta sessão; merge em `main` e deploy aguardam autorização do responsável.
