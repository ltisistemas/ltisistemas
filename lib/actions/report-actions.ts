"use server";

import { prisma } from "../db/prisma";
import { requireSession } from "../auth/session";
import {
  TicketStatus,
  TicketType,
  IncidentOrigin,
  IncidentEventType,
  SustainmentCategory,
} from "@prisma/client";
import { ActionResult } from "./auth-actions";
import { formatTicketCode } from "../utils/ticket-code";
import {
  calculateUptimeSummary,
  isHealthFailureIncident,
  UptimeCalculationItem,
} from "../utils/uptime";
import { getCurrentReferenceMonth } from "../utils/sustainment-template";

export interface ClientReportFilter {
  clientId?: string;
  startDate: string; // ISO string or YYYY-MM-DD
  endDate: string; // ISO string or YYYY-MM-DD
}

import {
  generateExecutiveCopy,
  OriginStat,
  ScreenStat,
  ExecutiveCopy,
} from "../utils/report-copy";
import { readClientPeriodEvidence } from "../services/manual-report-evidence";
import {
  generateGeminiReportCopySections,
  mergeGeminiReportCopy,
} from "../services/gemini-report-copy";

export type { OriginStat, ScreenStat, ExecutiveCopy };

export interface ReportTicketItem {
  id: string;
  ticketNumber: number;
  code: string;
  title: string;
  screenName: string;
  type: TicketType;
  status: TicketStatus;
  origin: IncidentOrigin;
  occurrenceCount: number;
  createdAt: Date;
  resolvedAt: Date | null;
  slaDueAt: Date;
  slaMet: boolean;
}

export interface PreventiveChecklistReportItem {
  id: string;
  contractTitle: string;
  referenceMonth: string;
  category: SustainmentCategory;
  title: string;
  isCompleted: boolean;
  completedAt: Date | null;
  evidenceNote: string | null;
}

export interface PreventiveSustainmentSummary {
  uptimePercentage: number | null;
  totalHealthchecks: number;
  successfulHealthchecks: number;
  failedHealthchecks: number;
  avgResponseTimeMs: number | null;
  preventiveRoutinesCount: number;
  hasTelemetry: boolean;
  checklistCompletedCount: number;
  checklistTotalCount: number;
  checklistItems: PreventiveChecklistReportItem[];
}

export interface ClientReportData {
  client: {
    id: string;
    name: string;
    company: string;
    email: string;
    contractNumber: string | null;
  } | null;
  period: {
    startDate: string;
    endDate: string;
    formattedRange: string;
  };
  metrics: {
    totalTickets: number;
    closedTickets: number;
    openTickets: number;
    pendingTickets: number;
    resolutionRate: number; // 0 to 100
    slaComplianceRate: number; // 0 to 100
    totalOccurrences: number;
    avgOccurrencesPerTicket: number;
  };
  originBreakdown: OriginStat[];
  topScreens: ScreenStat[];
  preventiveSustainment: PreventiveSustainmentSummary;
  executiveCopy: ExecutiveCopy;
  tickets: ReportTicketItem[];
}

const ORIGIN_LABELS: Record<IncidentOrigin, string> = {
  FRONT: "Frontend / Interface",
  BACK: "Backend / Serviços",
  INFRA: "Infraestrutura / Redes",
  EVENT: "Eventos / Webhooks",
  OUTROS: "Geral / Outros",
};

function parseYearMonthFromInput(dateStr: string, fallback: Date): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})/.exec(dateStr.trim());
  if (match) {
    return { year: Number(match[1]), month: Number(match[2]) };
  }
  return { year: fallback.getFullYear(), month: fallback.getMonth() + 1 };
}

function getReferenceMonthsInRange(
  startDateStr: string,
  endDateStr: string,
  startDate: Date,
  endDate: Date
): string[] {
  const startYM = parseYearMonthFromInput(startDateStr, startDate);
  const endYM = parseYearMonthFromInput(endDateStr, endDate);

  const months: string[] = [];
  let curYear = startYM.year;
  let curMonth = startYM.month;
  let guard = 0;

  while (
    (curYear < endYM.year || (curYear === endYM.year && curMonth <= endYM.month)) &&
    guard < 36
  ) {
    months.push(`${curYear}-${String(curMonth).padStart(2, "0")}`);
    curMonth++;
    if (curMonth > 12) {
      curMonth = 1;
      curYear++;
    }
    guard++;
  }

  return months.length > 0 ? months : [getCurrentReferenceMonth(startDate)];
}

/**
 * Server Action para geração e agregação do relatório periódico do cliente.
 */
export async function getClientReportAction(
  filter: ClientReportFilter
): Promise<ActionResult<ClientReportData>> {
  try {
    const session = await requireSession();

    let targetClientId = filter.clientId;

    // Se for CLIENTE, restringe obrigatoriamente aos seus próprios dados
    if (session.role === "CLIENTE") {
      targetClientId = session.userId;
    } else if (targetClientId === "ALL" || !targetClientId) {
      targetClientId = undefined;
    }

    // Normaliza datas
    const startDate = new Date(filter.startDate);
    startDate.setHours(0, 0, 0, 0);

    const endDate = new Date(filter.endDate);
    endDate.setHours(23, 59, 59, 999);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return {
        success: false,
        error: "Datas inválidas fornecidas para o relatório.",
      };
    }

    const referenceMonths = getReferenceMonthsInRange(
      filter.startDate,
      filter.endDate,
      startDate,
      endDate
    );

    // Formata o label do período (ex: 01/09/2026 até 30/09/2026)
    const formattedRange = `${startDate.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })} até ${endDate.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })}`;

    // Busca o cliente específico se fornecido
    let targetClientUser = null;
    if (targetClientId) {
      targetClientUser = await prisma.user.findUnique({
        where: { id: targetClientId },
        select: {
          id: true,
          name: true,
          company: true,
          email: true,
          contractNumber: true,
        },
      });
    }

    // Query de registros e checklist em paralelo
    const [allTickets, rawChecklistItems] = await Promise.all([
      prisma.ticket.findMany({
        where: {
          ...(targetClientId ? { userId: targetClientId } : {}),
          createdAt: {
            gte: startDate,
            lte: endDate,
          },
          deletedAt: null,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              company: true,
              email: true,
            },
          },
          occurrences: {
            select: {
              id: true,
              occurredAt: true,
              isHealthy: true,
              responseTimeMs: true,
              payload: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sustainmentChecklistItem.findMany({
        where: {
          ...(targetClientId ? { contract: { userId: targetClientId } } : {}),
          referenceMonth: { in: referenceMonths },
        },
        include: {
          contract: {
            select: { title: true },
          },
        },
        orderBy: [{ referenceMonth: "desc" }, { createdAt: "asc" }],
      }),
    ]);

    // Separa chamados corretivos de telemetria preventiva
    const correctiveTickets = allTickets.filter(
      (t) => ((t as any).eventType ?? IncidentEventType.INCIDENT) === IncidentEventType.INCIDENT
    );
    const healthcheckTickets = allTickets.filter(
      (t) => (t as any).eventType === IncidentEventType.HEALTHCHECK
    );
    const preventiveRoutineTickets = allTickets.filter(
      (t) => (t as any).eventType === IncidentEventType.PREVENTIVE_ROUTINE
    );

    // Monta itens para cálculo de uptime
    const uptimeItems: UptimeCalculationItem[] = [];
    for (const hc of healthcheckTickets) {
      const occs = (hc as any).occurrences as Array<{
        isHealthy?: boolean | null;
        responseTimeMs?: number | null;
        payload?: string | null;
      }> | undefined;

      if (occs && occs.length > 0) {
        for (const occ of occs) {
          uptimeItems.push({
            isHealthy: occ.isHealthy,
            responseTimeMs: occ.responseTimeMs,
            payload: occ.payload,
          });
        }
      } else {
        const count = Math.max(hc.occurrenceCount || 1, 1);
        for (let i = 0; i < count; i++) {
          uptimeItems.push({ isHealthy: true });
        }
      }

    }

    for (const inc of correctiveTickets) {
      if (isHealthFailureIncident(inc)) {
        const occs = (inc as any).occurrences as Array<{
          responseTimeMs?: number | null;
          payload?: string | null;
        }> | undefined;
        if (occs && occs.length > 0) {
          for (const occ of occs) {
            uptimeItems.push({
              isHealthy: false,
              isHealthFailure: true,
              responseTimeMs: occ.responseTimeMs,
              payload: occ.payload,
            });
          }
        } else {
          uptimeItems.push({ isHealthy: false, isHealthFailure: true });
        }
      }
    }

    const uptimeSummary = calculateUptimeSummary(uptimeItems);
    const preventiveRoutinesCount = preventiveRoutineTickets.reduce((sum, t) => {
      const occs = (t as any).occurrences as Array<unknown> | undefined;
      return sum + (occs && occs.length > 0 ? occs.length : t.occurrenceCount || 1);
    }, 0);

    const checklistItems: PreventiveChecklistReportItem[] = (rawChecklistItems || []).map((item) => ({
      id: item.id,
      contractTitle: item.contract?.title || "Contrato de Sustentação",
      referenceMonth: item.referenceMonth,
      category: item.category,
      title: item.title,
      isCompleted: item.isCompleted,
      completedAt: item.completedAt,
      evidenceNote: item.evidenceNote,
    }));

    const checklistCompletedCount = checklistItems.filter((i) => i.isCompleted).length;
    const preventiveSustainment: PreventiveSustainmentSummary = {
      ...uptimeSummary,
      preventiveRoutinesCount,
      checklistCompletedCount,
      checklistTotalCount: checklistItems.length,
      checklistItems,
    };

    // Cálculos de métricas corretivas
    const totalTickets = correctiveTickets.length;
    const closedTickets = correctiveTickets.filter((t) => t.status === "FECHADO").length;
    const openTickets = correctiveTickets.filter((t) => t.status === "ABERTO").length;
    const pendingTickets = correctiveTickets.filter((t) => t.status === "PENDENTE").length;

    const resolutionRate =
      totalTickets > 0 ? (closedTickets / totalTickets) * 100 : 100;

    let slaMetCount = 0;
    const reportTicketItems: ReportTicketItem[] = correctiveTickets.map((t) => {
      const isClosed = t.status === "FECHADO";
      const resolvedAt = isClosed ? t.updatedAt : null;
      const slaMet = isClosed
        ? t.updatedAt.getTime() <= t.slaDueAt.getTime()
        : new Date().getTime() <= t.slaDueAt.getTime();

      if (slaMet) slaMetCount++;

      return {
        id: t.id,
        ticketNumber: t.ticketNumber,
        code: formatTicketCode(t),
        title: t.title,
        screenName: t.screenName,
        type: t.type || TicketType.BUG,
        status: t.status,
        origin: t.origin,
        occurrenceCount: t.occurrenceCount,
        createdAt: t.createdAt,
        resolvedAt,
        slaDueAt: t.slaDueAt,
        slaMet,
      };
    });

    const slaComplianceRate =
      totalTickets > 0 ? (slaMetCount / totalTickets) * 100 : 100;

    const totalOccurrences = correctiveTickets.reduce(
      (sum, t) => sum + (t.occurrenceCount || 1),
      0
    );
    const avgOccurrencesPerTicket =
      totalTickets > 0 ? Number((totalOccurrences / totalTickets).toFixed(1)) : 1;

    // Agrupamento por Origem
    const originMap = new Map<IncidentOrigin, number>();
    Object.values(IncidentOrigin).forEach((orig) => originMap.set(orig, 0));

    correctiveTickets.forEach((t) => {
      const count = originMap.get(t.origin) || 0;
      originMap.set(t.origin, count + 1);
    });

    const originBreakdown: OriginStat[] = Array.from(originMap.entries())
      .filter(([_, count]) => count > 0)
      .map(([origin, count]) => ({
        origin,
        label: ORIGIN_LABELS[origin] || origin,
        count,
        percentage: totalTickets > 0 ? (count / totalTickets) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // Agrupamento por Top Telas / Módulos
    const screenMap = new Map<string, number>();
    correctiveTickets.forEach((t) => {
      const screen = t.screenName || "Geral";
      screenMap.set(screen, (screenMap.get(screen) || 0) + 1);
    });

    const topScreens: ScreenStat[] = Array.from(screenMap.entries())
      .map(([screenName, count]) => ({
        screenName,
        count,
        percentage: totalTickets > 0 ? (count / totalTickets) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Nome da Empresa e Contato para Copywriting
    const companyName =
      targetClientUser?.company ||
      (correctiveTickets.length > 0 && correctiveTickets[0].user?.company
        ? correctiveTickets[0].user.company
        : targetClientId
        ? "Cliente Corporativo"
        : "Todos os Clientes");

    const contactName =
      targetClientUser?.name ||
      (correctiveTickets.length > 0 && correctiveTickets[0].user?.name
        ? correctiveTickets[0].user.name
        : "Gestão de TI");

    const executiveCopy = generateExecutiveCopy({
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
      preventive: preventiveSustainment,
    });

    const reportData: ClientReportData = {
      client: targetClientUser
        ? {
            id: targetClientUser.id,
            name: targetClientUser.name,
            company: targetClientUser.company,
            email: targetClientUser.email,
            contractNumber: targetClientUser.contractNumber,
          }
        : null,
      period: {
        startDate: filter.startDate,
        endDate: filter.endDate,
        formattedRange,
      },
      metrics: {
        totalTickets,
        closedTickets,
        openTickets,
        pendingTickets,
        resolutionRate,
        slaComplianceRate,
        totalOccurrences,
        avgOccurrencesPerTicket,
      },
      originBreakdown,
      topScreens,
      preventiveSustainment,
      executiveCopy,
      tickets: reportTicketItems,
    };

    return {
      success: true,
      data: reportData,
    };
  } catch (error: any) {
    console.error("Erro ao gerar relatório de suporte:", error);
    return {
      success: false,
      error: error.message || "Falha ao gerar relatório de suporte.",
    };
  }
}

export async function generateGeminiExecutiveCopyAction(input: {
  clientId: string;
  startDate: string;
  endDate: string;
  includeSla?: boolean;
}): Promise<ActionResult<ExecutiveCopy>> {
  try {
    const session = await requireSession();
    if (session.role !== "SUPORTE") {
      return {
        success: false,
        error: "A geração de copy com Gemini é exclusiva da equipe de suporte.",
      };
    }

    if (
      !input ||
      typeof input.clientId !== "string" ||
      typeof input.startDate !== "string" ||
      typeof input.endDate !== "string" ||
      input.clientId === "ALL" ||
      (input.includeSla !== undefined && typeof input.includeSla !== "boolean")
    ) {
      return {
        success: false,
        error: "Selecione um cliente e um período válidos para gerar o copy.",
      };
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return {
        success: false,
        error: "GEMINI_API_KEY não está configurada no ambiente do servidor.",
      };
    }

    const reportResult = await getClientReportAction({
      clientId: input.clientId,
      startDate: input.startDate,
      endDate: input.endDate,
    });
    if (!reportResult.success || !reportResult.data) {
      return {
        success: false,
        error: reportResult.error || "Não foi possível carregar os dados do relatório.",
      };
    }

    const report = reportResult.data;
    if (!report.client || report.client.id !== input.clientId) {
      return {
        success: false,
        error: "Não foi possível identificar o cliente selecionado.",
      };
    }

    const manualEvidence = await readClientPeriodEvidence(
      report.client.id,
      input.startDate,
      input.endDate
    );
    const includeSla = input.includeSla !== false;
    const baseCopy = generateExecutiveCopy({
      companyName: report.client.company || "Cliente Corporativo",
      contactName: report.client.name || "Diretoria e TI",
      formattedRange: report.period.formattedRange,
      ...report.metrics,
      originBreakdown: report.originBreakdown,
      topScreens: report.topScreens,
      includeSla,
      preventive: report.preventiveSustainment,
    });

    const sections = await generateGeminiReportCopySections(apiKey, {
      companyName: report.client.company || "Cliente Corporativo",
      contactName: report.client.name || "Diretoria e TI",
      formattedRange: report.period.formattedRange,
      includeSla,
      metrics: report.metrics,
      originBreakdown: report.originBreakdown,
      topScreens: report.topScreens,
      preventive: {
        uptimePercentage: report.preventiveSustainment.uptimePercentage,
        hasTelemetry: report.preventiveSustainment.hasTelemetry,
        totalHealthchecks: report.preventiveSustainment.totalHealthchecks,
        successfulHealthchecks: report.preventiveSustainment.successfulHealthchecks,
        failedHealthchecks: report.preventiveSustainment.failedHealthchecks,
        avgResponseTimeMs: report.preventiveSustainment.avgResponseTimeMs,
        preventiveRoutinesCount:
          report.preventiveSustainment.preventiveRoutinesCount,
        checklistItems: report.preventiveSustainment.checklistItems.map((item) => ({
          category: item.category,
          title: item.title,
          isCompleted: item.isCompleted,
          evidenceNote: item.evidenceNote,
        })),
      },
      manualEvidence,
    });

    return {
      success: true,
      data: mergeGeminiReportCopy(baseCopy, sections),
    };
  } catch (error) {
    console.error("Erro ao gerar copy executivo com Gemini:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Falha ao gerar copy executivo com Gemini.",
    };
  }
}

export interface ClientPortalSustainmentSummary {
  referenceMonth: string;
  uptimePercentage: number | null;
  totalHealthchecks: number;
  successfulHealthchecks: number;
  avgResponseTimeMs: number | null;
  hasTelemetry: boolean;
  lastCheckedAt: Date | null;
  openCorrectiveIncidents: number;
  checklistCompletedCount: number;
  checklistTotalCount: number;
  completedRoutines: PreventiveChecklistReportItem[];
}

/**
 * Resumo operacional do mês vigente para o Portal do Cliente (/suporte/cliente).
 */
export async function getClientSustainmentPortalSummaryAction(
  clientId?: string
): Promise<ActionResult<ClientPortalSustainmentSummary>> {
  try {
    const session = await requireSession();
    const targetClientId =
      session.role === "CLIENTE" ? session.userId : clientId || session.userId;

    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const startStr = `${firstDay.getFullYear()}-${String(firstDay.getMonth() + 1).padStart(2, "0")}-01`;
    const endStr = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, "0")}-${String(lastDay.getDate()).padStart(2, "0")}`;

    const reportRes = await getClientReportAction({
      clientId: targetClientId,
      startDate: startStr,
      endDate: endStr,
    });

    if (!reportRes.success || !reportRes.data) {
      return {
        success: false,
        error: reportRes.error || "Falha ao carregar resumo de monitoramento.",
      };
    }

    const { preventiveSustainment, metrics } = reportRes.data;
    const latestCheck = await prisma.ticket.findFirst({
      where: {
        userId: targetClientId,
        eventType: { in: [IncidentEventType.HEALTHCHECK, IncidentEventType.PREVENTIVE_ROUTINE] },
        deletedAt: null,
      },
      orderBy: { lastOccurrenceAt: "desc" },
      select: { lastOccurrenceAt: true },
    });

    return {
      success: true,
      data: {
        referenceMonth: getCurrentReferenceMonth(now),
        uptimePercentage: preventiveSustainment.uptimePercentage,
        totalHealthchecks: preventiveSustainment.totalHealthchecks,
        successfulHealthchecks: preventiveSustainment.successfulHealthchecks,
        avgResponseTimeMs: preventiveSustainment.avgResponseTimeMs,
        hasTelemetry: preventiveSustainment.hasTelemetry,
        lastCheckedAt: latestCheck?.lastOccurrenceAt ?? null,
        openCorrectiveIncidents: metrics.openTickets + metrics.pendingTickets,
        checklistCompletedCount: preventiveSustainment.checklistCompletedCount,
        checklistTotalCount: preventiveSustainment.checklistTotalCount,
        completedRoutines: preventiveSustainment.checklistItems.filter((i) => i.isCompleted),
      },
    };
  } catch (error: any) {
    console.error("getClientSustainmentPortalSummaryAction error:", error);
    return {
      success: false,
      error: error.message || "Falha ao carregar status de monitoramento.",
    };
  }
}
