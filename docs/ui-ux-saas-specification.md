# Especificação de Produto & Guia UI/UX: Evolução para Micro-SaaS de Suporte de TI

> **Documento de Handoff para Equipe de Design & UI/UX**  
> **Objetivo:** Orientar a criação dos fluxos, wireframes, design system e telas em alta fidelidade no Figma para a transformação do portal de suporte em um produto Micro-SaaS independente.

---

## 1. Visão Geral do Produto & Proposta de Valor

### 1.1. O que é o Produto?
Um **Micro-SaaS leve e intuitivo de suporte técnico e telemetria de erros**, desenhado sob medida para **desenvolvedores freelancers, MEIs e pequenas consultorias de TI** que prestam suporte ou sustentação de software para múltiplos clientes simultâneos.

### 1.2. O Problema Real do Usuário (Dores a resolver)
- Clientes mandam solicitações soltas no WhatsApp e e-mails que se perdem.
- Erros acontecem em produção nos sistemas dos clientes e o prestador é pego de surpresa.
- Dificuldade em demonstrar o valor e o volume de trabalho realizado ao final do mês.
- Ferramentas corporativas (Zendesk, Jira Service Desk, ServiceNow) são caras, burocráticas e complexas demais para profissionais autônomos ou equipes enxutas.

### 1.3. O Diferencial Competitivo (Secret Sauce)
Unir em uma única plataforma enxuta:
1. **Chamados humanos:** Abertos pelo cliente final de forma simples.
2. **Telemetria de erros automática:** Ingestão de logs e exceções dos sistemas mantidos via API REST com deduplicação inteligente.
3. **Relatórios executivos com 1 clique:** Prestação de contas pronta em linguagem compreensível para leigos.
4. **Identidade White-Label:** O cliente final enxerga a marca e logo do prestador no portal.

---

## 2. Personas e Modos de Experiência

```mermaid
flowchart LR
    A["Prestador de TI\n(Freelancer / MEI)"] -->|Painel Operacional| B["Workspace & Projetos"]
    B -->|Ingestão de Erros| C["API de Telemetria"]
    D["Cliente do Prestador\n(Gestor / Usuário Comum)"] -->|Portal White-Label| E["Chamados & Histórico"]
    B -->|Relatório com 1 clique| D
```

### Persona 1: O Prestador (Freelancer / Dono do Suporte)
- **Perfil:** Técnico, pragmático, atarefado, cuida de 3 a 15 clientes ao mesmo tempo.
- **Modo de Experiência (UI):** *Operate*. Precisa de alta densidade de informação, atalhos, resposta rápida, facilidade para copiar tokens de API, filtros claros de chamados e visão de SLA sem poluição visual.

### Persona 2: O Cliente Final do Prestador
- **Perfil:** Empresário, secretária, analista operacional ou gerente de loja do cliente atendido.
- **Modo de Experiência (UI):** *Simple & Reassuring*. Zero termos técnicos. Formulário acolhedor para descrever o problema, botão fácil de anexar print pelo celular e acompanhamento visual do status ("Em análise", "Em desenvolvimento", "Concluído").

---

## 3. Raio-X: O que Temos Hoje (As-Is) vs O que Teremos no Futuro (To-Be)

| Módulo / Tela | Como Funciona Hoje (Base Existente) | O que a UI/UX precisa desenhar para o Futuro (SaaS) |
|---|---|---|
| **Acesso & Entrada** | Login simples com e-mail/senha. Papéis fixos internos (`SUPORTE` e `CLIENTE`). | **Landing Page Comercial + Onboarding**: fluxo de cadastro self-service para novos prestadores, criação guiada do primeiro Workspace e seleção de plano. |
| **Painel do Prestador** | Lista tabular de chamados e gestão básica de clientes cadastrados. | **Dashboard Operacional SaaS**: visão agregada com métricas de chamados abertos, erros capturados via telemetria no dia, alertas de SLA crítico e atalhos rápidos. |
| **Hierarquia de Dados** | Usuário vinculado direto aos chamados (`User` → `Ticket`). Não há projetos. | **Workspace → Clientes → Projetos/Sistemas**: telas de gestão onde cada cliente pode ter múltiplos projetos (ex: ERP, E-commerce, App Mobile), cada um com sua chave de API e ambiente (`Prod`, `Staging`). |
| **Ingestão de Erros / API** | Geração de `ApiKey` com hash. O backend já deduplica por fingerprint. | **Developer Hub / Central de Integrações**: tela visual bonita com abas para gerar chaves de API, testar envio de eventos, ver payloads recebidos em tempo real e copiar snippets em Node, Python, PHP, cURL. |
| **Portal do Cliente** | Rota `/suporte/cliente` funcional mas com layout padrão da LTI. | **Portal do Cliente White-Label**: personalização visual onde o prestador define a logo da empresa dele, cor primária e subdomínio/link de acesso para seus clientes. |
| **Relatórios** | Tela `/suporte/relatorios` que filtra chamados por período e gera texto executivo. | **Hub de Relatórios & Compartilhamento**: layout refinado com gráficos de pizza/barras das causas de problemas, exportação em PDF executivo de alta qualidade e link público protegido por token. |
| **Planos & Assinatura** | Inexistente (sistema interno da empresa). | **Billing & Limites de Uso**: barra de progresso de cotas (erros consumidos/mês, clientes cadastrados), tela de upgrade de plano, dados de cartão e notas fiscais do SaaS. |
| **Comunicação / Notificações** | Mensagens apenas na tela ativa. Sem avisos automáticos. | **Central de Alertas & Notificações**: configuração de disparos de e-mail ao cliente, avisos de chamados no Slack/Discord e webhooks. |

---

## 4. Mapa de Navegação e Telas Futuras (Sitemap UI/UX)

```mermaid
flowchart TD
    subgraph PUBLICO ["Área Pública (Persuade)"]
        LP["Landing Page SaaS\n(Features, Preços, Demo)"]
        SIGNUP["Cadastro do Prestador\n(Criar Conta + Workspace)"]
        LOGIN["Login Unificado"]
    end

    subgraph PRESTADOR ["Painel do Prestador (Operate)"]
        DASH["Dashboard Geral\n(Alertas, SLAs, Erros Hoje)"]
        
        subgraph TICKETS_FLOW ["Atendimento"]
            TICKETS["Lista de Chamados\n(Kanban ou Tabela Dinâmica)"]
            TICKET_DET["Detalhe do Chamado\n(Ocorrências, Stack Traces, SLA)"]
        end

        subgraph CLIENTS_FLOW ["Clientes & Sistemas"]
            CLIENTS["Diretório de Clientes"]
            CLIENT_DET["Ficha do Cliente\n(Projetos, Contratos, Chaves)"]
            PROJECT_DET["Detalhe do Projeto\n(Telemetria, Erros Agrupados)"]
        end

        REPORTS["Relatórios Executivos\n(Métricas & Exportação PDF)"]
        
        subgraph SETTINGS_FLOW ["Configurações & SaaS"]
            WS_SETTINGS["Configurações do Workspace\n(Nome, Membros, Branding White-label)"]
            DEV_KEYS["Chaves de API & Webhooks"]
            BILLING["Planos, Faturas & Uso de Cotas"]
        end
    end

    subgraph CLIENTE_PORTAL ["Portal do Cliente (Simple)"]
        CLI_LOGIN["Login do Cliente ou Link Mágico"]
        CLI_HOME["Meus Chamados & Novo Chamado"]
        CLI_TRACK["Acompanhamento do Chamado\n(Timeline amigável)"]
    end

    LP --> SIGNUP --> DASH
    LOGIN --> DASH
    LOGIN --> CLI_HOME
    DASH --> TICKETS
    DASH --> CLIENTS
    DASH --> REPORTS
    DASH --> WS_SETTINGS
```

---

## 5. Detalhamento das Telas para Prototipação no Figma

### 5.1. Novas Telas (Criar do Zero)

#### Tela 1: Landing Page do SaaS (Pública)
* **Objetivo:** Converter prestadores de TI (freelancers/pequenas empresas).
* **Seções essenciais:**
  - Hero com proposta clara: *"O suporte dos seus clientes e os erros dos seus sistemas em uma única tela leve."*
  - Demonstração visual do produto (mockup do painel com telemetria + chamados).
  - Tabela comparativa: *Planilhas/WhatsApp vs Ferramentas Corporativas Pesadas vs Nosso SaaS*.
  - Tabela de Preços (ex: Free/Starter com até 2 clientes e limite de eventos; Pro com clientes ilimitados e relatórios PDF).
  - CTA para início imediato (sem exigir cartão no teste).

#### Tela 2: Onboarding Guiado (3 Passos)
* **Passo 1:** Criar seu Workspace (Nome do seu negócio/estúdio + slug do subdomínio).
* **Passo 2:** Cadastrar o primeiro cliente e primeiro projeto/sistema mantido.
* **Passo 3:** Obter a primeira chave de API e snippet de código para plugar no sistema dele OU convidar o cliente por link.

#### Tela 3: Dashboard Operacional do Prestador
* **Cards de métricas topo:**
  - Chamados Abertos (com badge de chamados próximos do vencimento do SLA).
  - Erros capturados via telemetria nas últimas 24h (com indicador se é novo ou reincidente).
  - Clientes Ativos.
  - Consumo de cota do mês (ex: `4.230 / 10.000 eventos`).
* **Feed central dividido em duas colunas:**
  - *Esquerda:* Fila prioritária de chamados aguardando resposta.
  - *Direita:* Incidentes recentes capturados pela API (agrupados por tela e gravidade).

#### Tela 4: Gestão Hierárquica (Clientes & Projetos)
* Visualização em cards ou tabela organizada:
  - Cliente (Empresa, contato responsável, plano contratado).
  - Dentro do cliente: Lista de projetos vinculados (ex: *Site Institucional*, *Portal de Vendas*, *API Backend*).
  - Cada projeto exibe seu status de saúde (último ping/erro recebido, quantidade de chamados ativos e chave de API associada).

#### Tela 5: Central de Desenvolvedor & Telemetria
* Aba dedicada com:
  - Lista de chaves de API revogáveis (com prefixo visível e data de último uso).
  - Terminal/Log viewer em tempo real: visualizador dos últimos eventos HTTP recebidos com filtro por status, origem (`FRONT`, `BACK`, `INFRA`) e cliente.
  - Snippets de integração prontos para copiar (Javascript/Fetch, Node.js, Python, PHP cURL).

#### Tela 6: Planos & Assinatura (Billing)
* Visualização clara das cotas:
  - Clientes cadastrados: `X de Y`.
  - Eventos de erro mensais: `X de Y` (com barra de progresso visual colorida).
  - Membros da equipe: `X de Y`.
* Card do plano atual com botão de upgrade/downgrade e histórico de faturas/recibos.

---

### 5.2. Telas Existentes a Evoluir / Redesenhar

#### Tela 7: Detalhe do Chamado & Investigação Técnica
* **O que já existe:** Dados do chamado, SLA e anexo de imagens.
* **O que aprimorar na UI:**
  - Layout em 2 colunas:
    - *Coluna Esquerda (65%):* Descrição do cliente, prints anexados com visualizador lightbox e campo de resposta/conclusão do suporte.
    - *Coluna Direita (35%):* Informações de telemetria vinculadas (se o chamado veio de um erro automático): contagem de ocorrências (`Ocorrências: 14x`), linha do tempo das últimas ocorrências, stack trace com botão de cópia e headers mascarados.

#### Tela 8: Portal do Cliente (White-Label)
* **O que já existe:** Visão funcional de chamados e botão para criar novo.
* **O que aprimorar na UI:**
  - Experiência mobile impecável (muitos clientes abrirão chamado tirando foto da tela com o celular).
  - Cabeçalho dinâmico exibindo a logo e cores do prestador de TI (não a marca LTI).
  - Visual simples e tranquilizador: status claros com cores padronizadas (ex: *Recebido*, *Em Análise*, *Resolvido*).

#### Tela 9: Relatórios Periódicos & Exportação
* **O que já existe:** Tabela de métricas, ranking de telas com mais erros e resumo em texto.
* **O que aprimorar na UI:**
  - Layout visual pronto para "Preview de Impressão / PDF":
    - Cabeçalho com dados do prestador e do cliente.
    - Gráfico visual da saúde do sistema no mês (disponibilidade, cumprimento de SLA).
    - Destaque das melhorias implementadas no período.
    - Botão de exportação em PDF limpo ou geração de link seguro compartilhável.

---

## 6. Diretrizes de Design System & Experiência (UI Guidelines)

### 6.1. Identidade Visual Sugerida
- **Tipografia:** Fonte sans-serif moderna, legível e neutra (ex: *Inter*, *Plus Jakarta Sans* ou *Geist*).
- **Cores & Semântica:**
  - *Fundo/Superfícies:* Tons de cinza neutro e limpo (ex: `#F8FAFC` no fundo, `#FFFFFF` em cards) com bordas sutis (`#E2E8F0`).
  - *Acentos primários:* Azul cobalto ou Indigo para ações de comando e estados interativos (passa autoridade técnica e segurança).
  - *Status de Chamados:*
    - **Aberto:** Amarelo/Âmbar acolhedor (atenção requerida).
    - **Pendente:** Azul/Ciano (em andamento/esperando validação).
    - **Fechado/Resolvido:** Verde esmeralda (sucesso/concluído).
  - *SLA:* Verde (em dia), Laranja (menos de 2 horas restantes), Vermelho (estourado).

### 6.2. Regras de Ouro de UX
1. **Zero jargão no Portal do Cliente:** Nunca exibir termos como "Fingerprint", "Stack trace", "CUID" ou "HTTP 500" para o cliente final. O prestador vê os detalhes técnicos; o cliente vê linguagem humana.
2. **Empty States Acolhedores:** Quando não houver chamados ou incidentes, telas nunca devem ficar em branco. Incluir ilustração/ícone elegante e mensagem positiva (ex: *"Tudo tranquilo por aqui. Nenhum incidente detectado nas últimas 24 horas."*).
3. **Agilidade no Copiar/Colar:** Chaves de API, links de convite e códigos de chamados devem possuir feedback visual imediato de cópia (ícone de check animado + toast).
4. **Respeito aos Limites do Prestador:** Quando o prestador estiver perto de bater a cota do plano (ex: 80% dos eventos mensais), exibir avisos gentis e informativos, nunca travas agressivas sem aviso prévio.

---

## 7. Entregáveis Esperados da Equipe de UI/UX (Figma Checklist)

- [ ] **Fluxo de Navegação (User Flow):** Mapeamento do fluxo do Prestador (do cadastro à gestão) e do Cliente (do convite ao chamado resolvido).
- [ ] **Design Tokens & UI Kit:** Biblioteca no Figma com cores, tipografia, elevações, botões, inputs, badges de status e modais.
- [ ] **Protótipos em Alta Fidelidade (Desktop & Mobile):**
  - [ ] Landing Page institucional & Pricing.
  - [ ] Fluxo de Cadastro & Onboarding (3 etapas).
  - [ ] Dashboard Geral do Prestador.
  - [ ] Ficha do Cliente e Detalhe de Projetos com Telemetria.
  - [ ] Detalhe do Chamado (com timeline de ocorrências e stack trace).
  - [ ] Portal do Cliente White-Label (Desktop + Mobile).
  - [ ] Template visual do Relatório Mensal (versão tela e versão PDF).
  - [ ] Tela de Configurações, Branding e Billing/Planos.
- [ ] **Protótipo Interativo:** Fluxo principal navegável para testes de usabilidade com freelancers e MEIs convidados.
