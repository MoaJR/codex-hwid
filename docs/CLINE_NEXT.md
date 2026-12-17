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

## Registro da sessão atual — 17/12/2026 (Fase 6A HTTP + UI entregue na branch `feat/fase6-onda1`; sem merge e sem deploy)

1. **Por que esta sessão:** seguindo o handoff anterior, foi executado o item 1 da “Próxima tarefa”: API HTTP e UI do Prontuário Eletrônico. O responsável autorizou commit/push na branch `feat/fase6-onda1`; merge em `main` e deploy continuam fora do escopo.

2. **Entregue no código (Fase 6A — HTTP e UI):**
   - **Rotas:** `src/server/http/clinical-route.ts` (guardas e respostas compartilhadas: `requireClinicalActor` com `clinical.read`/`clinical.write`, `enforceClinicalRateLimit` via `ApiRateLimit`, `clinicalJson` com `Cache-Control: no-store`, `clinicalErrorResponse` com 14 códigos estáveis — `STEP_UP_REQUIRED` → 403, conflitos/imutabilidade/integridade → 409, `ENCRYPTION_UNAVAILABLE` → 503, conteúdo inválido → 400, sem stack/SQL/log). Rotas: `GET/POST /api/clinical/encounters`, `GET/PATCH /api/clinical/encounters/[id]`, `POST /api/clinical/encounters/[id]/finalize` e `POST /api/clinical/encounters/[id]/addendums`, com origem canônica nas mutações, `readBoundedJson` (1 KiB / 128 KiB / 512 B / 64 KiB) e Zod `.strict()`.
   - **UI:** `src/app/painel/prontuarios/(lista)/page.tsx` + `loading.tsx` (route group mantém `[id]` fora do boundary para preservar o 404 real), `src/app/painel/prontuarios/[id]/page.tsx` (exige step-up antes de exibir conteúdo), `src/components/clinical/encounter-editor.tsx` (rascunho com versão, finalização confirmada, somente leitura após `FINALIZED`, adendos, `aria-live`/`role="alert"`, limites por bloco, mobile em coluna), `clinical-step-up-form.tsx`, `new-encounter-button.tsx`; `src/modules/clinical/records-ui.ts` (server-only, só `DOCTOR`, projeta id + nome para o seletor).
   - **Navegação/RBAC:** módulo `records` (`Prontuários`, `/painel/prontuarios`) em `PANEL_MODULES` com `roles: [DOCTOR]`, `mobilePriority: null`, `implemented: true`; ícone `record`; atalho “Abrir prontuário” no `AppointmentInspectDrawer` só quando `canOpenClinicalRecord` (de `/painel/agenda`).
   - **Privacidade:** `/privacidade` publica a seção aprovada em D8 (item 5: Art. 11, II, “f” — tutela da saúde; AES-256-GCM, SHA-256, imutabilidade + adendos, retenção 20 anos, direitos do titular) e remove “Sem prontuário eletrônico neste marco”.

3. **Testes/validação executados:** `npm test` **99/99** (novo `tests/clinical-api-routes.test.mjs`; `clinical-encounters`, `panel-access` e `institutional-settings` atualizados); `npm run typecheck` exit 0; build seguro (`NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`) exit 0 com `tsconfig.json` revertido; `prisma validate` ok com `.env.local`; Playwright `tests/e2e/clinical-record.spec.ts` **4/4** (desktop e mobile) contra servidor local com identidades fictícias (`E2E_CONFIRM=E2E E2E_REUSE_SERVER=1`). **Não executado:** fluxo autenticado completo de salvar/finalizar/adendar no navegador (exige `CLINICAL_ENCRYPTION_KEY` fictícia em `.env.local` e reinício do servidor local), suíte Playwright inteira, `e2e:scheduling`/`e2e:account`, merge e deploy.

4. **Regra que não pode ser perdida:** nada desta branch vai para produção sem autorização explícita do responsável; `/privacidade` agora anuncia a base legal de saúde porque a Fase 6A existe em código, mas a operação com dados reais depende de D1 preenchida, credenciais de criptografia/storage em segredo de ambiente e autorização de deploy. Continua valendo: `loading.tsx` não pode existir acima nem dentro de rotas `/[id]` que usam `notFound()` (caso de `/painel/conteudos/[id]` e agora `/painel/prontuarios/[id]`); HSTS só em `security-headers.mjs` gateado por `VERCEL_ENV`. **Nunca** rodar um segundo `next dev` no mesmo diretório `.next` enquanto o servidor local estiver ativo (corrompe o cache do servidor em uso).

5. **Estado de Git (ao encerrar):** commits da Fase 6A HTTP+UI + docs na branch `feat/fase6-onda1`, push para `origin/feat/fase6-onda1`; `main` permanece em `6c009d9`, sem merge.

---

## Próxima tarefa — 6C UI do paciente (`/painel/documentos`) e evidência autenticada completa do PEP em local (sem deploy até autorização)

**Contexto:** Gates G1–G4 liberados; branch `feat/fase6-onda1` com decisões, fundação 6C (API), domínio 6A e agora HTTP+UI do prontuário. Nada mesclado em `main` nem publicado.

1. **6C — UI do paciente (`/painel/documentos`):** módulo no portal do paciente (`experience: "patient"`, `roles: [PATIENT]`, `implemented: true`, `mobilePriority` coerente com a barra de 3 destinos) consumindo `GET/POST /api/paciente/documents` e `GET /api/paciente/documents/[id]/download`; upload com `multipart/form-data`, estados vazio/erro/loading/sucesso, acessibilidade e mobile; nunca exibir dado clínico fora do próprio titular. Atualizar testes de módulos (titular/secretaria não mudam; paciente passa a 4 módulos e a barra mobile precisa ser reavaliada) e `docs/UX_NAVIGATION.md`, `ROUTES.md`, `PERMISSIONS.md`.
2. **Evidência autenticada do PEP em local:** definir `CLINICAL_ENCRYPTION_KEY` (base64 de 32 bytes, valor fictício) e `PRIVATE_STORAGE_PROVIDER=local` somente em `.env.local`, reiniciar o servidor local e cobrir em Playwright o fluxo completo: reautenticação → rascunho → salvar (versão) → finalizar (bloqueio de edição) → adendo → negativa de edição após `FINALIZED`; incluir tentativa de `PATCH` em prontuário finalizado (`409 IMMUTABLE_ENCOUNTER`).
3. **6B — assinatura ICP-Brasil (PDF/A + Vidaas/BirdID)** somente após credencial contratada; adapter em `src/providers/signature/`, falha fechado sem credencial; proibido “assinatura caseira”.
4. **Antes de qualquer deploy:** confirmação do responsável; D1 preenchida pelo titular (checklist 3/3); `CLINICAL_ENCRYPTION_KEY` e `BLOB_READ_WRITE_TOKEN` somente em segredos da Vercel; Playwright completo + `e2e:scheduling`/`e2e:account`; PR para `main`.

**Estado de referência:** branch `feat/fase6-onda1`, `npm test` **99/99**, typecheck 0, build seguro limpo, Playwright local 4/4 (`tests/e2e/clinical-record.spec.ts`), PostgreSQL local com 24/24 tabelas. Push da branch autorizado e executado nesta sessão; merge em `main` e deploy aguardam autorização do responsável.
