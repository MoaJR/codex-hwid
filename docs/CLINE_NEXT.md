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

## Registro da sessão atual — 17/12/2026 (Regressão completa pré-PR na branch `feat/fase6-onda1`; sem merge e sem deploy)

1. **Por que esta sessão:** seguindo a “Próxima tarefa” do handoff anterior, foi executada a regressão completa antes do PR: suíte Playwright inteira, `e2e:scheduling`, `e2e:account`, `privacy:check`, `scheduling:check`, schema local, `npm test`, `typecheck` e build seguro, com o servidor local único (`next dev --turbopack` em `:3000`, loopback) e identidades fictícias. O responsável autorizou commit/push na branch `feat/fase6-onda1`; merge em `main` e deploy continuam fora do escopo. O item 6B (assinatura ICP-Brasil) segue bloqueado por ausência de credencial contratada.

2. **Diagnóstico das divergências encontradas (2 causas, ambas de isolamento/determinismo de teste; nenhum código de produto alterado):**
   - **`tests/e2e/clinical-record.spec.ts` (desktop e mobile):** a sessão do titular vinha do mesmo `storageState` compartilhado (`test-results/.auth/titular.json`) que `clinical-record-flow.spec.ts` acabara de submeter ao step-up; a janela de 15 min do Gate G4-A dispensava o gate de reautenticação e o editor aparecia direto. Correção: `ensureRoleStorageState` ganhou `cacheKey` opcional e o teste do gate usa `titular-stepup-gate.json` (sessão própria, sem marcação `clinicalStepUpAt`).
   - **`tests/e2e/scheduling-and-portal.spec.ts` (desktop, “desfechos operacionais”):** a DataTable de consultas pagina 50 linhas ordenadas por data e o banco local acumulou 53 concluídas/51 ausências de execuções anteriores, jogando a consulta recém-marcada para a página 2. Correção: após os filtros `COMPLETED`/`NO_SHOW`, o spec preenche o campo “Buscar consulta por paciente ou serviço” com o rótulo exato do atendimento antes das asserções (e limpa a busca antes de alternar filtros), preservando todas as asserções de badge, ausência de botão Cancelar, drawer e overflow.

3. **Validação executada (tudo em local/loopback com identidades fictícias):**
   - `npm test` **102/102**; `npm run typecheck` exit 0; `npm run db:inspect:schema` `ready` **24/24** tabelas; `npm run scheduling:check` `ready` (5/5 invariantes); `npm run privacy:check` `ready` (6/6 booleanos).
   - Build seguro (`NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`) exit 0 com `/painel/documentos`, `/painel/prontuarios*` e `/api/clinical/encounters*` no manifesto; `tsconfig.json` revertido com `git checkout`.
   - Playwright (`E2E_CONFIRM=E2E E2E_REUSE_SERVER=1 npm run e2e:frontend`): primeira execução **53/56** (2 falhas acima); após as correções, specs afetados **16/16** e suíte completa **56/56** (desktop + mobile, 8 specs, 4.1 min).
   - `npm run e2e:scheduling -- --confirm E2E` **27/27** (`failedChecks: []`); `npm run e2e:account -- --confirm E2E` **14/14** (`failedChecks: []`), com ≥60 s entre as suítes para respeitar o rate limit de login.

4. **Regra que não pode ser perdida:** nada desta branch vai para produção sem autorização explícita do responsável; `/privacidade` anuncia a base legal de saúde porque a Fase 6A existe em código, mas a operação com dados reais depende de D1 preenchida, credenciais de criptografia/storage em segredo de ambiente e autorização de deploy. `.env.local` contém `CLINICAL_ENCRYPTION_KEY` fictícia, `CLINICAL_ENCRYPTION_KEY_VERSION=1` e `PRIVATE_STORAGE_PROVIDER=local` — nunca versionar nem copiar para o chat; em produção o storage `local` é recusado e sem credencial o adapter falha fechado. Continua valendo: `loading.tsx` não pode existir acima nem dentro de rotas `/[id]` que usam `notFound()` (`/painel/conteudos/[id]` e `/painel/prontuarios/[id]`); HSTS só em `security-headers.mjs` gateado por `VERCEL_ENV`; **nunca** rodar um segundo `next dev` no mesmo diretório `.next` (para carregar `.env.local` novo, encerre e suba um único servidor). E2E cria prontuários/documentos/consultas fictícias que permanecem no banco local (prontuário finalizado é imutável por desenho); step-up limita 5/15 min, upload do paciente 10/min e login 5/min por IP compartilhado entre suítes (deixar ≥60 s entre Playwright → `e2e:scheduling` → `e2e:account`; `e2e:account` mantém `.e2e-account.lock` por 16 min). Specs do staff devem filtrar pela busca exata quando a tabela paginar 50 linhas, e specs que dependem de sessão sem step-up não devem compartilhar o `storageState` do fluxo clínico.

5. **Estado de Git (ao encerrar):** commit dos dois specs de E2E + atualização de `docs/CLINE_NEXT.md` e `docs/PROGRESS.md` na branch `feat/fase6-onda1`, push para `origin/feat/fase6-onda1`; `main` permanece em `6c009d9`, sem merge e sem deploy.

---

## Próxima tarefa — 6B (assinatura ICP-Brasil) condicionada a credencial e PR para `main` somente com autorização

**Contexto:** Gates G1–G4 liberados; branch `feat/fase6-onda1` com fundação 6C (API + UI do paciente em `/painel/documentos`), domínio 6A + HTTP/UI do prontuário, evidência autenticada local do PEP e **regressão completa verde** (Playwright 56/56, `e2e:scheduling` 27/27, `e2e:account` 14/14, `privacy:check`/`scheduling:check`/schema `ready`). Nada mesclado em `main` nem publicado.

1. **PR para `main`:** somente após autorização explícita do responsável (ação remota); usar o resumo da regressão verde desta sessão como evidência.
2. **6B — assinatura ICP-Brasil (PDF/A + Vidaas/BirdID)** somente após credencial contratada: adapter em `src/providers/signature/` com falha fechado sem credencial; proibido “assinatura caseira”; documentos emitidos (`ISSUED_DOCUMENT`) já são suportados pelo DTO e pela lista do cofre 6C.
3. **Antes de qualquer deploy:** confirmação do responsável; D1 preenchida pelo titular (checklist 3/3); `CLINICAL_ENCRYPTION_KEY` e `BLOB_READ_WRITE_TOKEN` somente em segredos da Vercel; repetir Playwright completo + `e2e:scheduling`/`e2e:account` no ambiente alvo local.

**Estado de referência:** branch `feat/fase6-onda1`, `npm test` **102/102**, typecheck 0, build seguro limpo, Playwright completo **56/56** (desktop + mobile), `e2e:scheduling` **27/27**, `e2e:account` **14/14**, PostgreSQL local com 24/24 tabelas, `scheduling:check` e `privacy:check` `ready`; `.env.local` com chave clínica fictícia e storage `local`. Push da branch autorizado e executado nesta sessão; merge em `main` e deploy aguardam autorização do responsável.
