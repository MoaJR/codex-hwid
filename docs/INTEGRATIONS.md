# Integrações e estado verificado

## Vercel
Publicação da branch main confirmada pelo status de commit Vercel do GitHub. URL: https://drdouglasvaz.vercel.app. A integração autorizada acessa a equipe `moajrs-projects` e o projeto `vaz` (`prj_GMLIAzAVl7IAu3fLVP7c7k6cLZVr`).

## Prisma Postgres
Recurso `prisma-postgres-yellow-helmet` confirmado pela API da Vercel como `available`, billing ativo, região `iad1`, associado a `vaz` em preview e produção. Existem secrets `DATABASE_URL`, `POSTGRES_URL` e `PRISMA_DATABASE_URL`; somente nomes, destinos e estado foram consultados. Nenhum valor foi descriptografado. O deploy `dpl_E2kAqStdH6dq81ea91mEZmKgJsrV` confirmou conexão, aplicou a migration de auditoria, inspecionou as 12 tabelas e terminou em `READY` no domínio principal.

### Checagens em terminal confiável
```sh
npm run services:check
npm run db:generate
npm run db:validate
npm run db:check
```
services:check informa apenas a presença de nomes conhecidos, nunca valores, hosts ou URLs. connectionChecked:false significa que ele não acessa o serviço. db:check faz somente SELECT 1, exige cliente Prisma gerado, tem limite de tempo e não imprime a mensagem original do provedor. Sucesso comprova somente a consulta simples, não tabelas, permissões por paciente, schema nem prontidão clínica.
Os scripts carregam .env.local quando existir, além das variáveis do processo. Não executam download de configurações da Vercel. Na máquina local, as variáveis precisam ser configuradas pelo responsável em canal seguro. O CLI Prisma também pode carregar .env conforme seu comportamento nativo. Não criar diagnósticos de credenciais em endpoint público.

## Como distinguir serviços
| Serviço/indício | Fornece | Não comprova |
| --- | --- | --- |
| Prisma Postgres / DATABASE_URL | Banco PostgreSQL | Schema, sessões, RBAC e APIs implementadas |
| Blob / BLOB_READ_WRITE_TOKEN | Armazenamento de arquivos | Banco relacional ou acesso clínico privado |
| Supabase / SUPABASE_URL | Endpoint de plataforma | Banco e autenticação já integrados |
| Redis / KV_REST_API_URL | Cache/chave-valor | Persistência clínica relacional |

Não aplicar fallbacks silenciosos entre aliases POSTGRES_* e DATABASE_URL. Nunca colocar chaves sensíveis em NEXT_PUBLIC_*. A foto institucional pode ser asset público; documentos de pacientes exigem storage privado e URLs temporárias nas fases correspondentes.

## Foto institucional
PNG original extraído do Doutor.zip enviado pelo usuário. Asset em public/images/dr-douglas-vaz.png. Enquadramento por CSS/Next Image, sem alterar o original. Biografia e credenciais ainda aguardam confirmação.

## Atualização — integração Vercel autorizada
A autorização da equipe foi concluída. `get_project`, metadados do storage e listagem segura de variáveis funcionam para `moajrs-projects`; o bloqueio 403 anterior está resolvido. Nenhuma variável do banco foi descriptografada ou exibida.

## Autenticação preparada
Better Auth usa DATABASE_URL, BETTER_AUTH_SECRET e BETTER_AUTH_URL, além do gate AUTH_ENABLED=true. `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` e o gate ativo estão configurados somente para Produção; o secret foi gerado com entropia criptográfica e enviado sem ser exibido. A primeira conta foi provisionada pelo responsável em terminal confiável. O acesso está liberado apenas para validar login; operações clínicas continuam indisponíveis. auth:check informa somente nomes ausentes/inválidos e flags; não exibe valores e não testa login/banco. auth:provision exige terminal interativo, recusa senha por argumento, revoga a sessão de bootstrap e grava auditoria. A troca própria de senha reutiliza `better-auth/crypto`; nenhuma implementação local de algoritmo ou formato de hash foi criada.

## CMS persistente
O deployment `dpl_BXk3pVf4cfrmjJbUBrAd9f3vUQdA` aplicou a migration editorial no Prisma Postgres, confirmou 14/14 tabelas e importou os quatro artigos versionados. A leitura pública passou a usar o banco em Produção; rascunhos permanecem excluídos das páginas e da API pública.

O deployment `dpl_DPSck3iYscPuyeoHvATp1QytTok8` aplicou a migration da agenda operacional, confirmou 20/20 tabelas, todas as colunas/constraints/índices esperados e os sete enums. O seed aditivo criou quatro serviços para o Dr. Douglas Vaz sem cadastrar disponibilidade ou pacientes.

O redeploy `dpl_Dq8KeEsy62RvhGmn2RQJZp26a8EX` confirmou idempotência operacional: nenhuma migration pendente, schema 20/20 íntegro, artigos `inserted: 0 / skipped: 4` e serviços `inserted: 0 / skipped: 4`. O domínio principal, health, agendamento demonstrativo e blog responderam 200; a agenda anônima terminou no login e não houve erro de runtime na janela verificada.

O deployment `dpl_93G7PjBHTE2Yw3TDYZeiN2CrEMRJ` publicou o commit `4d40ba0` com controle próprio de sessões e o checker read-only no build. Todas as invariantes agregadas da agenda retornaram `true`; schema, migrations e seeds permaneceram idempotentes. O domínio principal respondeu 200 no health, protegeu conta/agenda pelo login, ocultou os endpoints crus de sessão com 404 e não registrou erros de runtime na janela verificada.

O deployment `dpl_BxiSYGnVGejz8gG5hqFso1kMDFk8` publicou o commit `7de56b6` com a rota própria de troca de senha. O pipeline de produção concluiu e promoveu o domínio principal; health respondeu 200, conta anônima terminou no login, GET na rota POST-only respondeu 405, o `/api/auth/change-password` cru continuou em 404 e a janela consultada não apresentou erros de runtime.

O deployment `dpl_FvkwrsLWqVu8sJ3xJrNRhGuA5vYc` publicou o commit `15b171e` com os portais por papel. A migration `20261025050000_remove_demo_content` foi aplicada com sucesso, o schema permaneceu com 20/20 tabelas esperadas, os seeds mantiveram quatro artigos e quatro serviços sem duplicação e o checker da agenda retornou `ready`. No domínio principal, home, agendamento, blog, API pública e health responderam 200; `/demonstracao.html` retornou 404; `/painel`, `/paciente` e `/admin` anônimos terminaram em `/login`. Nenhum erro de runtime foi encontrado na janela verificada.

## Verificação pós-reconstrução em Produção (17/12/2026) e próximas integrações (Fase 6)
- Em `17/12/2026`, a verificação somente leitura em `https://drdouglasvaz.vercel.app` confirmou `/api/health` (`200 OK`), `/api/auth/get-session` (`200 OK`, autenticação Better Auth operacional), `/login` ativo e `/primeiro-acesso` encerrado com conta titular única provisionada (`Ativação inicial já concluída`), além da renderização dinâmica de `ClinicSettings` em `/sobre` e `/privacidade`.
- As integrações externas previstas para as próximas ondas clínicas — assinatura digital qualificada **ICP-Brasil / Memed** (Fase 6B), **storage privado** para documentos/exames com URLs temporárias (Fase 6C), **WebRTC de teleconsulta** (Fase 6D) e **mensageria transacional sem PII clínico** (Fase 6E) — estão analisadas em `docs/ROADMAP_CLINICAL.md` e exigem revisão de DPA (D4) e CSP antes de qualquer ativação.

## Deploy de produção — Fases 6A (PEP) e 6C (cofre privado) em 18/12/2026

- Por autorização expressa do responsável (push, PR, merge e deploy), a branch `feat/fase6-onda1` foi mesclada em `main` no merge commit `3ed6aed` (`6c009d9..3ed6aed`), publicado por `git push origin main`; o build de produção do Vercel (`scripts/build.mjs` com `VERCEL_ENV=production`) rodou `prisma migrate deploy` (incluindo as migrations aditivas `20261217130000_add_clinic_settings`, `20261217190000_add_private_document` e `20261217200000_add_clinical_encounters`), `inspect-schema` (24/24 tabelas), seeds e checkers antes do `next build`.
- Verificação somente leitura em `https://drdouglasvaz.vercel.app` após o deploy: `/api/health`, `/`, `/blog`, `/privacidade`, `/contato`, `/sobre`, `/consulta-online`, `/tratamentos`, `/login`, `/robots.txt`, `/sitemap.xml` e `/api/articles` em `200`; `/painel`, `/painel/prontuarios`, `/painel/documentos` e `/painel/agenda` em `307` para `/login` (antes do deploy, `/painel/prontuarios` respondia `404`); `/api/clinical/encounters`, `/api/clinical/patients/[id]/export`, `/api/clinical/patients/[id]/summary`, `/api/clinical/patients/[id]/documents` e `/api/paciente/documents` em `401` sem sessão; `content-security-policy`, `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy` e `strict-transport-security: max-age=63072000` presentes. `/privacidade` passou a exibir a seção 5 (dados sensíveis de saúde, Art. 11, II, “f”).
- **Operação com dados reais:** os módulos clínicos sobem fechados por credencial (`503 ENCRYPTION_UNAVAILABLE`/`STORAGE_UNAVAILABLE`) até existirem, em segredo de ambiente de Production, `CLINICAL_ENCRYPTION_KEY` (+ `CLINICAL_ENCRYPTION_KEY_VERSION`), `PRIVATE_STORAGE_PROVIDER=vercel-blob` e a credencial privada do Vercel Blob (`BLOB_READ_WRITE_TOKEN` ou `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`). D1 é preenchida pelo médico em `/painel/administracao/configuracoes` (checklist 3/3) e persiste em `ClinicSettings`.
- **Assinatura (Fase 6B):** por decisão de 18/12/2026, não haverá assinatura eletrônica (sem ICP-Brasil, sem Memed, sem PDF/A assinado); os documentos serão preenchidos no sistema, impressos e assinados/carimbados fisicamente.

## Deploy de produção — contatos de apoio do paciente em 18/12/2026

- A branch `feat/contatos-apoio` foi mesclada em `main` no merge commit `488f5da` (`a04648c..488f5da`) e publicada; o build de produção do Vercel aplicou a migration aditiva `20261218120000_add_patient_support_contact`, validou `inspect-schema` (25/25 tabelas) e concluiu o `next build`.
- Verificação somente leitura em `https://drdouglasvaz.vercel.app`: `/`, `/blog`, `/privacidade`, `/login`, `/api/health`, `/robots.txt`, `/sitemap.xml` e `/api/articles` em `200`; `/painel`, `/painel/contatos-apoio`, `/painel/documentos` e `/painel/prontuarios` em `307` → `/login`; `GET /api/paciente/support-contacts` e as APIs clínicas em `401`; `POST /api/paciente/support-contacts` sem origem canônica em `403`; `/privacidade` passou a exibir o bullet “Contatos de apoio”.
- O release anterior desta mesma data (`3ed6aed`, Fases 6A/6C) permanece conforme registrado acima.
