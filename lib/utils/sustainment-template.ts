import { SustainmentCategory } from "@prisma/client";

export interface SustainmentTemplateItem {
  category: SustainmentCategory;
  title: string;
}

export const SUSTAINMENT_LARAVEL_ANGULAR_TEMPLATE: SustainmentTemplateItem[] = [
  {
    category: SustainmentCategory.UPTIME,
    title: "Monitoramento contínuo de disponibilidade (API Laravel 8 & Frontend Angular 13)",
  },
  {
    category: SustainmentCategory.BACKUP,
    title: "Validação de integridade dos backups automáticos (Banco de Dados e Storage cPanel)",
  },
  {
    category: SustainmentCategory.DATABASE,
    title: "Auditoria de saúde do banco de dados, conexões e otimização de consultas",
  },
  {
    category: SustainmentCategory.SECURITY,
    title: "Auditoria de pacotes e segurança (composer audit / npm audit e logs)",
  },
  {
    category: SustainmentCategory.INFRASTRUCTURE,
    title: "Verificação de uso de disco, cron scheduler Laravel e rotação de logs no cPanel",
  },
  {
    category: SustainmentCategory.UPTIME,
    title: "Conferência de certificados SSL, headers HTTPS e latência dos endpoints críticos",
  },
];

export const SUSTAINMENT_CATEGORY_LABELS: Record<SustainmentCategory, string> = {
  UPTIME: "Disponibilidade",
  SECURITY: "Segurança",
  BACKUP: "Backup",
  DATABASE: "Banco de Dados",
  INFRASTRUCTURE: "Infraestrutura",
};

export function getCurrentReferenceMonth(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function isValidReferenceMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value.trim());
}
