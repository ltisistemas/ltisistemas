# Status de Implementação: Transição do Suporte para Micro-SaaS

Este documento consolida o diagnóstico de maturidade da base de código atual da **LTI Sistemas** frente à visão descrita em [saas-product-vision.md](saas-product-vision.md).

---

## 1. Resumo Executivo

O sistema atual já possui aproximadamente **70% do motor operacional** necessário para o produto funcionar. As rotinas diárias de atendimento, ingestão de erros, cálculo de SLA e geração de relatórios de prestação de contas estão implementadas, testadas e em uso.

No entanto, a arquitetura atual opera no modelo **Single-Tenant (Uso Interno)**. O principal salto para transformar o portal em um **Micro-SaaS independente** para freelancers e empresas de TI não é criar as funções de suporte do zero, mas sim **encapsular os recursos existentes em torno de uma camada Multi-Tenant (`Workspace`)**, com controle de planos/limites e cadastro self-service.

---

## 2. O que JÁ ESTÁ IMPLEMENTADO

| Capacidade | Status | Detalhamento Técnico | Arquivos de Referência |
|---|:---:|---|---|
| **Gestão de Chamados** | **100%** | Chamados com código legível (`#0001`), status (`ABERTO`, `PENDENTE`, `FECHADO`), tipos (`BUG`, `FEATURE`, etc.), cálculo automático de SLA (6 horas para triagem) e upload de até 3 capturas de tela com compressão Base64. | `lib/actions/ticket-actions.ts`<br>`app/suporte/chamados/page.tsx`<br>`components/suporte/TicketsClientView.tsx` |
| **Ingestão de Incidentes por API** | **100%** | Endpoint REST `/api/v1/incidents` para envio programático de erros por sistemas externos via chave de API (`ApiKey`) revogável com hash SHA-256. | `app/api/v1/incidents/route.ts`<br>`lib/services/incident-ingestion.ts`<br>`lib/auth/api-auth-middleware.ts` |
| **Deduplicação Inteligente** | **100%** | Agrupamento de erros idênticos através de `fingerprint` (SHA-256 de origem + módulo/tela + título + erro), evitando abertura redundante de chamados e acumulando histórico em `TicketOccurrence` com contador `occurrenceCount`. | `lib/utils/incident-fingerprint.ts`<br>`lib/services/incident-ingestion.ts` |
| **Sanitização de Payloads** | **100%** | Mascaramento automático de dados sensíveis (senhas, tokens, dados pessoais) e corte de stack traces excessivos antes do armazenamento. | `lib/utils/incident-fingerprint.ts` |
| **Portal do Cliente (Self-Service)** | **100%** | Interface dedicada para o cliente final autenticado (`CLIENTE`) abrir novos chamados, acompanhar SLA e consultar histórico em tempo real. | `app/suporte/cliente/page.tsx`<br>`components/suporte/ClientHub360View.tsx` |
| **Relatórios Executivos Periódicos** | **100%** | Agregação por cliente e período com taxa de resolução, cumprimento de SLA, ranking de telas com mais incidentes, divisão por origem (Front, Back, Infra) e texto executivo pronto para envio ao cliente. | `lib/actions/report-actions.ts`<br>`app/suporte/relatorios/page.tsx`<br>`lib/utils/report-copy.ts` |
| **Gestão de Clientes e Acessos** | **100%** | Cadastro de clientes, definição de dados da empresa, URL do sistema atendido, redefinição de credenciais de acesso e gerenciamento de chaves de API. | `app/suporte/usuarios/page.tsx`<br>`components/suporte/UsersClientView.tsx`<br>`lib/actions/auth-actions.ts` |

### Bônus Operacional (Além do MVP original do documento)
Além do escopo inicial de suporte, a base atual já conta com:
- **Esteira Comercial Integrada:** Contratos de manutenção recorrente (`ClientContract`), controle de faturamento/contas a receber mensal (`ClientReceivable`) e propostas comerciais (`ClientProposal`).
- **Módulo Fiscal Nacional (NFS-e):** Geração de DPS XML, assinatura digital com certificado A1 (.pfx/.p12), comunicação com a API Nacional de NFS-e e visualização/download de DANFSE.

---

## 3. O que FALTA para virar Micro-SaaS

Para transformar a ferramenta em uma plataforma comercializável para múltiplos prestadores independentes, restam os seguintes gaps estruturais:

### 3.1. Arquitetura Multi-Tenant Baseada em Tabela (`workspaceId`)
- **Decisão Arquitetural Confirmada:** O multi-tenancy será **lógico (via tabela / Shared Database, Shared Schema)** com coluna discriminadora `workspaceId`, e **NÃO** via bancos de dados ou schemas separados por cliente.
  - *Vantagens para o Micro-SaaS:* Custo operacional previsível (um único banco de dados PostgreSQL), migrações simples via Prisma (`prisma migrate deploy` atende a todos simultaneamente), pool de conexões único e métricas globais consolidadas.
- **Situação atual:** As tabelas do banco (`User`, `Ticket`, `ApiKey`, `ClientContract`) pertencem a uma única instância da LTI Sistemas. Os papéis existentes são apenas `SUPORTE` e `CLIENTE`.
- **Necessário:**
  - Criar o modelo `Workspace` (ou `Tenant`) no Prisma.
  - Adicionar chave estrangeira e índice composto `workspaceId` em todas as tabelas operacionais (`User`, `Ticket`, `TicketOccurrence`, `ApiKey`, etc.).
  - Criar relação NxN de membros (`WorkspaceMember`) com papéis granulares (`OWNER`, `AGENT`, `BILLING`).
  - Isolar estritamente leituras e escritas no backend para impedir acesso cruzado entre prestadores (injetando `workspaceId` obrigatório em todas as queries).

### 3.2. Entidade Projeto / Sistema
- **Situação atual:** O cliente possui apenas um campo simples `systemUrl` ou o nome da tela preenchido no chamado.
- **Necessário:**
  - Criar o modelo `Project` subordinado ao Cliente.
  - Permitir que cada Projeto possua suas próprias chaves de telemetria (`ApiKey`) e ambiente (`PROD`, `STAGING`).

### 3.3. Onboarding Self-Service para Prestadores
- **Situação atual:** Novos clientes e prestadores são inseridos administrativamente por quem já está logado.
- **Necessário:**
  - Tela pública de cadastro do prestador (criar conta pessoal e workspace inicial).
  - Fluxo de convite para os clientes finais (via e-mail ou link seguro de primeiro acesso).

### 3.4. Notificações Automáticas
- **Situação atual:** Notificações e feedbacks ocorrem apenas em tempo de visualização de tela.
- **Necessário:**
  - Integração de mensageria (Resend/SendGrid/SES) para disparar e-mails automáticos ao cliente quando um chamado for criado, respondido ou resolvido.

### 3.5. Planos, Medição de Cotas e Billing
- **Situação atual:** Sem limites de uso no sistema.
- **Necessário:**
  - Medição de consumo por workspace (ex: volume de incidentes/mês, quantidade de clientes ativos).
  - Bloqueio ou aviso de cota atingida.
  - Integração de cobrança recorrente (Stripe, Asaas ou similar) para assinaturas do SaaS.

### 3.6. Validação e Descoberta (Fase 0 da Visão)
- **Necessário:**
  - Realizar entrevistas com o público-alvo (freelancers, MEIs e pequenas consultorias de TI) para calibrar a proposta de valor, precificação e canais prioritários.

---

## 4. Próximos Passos Recomendados

```mermaid
flowchart TD
    A["Fase 1: Multi-Tenancy (Workspace)"] --> B["Fase 2: Entidade Projeto + Chaves por Projeto"]
    B --> C["Fase 3: Self-Service Signup & Convites"]
    C --> D["Fase 4: Notificações Transacionais (E-mail)"]
    D --> E["Fase 5: Cotas de Uso e Billing SaaS"]
```

1. **Modelagem do Prisma:** Definir `Workspace` e associar `tickets`, `api_keys` e `users` ao `workspaceId`.
2. **Refatoração dos Server Actions:** Adicionar validação de tenant (`requireWorkspaceSession`) em todas as queries.
3. **Página de Registro Público:** Implementar `/cadastro` para novos prestadores.
4. **Disparo de E-mails:** Integrar provedor transacional para envio de avisos de chamados.
