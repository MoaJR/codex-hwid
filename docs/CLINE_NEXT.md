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

## Registro da sessão atual — 17/12/2026 (Dossiê Operacional de Fechamento dos Gates G1–G4 + Guarda Automatizada de Escopo Clínico; nenhum gate fechado)

1. **Escopo executado (Etapa Preliminar, sem código clínico)**: a **Próxima tarefa** anterior dependia de decisões escritas do titular (D7, D1, G2, G3, G4) que não podem ser inventadas. Foi entregue a parte que cabe ao agente: concentrar as decisões em um dossiê único e transformar a “regra de avanço” (não criar escopo clínico com gates abertos) em verificação automatizada.

2. **Base técnica verificada nesta sessão (fatos, não hipóteses)**:
   - `prisma/schema.prisma`: **20 models**, **10 enums**, nenhum modelo clínico.
   - `src/modules/access/policy.mjs`: **12 permissions**, nenhuma `clinical.*`/`prescription.*`.
   - `src/modules/account/panel-access.mjs`: 6 módulos `implemented: true`, nenhum clínico; `src/app/painel` contém apenas `acompanhamento`, `administracao`, `agenda`, `conta`, `conteudos`, `page.tsx`, `layout.tsx`, `error.tsx`.
   - `better-auth` instalado **1.7.30**: exporta `./plugins/two-factor`; **não** possui `dist/plugins/passkey` (passkey indisponível sem pacote adicional). `session.d.mts` expõe `freshSessionMiddleware` e a config `freshAge`.
   - `src/server/auth/config.ts` não registra o plugin `two-factor`; o schema limpo não tem `User.twoFactorEnabled` nem o modelo `twoFactor` declarados pelo plugin (removidos em 25/10/2026) → reativar TOTP exige migration aditiva.
   - `package.json` não tem SDK de storage, PDF ou assinatura (nenhum provedor de G3 instalado).

3. **Arquivos criados/alterados**:
   - `docs/GATES_G1_G4.md` (novo): linha de base verificada; passo a passo de **D1** (campos de `/painel/administracao/configuracoes`, onde cada um é publicado e o critério 3/3); texto proposto de **D7** para registro; rascunho v0.1 do **aditivo LGPD de dados sensíveis** (Art. 11, II, “f”) para `docs/PRIVACY.md` e para `/privacidade`, marcado como **sem aprovação**; comparativo de **G3** (Memed vs. PDF/A + certificado em nuvem) e requisitos do storage privado; comparativo de **G4** (`A` reautenticação recente, `B` step-up TOTP, `C` passkey) conforme o pacote instalado; critérios de evidência de fechamento; formulário de decisão **em branco**.
   - `tests/clinical-gates.test.mjs` (novo, 4 testes): lê o quadro de status em `docs/ROADMAP_CLINICAL.md` §2.1 e, enquanto houver gate **Aberto**, falha se existir permissão clínica, modelo planejado da Fase 6 no schema, módulo clínico implementado no painel, rota clínica em `src/app` ou remoção da frase “Sem prontuário eletrônico neste marco” de `/privacidade`; também falha se o formulário de decisão do dossiê receber escolha/data/evidência sem decisão real e mantém D7 sem aprovação enquanto **G1** estiver aberto.
   - `docs/DECISIONS.md`: entrada de 17/12/2026 registrando o dossiê, a guarda e que nenhum gate foi fechado.
   - `docs/ROADMAP_CLINICAL.md` §2.1: ponteiro para o dossiê e para a guarda.
   - `docs/PRIVACY.md` §5 (D7): ponteiro para o dossiê, mantendo D7 **sem aprovação**.
   - `docs/PROGRESS.md`: registro desta sessão.

4. **Validação executada**: `npm test` **70/70** (66 anteriores + 4 novos), `npm run typecheck` exit 0, `NEXT_DIST_DIR=.next-build npm run build:next` exit 0 (o `next build` reacrescentou `.next-build/types/**/*.ts` em `tsconfig.json`, revertido com `git checkout -- tsconfig.json`). A guarda foi testada negativamente: inserindo um `model ClinicalEncounter` temporário em `prisma/schema.prisma`, `tests/clinical-gates.test.mjs` falhou como esperado; o arquivo foi revertido com `git checkout` e a suíte voltou a passar. Não foi executado `e2e:frontend` (nenhuma linha de `src/` foi alterada). Detalhes no registro de `docs/PROGRESS.md`.

5. **Nenhum gate foi fechado** e nenhuma aprovação, data ou evidência foi registrada em nome do titular. Nenhuma migration, permissão, rota, API ou tela clínica foi criada.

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

**Estado de referência para retomar:** `main` limpo, `npm test` **70/70**, `typecheck` exit 0, `build:next` exit 0, `e2e:frontend` 40/40 e `e2e:scheduling` 27/27 na última execução completa (17/12/2026, antes desta sessão — nenhuma linha de `src/` foi alterada depois).
