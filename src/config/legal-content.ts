import { isCatalogPublicMvpEnabled } from "./catalog-public-mvp";
import { DEPOSIT_POLICY } from "./deposit-policy";

/**
 * Texto dos Termos e da Privacidade, em um lugar só. As páginas mudam o
 * visual, nunca a redação. Mudou o texto? Atualize também a versão em
 * `legal-document-versions.ts`, que o cliente aceita no cadastro.
 */
export type LegalIcon =
  | "alert-triangle"
  | "baby"
  | "cookie"
  | "database"
  | "eye"
  | "file-text"
  | "lock"
  | "refresh-cw"
  | "scale"
  | "shield"
  | "user-check"
  | "users";
export type LegalSection = {
  num: string;
  title: string;
  icon: LegalIcon;
  content: string;
  /** Trecho que merece destaque visual. */
  highlight?: boolean;
};

/** Catálogo só de consulta: sem conta, pedido ou pagamento. */
export function isLegalCatalogOnly(): boolean {
  return (
    import.meta.env.VITE_PREVIEW_READ_ONLY === "true" &&
    isCatalogPublicMvpEnabled()
  );
}
const isCommercial = () =>
  import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true";

export function privacySections(): LegalSection[] {
  return isLegalCatalogOnly()
    ? [
        {
          num: "01",
          title: "Escopo do catálogo",
          icon: "database",
          content:
            "O catálogo público permite consultar modelos, categorias e imagens. Nesta versão de consulta não há envio de orçamentos, pedidos ou pagamentos pelo site.",
        },
        {
          num: "02",
          title: "Dados técnicos",
          icon: "eye",
          content:
            "A navegação pode gerar registros técnicos de acesso, como endereço IP, horário e páginas solicitadas, necessários para operação e segurança da hospedagem.",
        },
        {
          num: "03",
          title: "Contato por e-mail",
          icon: "users",
          content:
            "Na versão de consulta, o contato abre o aplicativo de e-mail. O site não recebe orçamentos nem armazena a seleção de modelos no servidor.",
        },
        {
          num: "04",
          title: "Cookies e proteção",
          icon: "cookie",
          content:
            "Recursos de segurança e funcionamento podem utilizar cookies técnicos. O catálogo não exige uma conta de cliente para navegar.",
        },
        {
          num: "05",
          title: "Provedores",
          icon: "lock",
          content:
            "O catálogo utiliza Vercel e Cloudflare. A comunicação por e-mail depende dos provedores de correio do remetente e do estúdio.",
        },
        {
          num: "06",
          title: "Direitos sobre dados",
          icon: "user-check",
          content:
            "Você pode solicitar informações e exercer os direitos aplicáveis pela LGPD por meio do contato de privacidade informado abaixo.",
          highlight: true,
        },
        {
          num: "07",
          title: "Atualizações",
          icon: "refresh-cw",
          content:
            "Esta política descreve os recursos atualmente disponíveis. Eventuais novos serviços terão suas condições de privacidade informadas antes do uso.",
        },
      ]
    : isCommercial()
      ? [
          {
            num: "01",
            title: "Conta e catálogo",
            icon: "database",
            content:
              "É possível explorar modelos e solicitar informações por e-mail sem login. Para registrar e acompanhar um orçamento no portal, é necessária uma conta autenticada; um contato por e-mail não cria protocolo no histórico da conta.",
          },
          {
            num: "02",
            title: "Dados de contato e perfil",
            icon: "users",
            content:
              "Na conta, tratamos nome, e-mail e telefone. O cliente também pode salvar WhatsApp, endereço de entrega e preferências de contato. CPF e data de nascimento são opcionais; o CPF pode ser usado quando necessário para emissão fiscal.",
          },
          {
            num: "03",
            title: "Orçamentos e histórico",
            icon: "user-check",
            content:
              "Os orçamentos registrados no portal ficam associados à conta autenticada no Supabase; clientes acessam seus próprios registros e o estúdio atende por permissões administrativas. Contatos enviados por e-mail são tratados na caixa postal do estúdio e não se tornam automaticamente registros de orçamento no Supabase. Preferências de comunicação podem ser ajustadas na conta quando disponíveis.",
          },
          {
            num: "04",
            title: "Finalidade",
            icon: "eye",
            content:
              "As informações são usadas para identificação, atendimento, análise de solicitações, entrega quando aplicável e cumprimento de obrigações fiscais. Um orçamento não representa compra, reserva ou pagamento.",
          },
          {
            num: "05",
            title: "Infraestrutura e cookies",
            icon: "cookie",
            content:
              "O catálogo usa serviços de hospedagem; o Supabase mantém contas, perfis e orçamentos registrados no portal. Mensagens enviadas por e-mail passam pelos provedores de correio do visitante e do estúdio. Cookies e armazenamento local podem manter sessões e uma seleção temporária de modelos; registros técnicos auxiliam a segurança.",
          },
          {
            num: "06",
            title: "Direitos do titular",
            icon: "lock",
            content:
              "Para acessar, corrigir ou solicitar informações sobre os dados pessoais, utilize o contato de privacidade informado abaixo.",
            highlight: true,
          },
        ]
      : [
          {
            num: "01",
            title: "Dados Coletados",
            icon: "database",
            content:
              "Cadastro (nome, email, CPF, telefone) • Endereço • Pagamento (criptografado) • Uso (preferências, histórico, cookies)",
          },
          {
            num: "02",
            title: "Finalidade",
            icon: "eye",
            content:
              "Processar pedidos • Comunicar status • Personalizar experiência • Processar pagamentos • Melhorar serviços • Cumprir obrigações legais",
          },
          {
            num: "03",
            title: "Base Legal",
            icon: "user-check",
            content:
              "Consentimento expresso • Execução de contrato • Obrigação legal • Legítimo interesse para melhorias e segurança",
          },
          {
            num: "04",
            title: "Compartilhamento",
            icon: "users",
            content:
              "Processadores de pagamento • Serviços de entrega • Provedores de tecnologia • Autoridades (quando exigido). Nunca vendemos seus dados.",
            highlight: true,
          },
          {
            num: "05",
            title: "Segurança",
            icon: "lock",
            content:
              "Transmissão HTTPS/TLS, autenticação e controles de acesso. Nenhuma solução tecnológica elimina todos os riscos.",
          },
          {
            num: "06",
            title: "Seus Direitos (LGPD)",
            icon: "user-check",
            content:
              "Confirmação • Acesso • Correção • Anonimização • Portabilidade • Eliminação • Revogação • Oposição",
            highlight: true,
          },
          {
            num: "07",
            title: "Cookies",
            icon: "cookie",
            content:
              "Manter sessão • Lembrar preferências • Analisar uso • Melhorar experiência. Gerencie nas configurações do navegador.",
          },
          {
            num: "08",
            title: "Menores",
            icon: "baby",
            content:
              "Plataforma não destinada a menores de 18 anos. Não coletamos dados de menores intencionalmente.",
          },
          {
            num: "09",
            title: "Alterações",
            icon: "refresh-cw",
            content:
              "Política atualizada periodicamente. Notificamos mudanças significativas por email ou plataforma.",
          },
        ];
}

export function termsSections(): LegalSection[] {
  return isLegalCatalogOnly()
    ? [
        {
          num: "01",
          title: "Uso do catálogo",
          icon: "shield",
          content:
            "O site apresenta um acervo público de modelos, categorias e imagens para consulta e referência. A navegação não representa reserva, contratação ou pedido.",
        },
        {
          num: "02",
          title: "Modelos e disponibilidade",
          icon: "file-text",
          content:
            "Imagens, nomes e descrições são referências do catálogo e podem ser atualizados. A presença de um modelo não garante disponibilidade de produção ou preço.",
        },
        {
          num: "03",
          title: "Sem transações no site",
          icon: "alert-triangle",
          content:
            "O catálogo não permite concluir compras, pagamentos ou encomendas diretamente pelo site.",
          highlight: true,
        },
        {
          num: "04",
          title: "Contato",
          icon: "file-text",
          content:
            "A página Contato oferece comunicação por e-mail. O envio de um e-mail não confirma pedido, preço, disponibilidade ou prazo.",
        },
        {
          num: "05",
          title: "Imagens do catálogo",
          icon: "scale",
          content:
            "As imagens exibidas no catálogo podem não ter sido criadas pela TONART Studio e servem apenas como referência.",
        },
        {
          num: "06",
          title: "Uso responsável",
          icon: "shield",
          content:
            "Não são permitidos acesso não autorizado, exploração abusiva do serviço, envio de conteúdo malicioso ou violação de direitos de terceiros.",
        },
        {
          num: "07",
          title: "Mudanças",
          icon: "file-text",
          content:
            "Estes termos se aplicam aos recursos disponíveis no site. Eventuais serviços adicionais terão condições específicas antes de sua utilização.",
        },
      ]
    : isCommercial()
      ? [
          {
            num: "01",
            title: "Catálogo público",
            icon: "shield",
            content:
              "A consulta aos modelos e referências é livre. As imagens e descrições não garantem disponibilidade, valor ou prazo de produção.",
          },
          {
            num: "02",
            title: "Conta",
            icon: "file-text",
            content:
              "Enviar e acompanhar orçamentos registrados no portal exige uma conta autenticada. Visitantes também podem pedir informações por e-mail sem cadastro; esse contato não cria protocolo no portal. Proteja suas credenciais e informe dados de contato corretos.",
          },
          {
            num: "03",
            title: "Orçamento",
            icon: "file-text",
            content:
              "A solicitação registrada reúne modelos, quantidades e preferências. O estúdio pode responder com disponibilidade, valores e prazos. Consultas por e-mail seguem atendimento externo ao portal. Nenhum desses contatos gera cobrança ou contratação automática.",
          },
          {
            num: "04",
            title: "Pagamento e pré-venda",
            icon: "alert-triangle",
            content:
              "O recebimento e a resposta de orçamentos não autorizam cobranças. Recursos de PIX, links de pagamento, envio de comprovantes e pré-venda somente podem ser usados quando a operação correspondente estiver habilitada e suas condições forem apresentadas expressamente ao cliente antes da contratação.",
            highlight: true,
          },
          {
            num: "05",
            title: "Entrada e desistência",
            icon: "alert-triangle",
            content: DEPOSIT_POLICY.full,
            highlight: true,
          },
          {
            num: "06",
            title: "TONART Coins",
            icon: "alert-triangle",
            content:
              "Coins são créditos virtuais da conta, sem saque ou transferência. A visualização de saldo não significa que compras, créditos ou abatimentos estejam liberados. Uso e eventual equivalência dependem de habilitação, elegibilidade e condições da oferta confirmadas antes da contratação; não presumir desconto por esta página. Frete, orçamentos, entrada de pré-venda e parcelas de planos não são elegíveis para abatimento.",
          },
          {
            num: "07",
            title: "Imagens do catálogo",
            icon: "scale",
            content:
              "As imagens exibidas no catálogo podem não ter sido criadas pela TONART Studio e servem apenas como referência.",
          },
          {
            num: "08",
            title: "Uso adequado",
            icon: "shield",
            content:
              "São vedados acesso não autorizado, fraude, abuso de sistemas e uso indevido de conteúdo ou dados.",
          },
        ]
      : [
          {
            num: "01",
            title: "Aceitação dos Termos",
            icon: "shield",
            content:
              "Ao acessar e usar o site TONART Studio, você concorda com os seguintes termos e condições de uso.",
          },
          {
            num: "02",
            title: "Descrição do Serviço",
            icon: "file-text",
            content:
              "Universo de colecionáveis • Sistema de orçamentos • Assinaturas mensais • Perfil de colecionador • Sistema de suporte",
          },
          {
            num: "03",
            title: "Cadastro e Conta",
            icon: "shield",
            content:
              "Você é responsável por manter a confidencialidade de sua senha, todas as atividades em sua conta, e fornecer informações verdadeiras e atualizadas.",
          },
          {
            num: "04",
            title: "Produtos e Pedidos",
            icon: "file-text",
            content:
              "Produtos sob encomenda: valores, prazos de produção, frete e pagamento são definidos no orçamento aprovado. A navegação no catálogo não confirma pedidos.",
          },
          {
            num: "05",
            title: "Sistema de Coins",
            icon: "alert-triangle",
            content:
              "Coins não possuem valor monetário, não são transferíveis, servem apenas para seleção na plataforma, e expiram em caso de cancelamento com reembolso.",
            highlight: true,
          },
          {
            num: "06",
            title: "Imagens do catálogo",
            icon: "scale",
            content:
              "As imagens exibidas no catálogo podem não ter sido criadas pela TONART Studio e servem apenas como referência.",
          },
          {
            num: "07",
            title: "Uso Aceitável",
            icon: "shield",
            content:
              "Proibido: uso ilegal, acesso não autorizado, interferência no funcionamento, upload malicioso, violação de direitos de terceiros.",
          },
          {
            num: "08",
            title: "Limitação de Responsabilidade",
            icon: "scale",
            content:
              "Não nos responsabilizamos por danos indiretos, perda de dados/lucros, interrupções no serviço ou atrasos por terceiros.",
          },
          {
            num: "09",
            title: "Modificações",
            icon: "file-text",
            content:
              "Reservamo-nos o direito de modificar estes termos. O uso continuado após alterações constitui aceitação.",
          },
          {
            num: "10",
            title: "Lei Aplicável",
            icon: "scale",
            content:
              "Termos regidos pelas leis do Brasil. Disputas resolvidas nos tribunais competentes.",
          },
        ];
}
