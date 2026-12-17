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

## Registro da sessão atual — 17/12/2026 (Carregamento Explícito de `/painel` e `/painel/conteudos` via Route Groups; nenhum gate fechado)

1. **Por que esta sessão:** a **Próxima tarefa** (fechamento dos Gates G1–G4) continua dependendo de decisões escritas do titular (D7, D1, G2, G3 e G4) que não podem ser inferidas. Seguindo a instrução de entrada nº 5, foi feita avaliação breve do estado e concluída a lacuna que a sessão anterior deixou explicitamente documentada: `/painel` (Visão geral) e `/painel/conteudos` (acervo editorial) eram as duas únicas rotas do painel que consultam o banco e ainda não tinham estado de carregamento explícito. Nenhuma migration, model, permissão, rota, API ou tela de saúde foi criada; `tests/clinical-gates.test.mjs` permanece ativo e todos os gates seguem **Abertos**.

2. **Entregue:**
   - **Route groups escopados:** `git mv` de `src/app/painel/page.tsx` → `src/app/painel/(inicio)/page.tsx` e de `src/app/painel/conteudos/page.tsx` → `src/app/painel/conteudos/(lista)/page.tsx`, com conteúdo idêntico. As URLs não mudaram (build confirma `ƒ /painel` e `ƒ /painel/conteudos`). `src/app/painel/conteudos/[id]` e `src/app/painel/conteudos/novo` ficaram **fora** dos grupos.
   - **Dois `loading.tsx` novos:** `src/app/painel/(inicio)/loading.tsx` e `src/app/painel/conteudos/(lista)/loading.tsx` — Server Components que apenas renderizam `PanelLoadingSkeleton` (nenhum CSS, token ou componente novo; sem `h1`).
   - **Contrato do `404` preservado:** como route group é segmento próprio, nenhum boundary de loading fica acima de `/painel/conteudos/[id]` nem dentro dele; o artigo inexistente continua respondendo `404` real (não `200` por streaming).
   - **Guardas:** `tests/site-states-and-discovery.test.mjs` agora exige os dois novos `loading.tsx` na lista de skeletons, a inexistência de `src/app/painel/page.tsx` e `src/app/painel/conteudos/page.tsx` (evita conflito de rota) e **nenhum** `loading.tsx` sob `src/app/painel/conteudos/[id]`. `tests/security-contracts.test.mjs` e `tests/editorial-workflow.test.mjs` passaram a ler as páginas no novo caminho; nenhuma asserção de autorização, permissão ou contrato foi removida.
   - **Playwright:** novo caso em `tests/e2e/editorial-cms.spec.ts` (`route groups preservam URLs, h1 único e o 404 real de /painel/conteudos/[id]`), com sessão do titular: `200` em `/painel` e `/painel/conteudos`, `h1` único, zero resíduo de `.panel-loading` e `404` em `/painel/conteudos/00000000-0000-4000-8000-000000000000`.
   - **Documentação:** `docs/DECISIONS.md` (entrada de 17/12/2026), `docs/UX_NAVIGATION.md`, `docs/DESIGN_SYSTEM.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, `docs/CLINE_NEXT.md`.

3. **Regra que não pode ser perdida (não repetir o erro):** `loading.tsx` **não pode** existir em `src/app/loading.tsx`, `src/app/painel/loading.tsx`, `src/app/painel/conteudos/loading.tsx` nem em nenhum nível sob `src/app/painel/conteudos/[id]`. Qualquer boundary acima (ou dentro) de `[id]` faz o `notFound()` do artigo inexistente responder `200` sob streaming. A forma segura de dar skeleton a uma rota com irmãos que não podem herdá-lo é colocá-la em **route group próprio** (`(inicio)`, `(lista)`), como feito nesta sessão.

4. **Validação executada:** `npm test` **77/77**; `npm run typecheck` exit 0; `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` exit 0 (reverter `tsconfig.json` com `git checkout -- tsconfig.json` após o build); `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npx playwright test` **44/44** em `desktop-chromium` e `mobile-chromium` (3.9 min, exit 0). O servidor `node scripts/dev.mjs` foi reiniciado e o cache `.next/types` removido, porque os arquivos de tipos gerados para os caminhos antigos quebravam o `typecheck` (nada versionado foi afetado).

5. **Nenhum gate foi fechado** e nenhuma aprovação, data ou evidência foi registrada em nome do titular.

---


## Próxima tarefa — Fechamento dos Gates G1–G4 com o titular (Etapa Preliminar; sem código clínico)

Obter do Dr. Douglas Vaz as cinco decisões abaixo e registrá-las conforme o **formulário de decisão** de `docs/GATES_G1_G4.md` §6. **Nada pode ser preenchido por inferência do agente.**

1. **D7 (Gate G1)** — aprovar ou não a retenção de 5 anos para `AppointmentRequest` recusadas, retiradas e expiradas (texto proposto em `docs/GATES_G1_G4.md` §1.2).
2. **D1 (Gate G1)** — informar CRM, RQE, canais institucionais e o **e-mail oficial do titular/LGPD** e preencher `/painel/administracao/configuracoes` (checklist precisa fechar 3/3; `/privacidade` passa a exibir o canal).
3. **G2** — aprovar (ou revisar) o aditivo LGPD de dados sensíveis do Art. 11, II, “f” redigido em `docs/GATES_G1_G4.md` §2, com registro proposto como **D8** em `docs/PRIVACY.md` §5/§8 e seção pública correspondente em `/privacidade` (publicar apenas com a Fase 6 em operação).
4. **G3** — escolher a modalidade de assinatura ICP-Brasil (**Memed embarcada** vs. **PDF/A próprio + certificado em nuvem Vidaas/BirdID**) e o provedor de **storage privado** da Fase 6C (`docs/GATES_G1_G4.md` §3).
5. **G4** — escolher o reforço de autenticação clínica: **A** reautenticação recente (*fresh session*, sem dependência nova), **B** step-up TOTP (plugin presente no `better-auth` 1.7.30, mas exige migration aditiva de `User.twoFactorEnabled` + `twoFactor`) ou **C** passkey (exige pacote adicional) (`docs/GATES_G1_G4.md` §4).

**Como registrar cada decisão (mesma alteração, verificada por testes):**
- `docs/DECISIONS.md`: entrada nova com data, contexto, escolha e consequências.
- `docs/PRIVACY.md`: linha de aprovação em §8 (D7; D8 para o aditivo de saúde) e status na tabela de §5.
- `docs/ROADMAP_CLINICAL.md` §2.1: linha do gate correspondente passa de **Aberto** para **Fechado** com a evidência.
- **D7**: atualizar `status` de `appointmentRequests` em `scripts/apply-retention.mjs` (hoje `pending_approval`).
- **Guardas que precisam ser ajustadas junto**: `tests/privacy-and-retention.test.mjs` (exige D7 marcada como sem aprovação enquanto não houver aprovação) e `tests/clinical-gates.test.mjs` (formulário do dossiê em branco; escopo clínico bloqueado apenas enquanto algum gate estiver **Aberto**).

**Somente após G1–G3 fechados e autorização explícita**, iniciar a **Onda 1** (`docs/ROADMAP_CLINICAL.md` §5): fundação de criptografia de envelope `AES-256-GCM` + storage privado (6C base) e **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, `clinical.*` negado a `SECRETARY` e a `ADMIN` isolado, `contentSha256`, imutabilidade com adendos, `AuditEvent` sem PII, testes negativos e Playwright; `implemented: true` apenas após cobertura completa).

**Estado de referência para retomar:** `main` sincronizada com `origin/main` após o push desta sessão, `npm test` **77/77**, `typecheck` exit 0, `build:next` exit 0, `e2e:frontend` **44/44** e `e2e:scheduling` **27/27** (17/12/2026). Gates G1–G4 **Abertos**; 20 models, 10 enums, 12 permissions e 6 módulos `implemented: true`, todos operacionais.

