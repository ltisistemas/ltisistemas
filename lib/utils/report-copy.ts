import { IncidentOrigin } from "@prisma/client";

export interface OriginStat {
  origin: IncidentOrigin;
  label: string;
  count: number;
  percentage: number;
}

export interface ScreenStat {
  screenName: string;
  count: number;
  percentage: number;
}

export interface PreventiveChecklistCopyItem {
  category: string;
  title: string;
  isCompleted: boolean;
  evidenceNote?: string | null;
  completedAt?: Date | string | null;
}

export interface PreventiveCopyInput {
  uptimePercentage: number | null;
  totalHealthchecks: number;
  successfulHealthchecks: number;
  failedHealthchecks: number;
  avgResponseTimeMs: number | null;
  preventiveRoutinesCount: number;
  hasTelemetry: boolean;
  checklistItems: PreventiveChecklistCopyItem[];
}

export interface ExecutiveCopy {
  headline: string;
  greeting: string;
  executiveSummary: string;
  stabilityDiagnostic: string;
  telemetryInsights: string;
  actionPlan: string;
  preventiveSustainment: string;
  fullFormattedText: string;
}

/**
 * Redige o parecer executivo formal com alto padrão de copywriting.
 */
export function generateExecutiveCopy(params: {
  companyName: string;
  contactName: string;
  formattedRange: string;
  totalTickets: number;
  closedTickets: number;
  openTickets: number;
  pendingTickets: number;
  resolutionRate: number;
  slaComplianceRate: number;
  totalOccurrences: number;
  originBreakdown: OriginStat[];
  topScreens: ScreenStat[];
  includeSla?: boolean;
  preventive?: PreventiveCopyInput;
}): ExecutiveCopy {
  const {
    companyName,
    contactName,
    formattedRange,
    totalTickets,
    closedTickets,
    openTickets,
    pendingTickets,
    resolutionRate,
    slaComplianceRate,
    totalOccurrences,
    originBreakdown,
    topScreens,
    includeSla = true,
    preventive,
  } = params;

  const headline = `Relatório Executivo Mensal de Sustentação & Telemetria — ${companyName}`;
  const greeting = `Prezados Gestores da ${companyName} (A/C ${contactName || "Diretoria e TI"}),`;

  const uptimePct =
    preventive?.hasTelemetry && preventive.totalHealthchecks > 0
      ? preventive.uptimePercentage
      : null;
  const hasTelemetry = uptimePct !== null;
  const totalChecks = preventive ? preventive.totalHealthchecks : 0;
  const completedChecklist = preventive
    ? preventive.checklistItems.filter((i) => i.isCompleted).length
    : 0;
  const totalChecklist = preventive ? preventive.checklistItems.length : 0;

  let executiveSummary = "";
  let stabilityDiagnostic = "";
  let telemetryInsights = "";
  let actionPlan = "";

  if (totalTickets === 0) {
    const uptimeLabel =
      uptimePct !== null
        ? `disponibilidade apurada de ${uptimePct.toFixed(2)}%`
        : "disponibilidade não apurada por ausência de verificações automáticas";

    executiveSummary = `Relatório de sustentação referente ao período de ${formattedRange}. Não foram registrados incidentes corretivos. A ${uptimeLabel}.`;
    stabilityDiagnostic =
      uptimePct === null
        ? "A ausência de chamados corretivos não comprova a disponibilidade do ambiente. Não há verificações automáticas registradas para apurar o uptime deste período."
        : `Não foram registrados incidentes corretivos. A telemetria registrou ${uptimePct.toFixed(2)}% de disponibilidade em ${totalChecks} verificações automáticas; esse dado descreve as verificações recebidas, sem atribuir causalidade entre monitoramento e ausência de chamados.`;
    telemetryInsights = hasTelemetry
      ? `Foram executadas ${totalChecks} verificações automáticas de saúde: ${preventive?.successfulHealthchecks ?? 0} saudáveis e ${preventive?.failedHealthchecks ?? 0} com falha${preventive?.avgResponseTimeMs !== null && preventive?.avgResponseTimeMs !== undefined ? `, com latência média de ${preventive.avgResponseTimeMs} ms` : ""}.`
      : "Não foram registradas verificações automáticas de saúde no período; portanto, não é possível inferir por telemetria se houve falhas ou degradação.";
    actionPlan = `Recomendamos a manutenção das rotinas preventivas atuais, auditoria contínua de backups/dependências e prosseguimento no plano de evolução contínua das aplicações.`;
  } else {
    const mainOrigin = originBreakdown.length > 0 ? originBreakdown[0] : null;
    const topScreen = topScreens.length > 0 ? topScreens[0] : null;

    if (includeSla) {
      executiveSummary = `Apresentamos o balanço executivo de atendimento técnico e telemetria referente ao período de ${formattedRange}. No intervalo, foram processados ${totalTickets} ${totalTickets === 1 ? "chamado" : "chamados"}, com uma taxa de resolução de ${resolutionRate.toFixed(1)}% e índice de cumprimento de SLA contratual de ${slaComplianceRate.toFixed(1)}%.`;
    } else {
      executiveSummary = `Apresentamos o balanço executivo de atendimento técnico e telemetria referente ao período de ${formattedRange}. No intervalo, foram processados ${totalTickets} ${totalTickets === 1 ? "chamado" : "chamados"}, com uma taxa de resolução de ${resolutionRate.toFixed(1)}% e atendimento ágil pela equipe técnica.`;
    }

    stabilityDiagnostic = `Do total de demandas gerenciadas, ${closedTickets} ${closedTickets === 1 ? "chamado foi completamente solucionado" : "chamados foram completamente solucionados"}, restando ${openTickets + pendingTickets} ${openTickets + pendingTickets === 1 ? "incidente em análise prioritária" : "incidentes em análise prioritária"} pela equipe de engenharia de suporte. A prontidão do time técnico garantiu o restabelecimento ágil dos serviços afetados.`;

    if (totalOccurrences > totalTickets) {
      telemetryInsights = `Através do sistema de telemetria automatizada, foram interceptadas e deduplicadas ${totalOccurrences} ocorrências brutas em ${totalTickets} incidentes únicos. A maior concentração de apontamentos situou-se na camada de ${mainOrigin?.label || "Serviços"} (${mainOrigin?.percentage.toFixed(0) || 0}% dos registros)${topScreen ? `, com foco principal no módulo "${topScreen.screenName}"` : ""}.`;
    } else {
      telemetryInsights = `A maior incidência dos chamados esteve associada à camada de ${mainOrigin?.label || "Sistemas"} (${mainOrigin?.percentage.toFixed(0) || 0}%)${topScreen ? `, com atenção especial ao módulo "${topScreen.screenName}"` : ""}. Todas as ocorrências foram devidamente rastreadas com captura de contexto e stack-trace.`;
    }

    actionPlan = `Para o próximo ciclo operacional, recomendamos: 1) Reforço nos testes de regressão no módulo "${topScreen ? topScreen.screenName : "Geral"}"; 2) Otimização dos fluxos na camada de ${mainOrigin?.label || "Backend/Serviços"}; e 3) Monitoramento preventivo contínuo dos tempos de resposta das integrações.`;
  }

  const preventiveLines: string[] = [
    uptimePct !== null
      ? `Disponibilidade apurada (Uptime): ${uptimePct.toFixed(2)}% (${preventive?.successfulHealthchecks ?? 0}/${totalChecks} verificações automáticas saudáveis${preventive?.avgResponseTimeMs !== null && preventive?.avgResponseTimeMs !== undefined ? `, latência média de ${preventive.avgResponseTimeMs} ms` : ""}).`
      : "Disponibilidade não apurada: nenhuma verificação automática registrada no período.",
  ];
  if (preventive && preventive.preventiveRoutinesCount > 0) {
    preventiveLines.push(
      `Rotinas automatizadas de manutenção registradas via API: ${preventive.preventiveRoutinesCount}.`
    );
  }
  if (totalChecklist > 0) {
    preventiveLines.push(
      `Checklist contratual de sustentação preventiva: ${completedChecklist}/${totalChecklist} rotinas concluídas no período.`
    );
    preventive?.checklistItems.forEach((item) => {
      const statusMark = item.isCompleted ? "[CONCLUÍDO]" : "[PENDENTE]";
      const evidence = item.evidenceNote ? ` — Evidência: ${item.evidenceNote}` : "";
      preventiveLines.push(`  • ${statusMark} [${item.category}] ${item.title}${evidence}`);
    });
  } else if (hasTelemetry) {
    preventiveLines.push(
      `Monitoramento ativo contínuo e rotinas de sustentação preventiva mantidas em operação.`
    );
  } else {
    preventiveLines.push(
      `Nenhuma rotina preventiva foi registrada no checklist deste período.`
    );
  }

  const preventiveSustainment = preventiveLines.join("\n");

  // Monta texto formatado integral para e-mail/WhatsApp/Markdown
  const kpiLines = [
    `- Disponibilidade (Uptime): ${uptimePct !== null ? `${uptimePct.toFixed(2)}%` : "não apurada"} (${totalChecks} verificações automáticas)`,
    `- Total de Chamados Processados: ${totalTickets}`,
    `- Chamados Solucionados: ${closedTickets} (${resolutionRate.toFixed(1)}%)`,
    `- Chamados em Andamento: ${openTickets + pendingTickets}`,
  ];
  if (includeSla) {
    kpiLines.push(`- Cumprimento de SLA Contratual: ${slaComplianceRate.toFixed(1)}%`);
  }
  kpiLines.push(`- Ocorrências de Telemetria Interceptadas: ${totalOccurrences}`);
  if (totalChecklist > 0) {
    kpiLines.push(`- Checklist Preventivo Concluído: ${completedChecklist}/${totalChecklist}`);
  }

  const fullFormattedText = [
    `# ${headline}`,
    `*Período de Apuração: ${formattedRange}*`,
    ``,
    `${greeting}`,
    ``,
    `### 1. Síntese Executiva & Nível de Serviço ${includeSla ? "(SLA)" : "Operacional"}`,
    executiveSummary,
    ``,
    `**Indicadores Chave de Desempenho:**`,
    ...kpiLines,
    ``,
    `### 2. Diagnóstico de Estabilidade Técnica`,
    stabilityDiagnostic,
    ``,
    `### 3. Análise de Telemetria e Camadas Afetadas`,
    telemetryInsights,
    ``,
    originBreakdown.length > 0
      ? `**Distribuição por Origem:**\n` +
        originBreakdown
          .map((o) => `  • ${o.label}: ${o.count} (${o.percentage.toFixed(1)}%)`)
          .join("\n")
      : "",
    ``,
    `### 4. Recomendações e Próximos Passos`,
    actionPlan,
    ``,
    `### 5. Sustentação Preventiva, Disponibilidade e Segurança`,
    preventiveSustainment,
    ``,
    `---`,
    `*Relatório emitido pela Central de Suporte & Telemetria — LTI Sistemas*`,
  ]
    .filter((line) => line !== null && line !== undefined)
    .join("\n");

  return {
    headline,
    greeting,
    executiveSummary,
    stabilityDiagnostic,
    telemetryInsights,
    actionPlan,
    preventiveSustainment,
    fullFormattedText,
  };
}
