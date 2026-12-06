# client-commercial-management Specification

## Purpose

Estende a gestão comercial e contratual de clientes para suportar checklists mensais auditáveis de sustentação preventiva vinculados a contratos ativos, incluindo aplicação em 1 clique do template padrão Laravel/Angular e registro de evidências técnicas.

## Requirements

### Requirement: Contract Monthly Sustainment Checklist Model
The system SHALL persist monthly preventive sustainment items in `SustainmentChecklistItem` linked to `ClientContract`, storing `contractId`, `referenceMonth` (`YYYY-MM`), `category` (`UPTIME`, `SECURITY`, `BACKUP`, `DATABASE`, `INFRASTRUCTURE`), `title`, `isCompleted`, `completedAt`, and `evidenceNote`.

#### Scenario: Persisting checklist item for a contract and month
- **WHEN** a support user creates or generates a preventive checklist item for an existing contract and `YYYY-MM` reference month
- **THEN** the system stores the item linked to that contract with `isCompleted` defaulting to `false`

### Requirement: One-Click Monthly Template Application (Laravel/Angular)
The system SHALL provide a **"Sustentação Preventiva"** tab in `ClientHub360View` with an **"Aplicar Template Mensal (Laravel/Angular)"** action that populates the 6 standard monthly routines for the selected contract and reference month without duplicating items already present.

#### Scenario: Applying the monthly Laravel/Angular template
- **WHEN** a support user selects a contract and reference month (`YYYY-MM`) and clicks **"Aplicar Template Mensal (Laravel/Angular)"**
- **THEN** the system creates the 6 standard preventive items across `UPTIME`, `SECURITY`, `BACKUP`, `DATABASE`, and `INFRASTRUCTURE` for that contract and month

#### Scenario: Re-applying template idempotently
- **WHEN** a support user clicks **"Aplicar Template Mensal (Laravel/Angular)"** for a contract and month that already have some or all template items
- **THEN** the system skips existing items with matching titles and creates only missing items

### Requirement: Checklist Evidence Tracking and Role Authorization
The system SHALL allow authenticated `SUPORTE` users to toggle item completion (automatically setting or clearing `completedAt`), edit `evidenceNote`, and delete checklist items, while restricting all mutations from `CLIENTE` users and allowing clients to read only their own contracts' checklist items.

#### Scenario: Support user completes a checklist item with evidence
- **WHEN** a `SUPORTE` user marks a checklist item as completed and saves an `evidenceNote`
- **THEN** the system sets `isCompleted = true`, records `completedAt`, and persists the `evidenceNote`

#### Scenario: Client user attempts to mutate checklist
- **WHEN** a `CLIENTE` user attempts to apply a template, toggle completion, update evidence, or delete a checklist item
- **THEN** the system rejects the operation with an authorization error
