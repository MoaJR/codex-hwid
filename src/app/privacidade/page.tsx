import type { Metadata } from "next";
import { SiteShell } from "@/components/site/site-shell";
import { SiteIcon } from "@/components/site/site-icons";
import { SubtleHorizonVector } from "@/components/site/site-illustrations";
import { getPublicInstitutionalSettings } from "@/modules/settings/settings-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacidade e proteção de dados",
  description:
    "Transparência sobre tratamento de dados pessoais, segurança da conta, cookies estritamente necessários e direitos do titular (LGPD).",
};

export default async function PrivacidadePage() {
  const institutional = await getPublicInstitutionalSettings();

  return (
    <SiteShell
      specialtyLabel={institutional.titleLabel}
      footerBio={institutional.footerBio}
    >
      <section className="page-hero">
        <SubtleHorizonVector />
        <div className="container page-hero-inner">
          <span className="eyebrow eyebrow-pill">
            <span className="eyebrow-dot" aria-hidden="true" />
            Transparência e LGPD
          </span>
          <h1>Privacidade e proteção de dados</h1>
          <p className="lead">
            Esta página descreve com exatidão quais dados o sistema trata atualmente, onde são
            processados e quais controles técnicos protegem sua conta.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="prose-stack">
          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip">
                <SiteIcon name="shield-check" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>1. Controlador, encarregado e canal do titular</h2>
            </div>
            <p>
              O controlador dos dados pessoais tratados nesta operação exclusiva e o responsável
              pela função de encarregado (DPO) é{" "}
              <strong>{institutional.lgpd.controllerName}</strong>.
            </p>
            {institutional.lgpd.hasConfirmedChannel && institutional.lgpd.contactEmail ? (
              <div className="context-notice context-notice-success">
                <div className="context-notice-header">
                  <SiteIcon name="shield-check" className="site-icon-sm" />
                  <strong style={{ color: "var(--brand-deep)" }}>
                    Canal oficial para direitos do titular (LGPD)
                  </strong>
                </div>
                <p>
                  Solicitações previstas na Lei Geral de Proteção de Dados (Lei nº 13.709/2018)
                  são atendidas exclusivamente pelo canal oficial:{" "}
                  <a href={`mailto:${institutional.lgpd.contactEmail}`}>
                    <strong>{institutional.lgpd.contactEmail}</strong>
                  </a>
                  .
                </p>
              </div>
            ) : (
              <div className="context-notice">
                <div className="context-notice-header">
                  <SiteIcon name="info" className="site-icon-sm" />
                  <strong style={{ color: "var(--brand-deep)" }}>
                    Canal oficial em confirmação
                  </strong>
                </div>
                <p>
                  O endereço eletrônico oficial exclusivo para solicitações de direitos do titular
                  previstos na Lei Geral de Proteção de Dados (Lei nº 13.709/2018) encontra-se em
                  confirmação institucional e será publicado nesta seção antes de qualquer operação
                  com dados reais de pacientes.
                </p>
              </div>
            )}
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip icon-chip-serene">
                <SiteIcon name="compass" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>2. Escopo atual e minimização de dados</h2>
            </div>
            <ul>
              <li>
                <strong>Navegação pública:</strong> as páginas institucionais e o blog educativo
                não possuem formulários públicos de coleta pessoal nem rastreadores de publicidade.
              </li>
              <li>
                <strong>Contas autenticadas:</strong> tratam exclusivamente dados cadastrais mínimos
                de identificação (nome e e-mail), credencial de senha protegida por hash
                criptográfico, sessão autenticada no servidor e papéis de acesso.
              </li>
              <li>
                <strong>Isolamento do paciente:</strong> no Portal do paciente, toda consulta de
                dados deriva estritamente do usuário autenticado na sessão do servidor. Nos fluxos
                operacionais de agenda, pacientes consultam apenas os próprios atendimentos e
                solicitações de horário (que dependem de análise e aprovação da equipe, sem reserva
                automática e sem coleta de motivos clínicos, texto livre ou anexos).
              </li>
              <li>
                <strong>Dados sensíveis de saúde:</strong> o prontuário eletrônico e os documentos
                privados do paciente seguem a base legal e os controles técnicos descritos na seção
                5 desta página (Art. 11, II, “f”, da LGPD — tutela da saúde).
              </li>
            </ul>
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip">
                <SiteIcon name="portal" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>3. Finalidades, bases legais e cookies</h2>
            </div>
            <ul>
              <li>
                <strong>Autenticação e gestão da conta:</strong> execução de contrato ou de
                procedimentos preliminares relacionados ao atendimento solicitado pelo titular.
              </li>
              <li>
                <strong>Segurança e trilha de auditoria:</strong> legítimo interesse para prevenção
                a fraudes e segurança da informação, registrando apenas metadados técnicos mínimos
                (ação, horário e identificadores internos), sem conteúdo clínico.
              </li>
              <li>
                <strong>Cookies:</strong> utilizamos exclusivamente o cookie técnico de sessão
                autenticada (<code>HTTPOnly</code>, <code>SameSite</code> e <code>Secure</code> em
                HTTPS). Não há cookies analíticos, pixels de terceiros ou perfis comportamentais.
              </li>
            </ul>
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip icon-chip-serene">
                <SiteIcon name="clock" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>4. Operadores, infraestrutura e retenção</h2>
            </div>
            <p>
              A aplicação é hospedada na plataforma <strong>Vercel</strong> e utiliza banco de dados
              gerenciado <strong>Prisma Postgres</strong> em região nos Estados Unidos (
              <code>iad1</code>), configurando transferência internacional amparada por contratos
              padrão de processamento e segurança dos provedores. Não há integrações externas de
              marketing, chat ou mídia de terceiros.
            </p>
            <ul>
              <li>
                <strong>Sessões expiradas e controles efêmeros de limite:</strong> descartados em
                rotina de retenção técnica após o vencimento.
              </li>
              <li>
                <strong>Registros de auditoria de segurança:</strong> prazo de guarda de 5 anos.
              </li>
              <li>
                <strong>Registros operacionais de consultas (quando aplicáveis):</strong> prazo de
                guarda de 20 anos, alinhado às normas de preservação documental em saúde, com
                rotina diária de backup gerenciado (retenção de 30 dias).
              </li>
            </ul>
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip">
                <SiteIcon name="portal" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>
                5. Prontuário eletrônico e dados sensíveis de saúde
              </h2>
            </div>
            <p>
              O prontuário eletrônico é tratado com fundamento no{" "}
              <strong>Art. 11, II, “f”, da LGPD — tutela da saúde</strong>, em procedimento
              realizado por profissional de saúde, exclusivamente no âmbito do atendimento prestado
              pelo Dr. Douglas Vaz nesta operação única.
            </p>
            <ul>
              <li>
                <strong>Conteúdo:</strong> resumo clínico longitudinal (alergias medicamentosas,
                comorbidades clínicas, medicações contínuas em uso e alertas clínicos), anamnese e
                evolução longitudinal, exame do estado mental, hipóteses diagnósticas (CID) e
                conduta/plano terapêutico, além de adendos aditivos.
              </li>
              <li>
                <strong>Acesso:</strong> exclusivo do médico responsável no servidor, sem acesso de
                secretaria, administração isolada ou paciente. Abrir, salvar, finalizar e registrar
                adendo exigem confirmação recente da senha do médico (reautenticação válida por 15
                minutos).
              </li>
              <li>
                <strong>Proteção:</strong> o conteúdo narrativo é cifrado com AES-256-GCM antes da
                gravação no banco de dados, com chave mantida fora do banco; o conteúdo finalizado
                tem integridade verificável por SHA-256.
              </li>
              <li>
                <strong>Imutabilidade:</strong> após a finalização, o prontuário não é editado nem
                excluído; correções e complementos são registrados apenas como adendos vinculados,
                com carimbo temporal em UTC.
              </li>
              <li>
                <strong>Contatos de apoio:</strong> você pode registrar, no seu portal, contatos de
                apoio (nome, relação e telefone) com consentimento explícito e revogável. Esses
                dados ficam cifrados, aparecem ao médico apenas enquanto o consentimento estiver
                ativo e deixam de ser exibidos quando você revoga.
              </li>
              <li>
                <strong>Documentos emitidos para impressão:</strong> receitas simples, atestados,
                pedidos de exames e laudos são preenchidos pelo médico no sistema, cifrados com
                AES-256-GCM e registrados sem assinatura eletrônica — a via impressa é assinada e
                carimbada fisicamente. Você baixa os seus próprios documentos apenas por download
                autenticado no portal.
              </li>
              <li>
                <strong>Auditoria:</strong> registra ação, autor, titular, tipo e identificador do
                recurso, sem texto clínico, CID, medicamento ou nome de exame.
              </li>
              <li>
                <strong>Retenção:</strong> guarda mínima de 20 anos a partir do último registro,
                alinhada à Resolução CFM nº 1.821/2007 e à Lei nº 13.787/2018.
              </li>
              <li>
                <strong>Direitos do titular:</strong> confirmação do tratamento, cópia integral e
                legível do prontuário e informação sobre compartilhamentos são fornecidas por meio
                autenticado, mediante solicitação pelo canal oficial indicado na seção 1 — nunca por
                link público.
              </li>
            </ul>
            <p className="muted">
              A operação com dados reais de pacientes permanece condicionada ao preenchimento
              integral do checklist institucional no painel (canal oficial do titular, CRM/RQE e
              canais de contato) e à configuração das credenciais de criptografia no ambiente.
            </p>
          </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
