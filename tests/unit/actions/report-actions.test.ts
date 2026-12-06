import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  generateGeminiExecutiveCopyAction,
  getClientReportAction,
  getClientSustainmentPortalSummaryAction,
} from "@/lib/actions/report-actions";
import { generateExecutiveCopy } from "@/lib/utils/report-copy";
import { prisma } from "@/lib/db/prisma";
import {
  Role,
  TicketStatus,
  IncidentOrigin,
  IncidentEventType,
  SustainmentCategory,
  UserStatus,
} from "@prisma/client";
import * as sessionModule from "@/lib/auth/session";
import * as evidenceModule from "@/lib/services/manual-report-evidence";
import * as geminiCopyModule from "@/lib/services/gemini-report-copy";

describe("lib/actions/report-actions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("generateExecutiveCopy", () => {
    it("should avoid claiming uptime when there are no tickets or healthchecks", () => {
      const copy = generateExecutiveCopy({
        companyName: "Acme Corp",
        contactName: "João Silva",
        formattedRange: "01/09/2026 até 30/09/2026",
        totalTickets: 0,
        closedTickets: 0,
        openTickets: 0,
        pendingTickets: 0,
        resolutionRate: 100,
        slaComplianceRate: 100,
        totalOccurrences: 0,
        originBreakdown: [],
        topScreens: [],
      });

      expect(copy.headline).toContain("Acme Corp");
      expect(copy.greeting).toContain("Prezados Gestores da Acme Corp");
      expect(copy.executiveSummary).toContain("disponibilidade não apurada");
      expect(copy.stabilityDiagnostic).toContain("não comprova a disponibilidade");
      expect(copy.telemetryInsights).toContain("Não foram registradas verificações automáticas");
      expect(copy.actionPlan).toContain("manutenção das rotinas preventivas");
      expect(copy.stabilityDiagnostic).not.toContain("99,9%+");
      expect(copy.preventiveSustainment).toContain("Disponibilidade não apurada");
      expect(copy.preventiveSustainment).not.toContain("100.00%");
      expect(copy.fullFormattedText).toContain("Sustentação Preventiva, Disponibilidade e Segurança");
      expect(copy.fullFormattedText).toContain("Total de Chamados Processados: 0");
    });

    it("should list completed checklist items and evidence in preventive block", () => {
      const copy = generateExecutiveCopy({
        companyName: "APOSCHESF",
        contactName: "Diretoria",
        formattedRange: "01/12/2026 até 31/12/2026",
        totalTickets: 0,
        closedTickets: 0,
        openTickets: 0,
        pendingTickets: 0,
        resolutionRate: 100,
        slaComplianceRate: 100,
        totalOccurrences: 0,
        originBreakdown: [],
        topScreens: [],
        preventive: {
          uptimePercentage: 100,
          totalHealthchecks: 120,
          successfulHealthchecks: 120,
          failedHealthchecks: 0,
          avgResponseTimeMs: 42,
          preventiveRoutinesCount: 4,
          hasTelemetry: true,
          checklistItems: [
            {
              category: "BACKUP",
              title: "Validação de backups cPanel",
              isCompleted: true,
              evidenceNote: "Snapshot 03:00 validado",
            },
          ],
        },
      });

      expect(copy.telemetryInsights).toContain("120 verificações automáticas");
      expect(copy.telemetryInsights).toContain("42 ms");
      expect(copy.preventiveSustainment).toContain("1/1 rotinas concluídas");
      expect(copy.preventiveSustainment).toContain("Snapshot 03:00 validado");
      expect(copy.fullFormattedText).toContain("Validação de backups cPanel");
    });

    it("should generate detailed diagnostics when tickets and occurrences exist", () => {
      const copy = generateExecutiveCopy({
        companyName: "Beta Tecnologia",
        contactName: "Maria Oliveira",
        formattedRange: "01/08/2026 até 31/08/2026",
        totalTickets: 10,
        closedTickets: 9,
        openTickets: 1,
        pendingTickets: 0,
        resolutionRate: 90,
        slaComplianceRate: 100,
        totalOccurrences: 35,
        originBreakdown: [
          { origin: IncidentOrigin.BACK, label: "Backend / Serviços", count: 7, percentage: 70 },
          { origin: IncidentOrigin.FRONT, label: "Frontend / Interface", count: 3, percentage: 30 },
        ],
        topScreens: [
          { screenName: "Checkout", count: 5, percentage: 50 },
          { screenName: "Login", count: 2, percentage: 20 },
        ],
      });

      expect(copy.greeting).toContain("Beta Tecnologia");
      expect(copy.executiveSummary).toContain("10 chamados");
      expect(copy.executiveSummary).toContain("90.0%");
      expect(copy.executiveSummary).toContain("100.0%");
      expect(copy.telemetryInsights).toContain("35 ocorrências brutas");
      expect(copy.telemetryInsights).toContain("Checkout");
      expect(copy.fullFormattedText).toContain("Backend / Serviços: 7 (70.0%)");
    });
  });

  describe("getClientReportAction", () => {
    it("should reject Gemini copy generation for non-support users", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "cli_1",
        name: "Cliente",
        email: "cliente@example.com",
        company: "Cliente",
        role: Role.CLIENTE,
      });
      const evidenceSpy = vi.spyOn(evidenceModule, "readClientPeriodEvidence");

      const res = await generateGeminiExecutiveCopyAction({
        clientId: "cli_1",
        startDate: "2026-11-11",
        endDate: "2026-12-10",
      });

      expect(res.success).toBe(false);
      expect(res.error).toContain("exclusiva da equipe de suporte");
      expect(evidenceSpy).not.toHaveBeenCalled();
    });

    it("should report a missing server-side Gemini key without loading evidence", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "sup_1",
        name: "Suporte",
        email: "sup@lti.com",
        company: "LTI Sistemas",
        role: Role.SUPORTE,
      });
      const evidenceSpy = vi.spyOn(evidenceModule, "readClientPeriodEvidence");
      const previousApiKey = process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      try {
        const res = await generateGeminiExecutiveCopyAction({
          clientId: "cli_aposchesf",
          startDate: "2026-11-11",
          endDate: "2026-12-10",
        });

        expect(res.success).toBe(false);
        expect(res.error).toContain("GEMINI_API_KEY não está configurada");
        expect(evidenceSpy).not.toHaveBeenCalled();
      } finally {
        if (previousApiKey !== undefined) {
          process.env.GEMINI_API_KEY = previousApiKey;
        }
      }
    });

    it("should combine the selected report metrics with only its manual evidence", async () => {
      const now = new Date();
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "sup_1",
        name: "Suporte",
        email: "sup@lti.com",
        company: "LTI Sistemas",
        role: Role.SUPORTE,
      });
      vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
        id: "cli_aposchesf",
        name: "Gestor APOSCHESF",
        email: "ti@aposchesf.org.br",
        company: "APOSCHESF",
        contractNumber: null,
        systemUrl: null,
        status: UserStatus.ATIVO,
        role: Role.CLIENTE,
        passwordHash: "test-hash",
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      vi.spyOn(prisma.ticket, "findMany").mockResolvedValue([]);
      vi.spyOn(prisma.sustainmentChecklistItem, "findMany").mockResolvedValue([]);

      const evidenceSpy = vi
        .spyOn(evidenceModule, "readClientPeriodEvidence")
        .mockResolvedValue("Certificados AutoSSL válidos até fevereiro de 2027.");
      const geminiSpy = vi
        .spyOn(geminiCopyModule, "generateGeminiReportCopySections")
        .mockResolvedValue({
          executiveSummary: "Copy mensal baseado nas evidências informadas.",
          stabilityDiagnostic: "Não há telemetria para apurar disponibilidade.",
          telemetryInsights: "A coleta informa validade dos certificados SSL.",
          actionPlan: "Recomenda-se manter a renovação automática.",
          preventiveSustainment: "Evidências manuais consideradas para este período.",
        });
      const previousApiKey = process.env.GEMINI_API_KEY;
      process.env.GEMINI_API_KEY = "test-api-key";

      try {
        const res = await generateGeminiExecutiveCopyAction({
          clientId: "cli_aposchesf",
          startDate: "2026-11-11",
          endDate: "2026-12-10",
          includeSla: true,
        });

        expect(res.success).toBe(true);
        expect(res.data?.executiveSummary).toBe(
          "Copy mensal baseado nas evidências informadas."
        );
        expect(res.data?.fullFormattedText).toContain(
          "- Total de Chamados Processados: 0"
        );
        expect(evidenceSpy).toHaveBeenCalledWith(
          "cli_aposchesf",
          "2026-11-11",
          "2026-12-10"
        );
        expect(geminiSpy).toHaveBeenCalledWith(
          "test-api-key",
          expect.objectContaining({
            companyName: "APOSCHESF",
            manualEvidence: "Certificados AutoSSL válidos até fevereiro de 2027.",
          })
        );
      } finally {
        if (previousApiKey === undefined) {
          delete process.env.GEMINI_API_KEY;
        } else {
          process.env.GEMINI_API_KEY = previousApiKey;
        }
      }
    });

    it("should return error if dates are invalid", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "sup_1",
        name: "Suporte",
        email: "sup@lti.com",
        company: "LTI Sistemas",
        role: Role.SUPORTE,
      });

      const res = await getClientReportAction({
        startDate: "invalid-date",
        endDate: "not-a-date",
      });

      expect(res.success).toBe(false);
      expect(res.error).toContain("Datas inválidas");
    });

    it("should enforce client isolation when session role is CLIENTE", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "cli_100",
        name: "Cliente VIP",
        email: "vip@cliente.com",
        company: "Cliente VIP S.A.",
        role: Role.CLIENTE,
      });

      const findUniqueSpy = vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
        id: "cli_100",
        name: "Cliente VIP",
        email: "vip@cliente.com",
        company: "Cliente VIP S.A.",
        contractNumber: "CTR-2026-001",
      } as any);

      const findManySpy = vi.spyOn(prisma.ticket, "findMany").mockResolvedValue([]);
      vi.spyOn(prisma.sustainmentChecklistItem, "findMany").mockResolvedValue([]);

      const res = await getClientReportAction({
        clientId: "other_user_id_which_should_be_ignored",
        startDate: "2026-09-01",
        endDate: "2026-09-30",
      });

      expect(res.success).toBe(true);
      // findMany must be called with userId = cli_100 (ignoring other_user_id_which_should_be_ignored)
      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: "cli_100",
          }),
        })
      );
      expect(res.data?.client?.company).toBe("Cliente VIP S.A.");
      expect(res.data?.metrics.totalTickets).toBe(0);
      expect(res.data?.metrics.resolutionRate).toBe(100);
    });

    it("should correctly compute SLA, occurrences, and breakdown for tickets", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "sup_1",
        name: "Suporte",
        email: "sup@lti.com",
        company: "LTI Sistemas",
        role: Role.SUPORTE,
      });

      vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
        id: "cli_200",
        name: "Carlos Gerente",
        email: "carlos@varejo.com",
        company: "Varejo Total",
        contractNumber: "CTR-55",
      } as any);

      const baseDate = new Date("2026-09-10T10:00:00Z");
      const slaOnTime = new Date("2026-09-10T16:00:00Z");
      const slaLate = new Date("2026-09-10T12:00:00Z");
      const resolvedAt = new Date("2026-09-10T14:00:00Z");

      vi.spyOn(prisma.ticket, "findMany").mockResolvedValue([
        {
          id: "t_1",
          ticketNumber: 101,
          title: "Erro no Carrinho",
          screenName: "Carrinho",
          status: TicketStatus.FECHADO,
          origin: IncidentOrigin.FRONT,
          occurrenceCount: 5,
          slaDueAt: slaOnTime, // 16:00 > 14:00 -> SLA MET
          createdAt: baseDate,
          updatedAt: resolvedAt,
          user: { id: "cli_200", name: "Carlos", company: "Varejo Total", email: "carlos@varejo.com" },
        } as any,
        {
          id: "t_2",
          ticketNumber: 102,
          title: "Falha de Webhook",
          screenName: "WebhookService",
          status: TicketStatus.FECHADO,
          origin: IncidentOrigin.BACK,
          occurrenceCount: 2,
          slaDueAt: slaLate, // 12:00 < 14:00 -> SLA MISSED
          createdAt: baseDate,
          updatedAt: resolvedAt,
          user: { id: "cli_200", name: "Carlos", company: "Varejo Total", email: "carlos@varejo.com" },
        } as any,
        {
          id: "t_3",
          ticketNumber: 103,
          title: "Lentidão Servidor",
          screenName: "Dashboard",
          status: TicketStatus.ABERTO,
          origin: IncidentOrigin.INFRA,
          occurrenceCount: 1,
          slaDueAt: new Date(Date.now() + 86400000), // future -> SLA MET
          createdAt: baseDate,
          updatedAt: baseDate,
          user: { id: "cli_200", name: "Carlos", company: "Varejo Total", email: "carlos@varejo.com" },
        } as any,
      ]);

      vi.spyOn(prisma.sustainmentChecklistItem, "findMany").mockResolvedValue([]);

      const res = await getClientReportAction({
        clientId: "cli_200",
        startDate: "2026-09-01",
        endDate: "2026-09-30",
      });

      expect(res.success).toBe(true);
      expect(res.data?.metrics.totalTickets).toBe(3);
      expect(res.data?.metrics.closedTickets).toBe(2);
      expect(res.data?.metrics.openTickets).toBe(1);
      expect(res.data?.metrics.totalOccurrences).toBe(8); // 5 + 2 + 1
      expect(res.data?.metrics.resolutionRate).toBeCloseTo(66.66, 1);
      // SLA met: t_1 (met), t_2 (missed), t_3 (future -> met) = 2/3 = 66.66%
      expect(res.data?.metrics.slaComplianceRate).toBeCloseTo(66.66, 1);

      expect(res.data?.originBreakdown.length).toBe(3);
      expect(res.data?.topScreens.length).toBe(3);
      expect(res.data?.executiveCopy.fullFormattedText).toContain("Varejo Total");
    });

    it("should isolate HEALTHCHECK pings from corrective tickets and aggregate checklist", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "sup_1",
        name: "Suporte",
        email: "sup@lti.com",
        company: "LTI Sistemas",
        role: Role.SUPORTE,
      });

      vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
        id: "cli_aposchesf",
        name: "Gestor APOSCHESF",
        email: "ti@aposchesf.org.br",
        company: "APOSCHESF",
        contractNumber: "CTR-APOS-01",
      } as any);

      vi.spyOn(prisma.ticket, "findMany").mockResolvedValue([
        {
          id: "hc_1",
          ticketNumber: 500,
          title: "Monitoramento Preventivo",
          screenName: "Monitoramento Preventivo",
          eventType: IncidentEventType.HEALTHCHECK,
          status: TicketStatus.FECHADO,
          origin: IncidentOrigin.INFRA,
          occurrenceCount: 2,
          slaDueAt: new Date("2026-12-05T06:00:00Z"),
          createdAt: new Date("2026-12-05T06:00:00Z"),
          updatedAt: new Date("2026-12-05T06:00:00Z"),
          occurrences: [
            { id: "o1", isHealthy: true, responseTimeMs: 40, payload: null },
            { id: "o2", isHealthy: true, responseTimeMs: 60, payload: null },
          ],
          user: { id: "cli_aposchesf", name: "Gestor", company: "APOSCHESF", email: "ti@aposchesf.org.br" },
        } as any,
      ]);

      vi.spyOn(prisma.sustainmentChecklistItem, "findMany").mockResolvedValue([
        {
          id: "chk_1",
          contract: { title: "Sustentação APOSCHESF" },
          referenceMonth: "2026-12",
          category: SustainmentCategory.BACKUP,
          title: "Validação de backups cPanel",
          isCompleted: true,
          completedAt: new Date("2026-12-05T10:00:00Z"),
          evidenceNote: "Backup íntegro",
        } as any,
      ]);

      const res = await getClientReportAction({
        clientId: "cli_aposchesf",
        startDate: "2026-12-01",
        endDate: "2026-12-31",
      });

      expect(res.success).toBe(true);
      expect(res.data?.metrics.totalTickets).toBe(0);
      expect(res.data?.preventiveSustainment.uptimePercentage).toBe(100);
      expect(res.data?.preventiveSustainment.totalHealthchecks).toBe(2);
      expect(res.data?.preventiveSustainment.avgResponseTimeMs).toBe(50);
      expect(res.data?.preventiveSustainment.checklistCompletedCount).toBe(1);
      expect(res.data?.executiveCopy.stabilityDiagnostic).toContain("100.00% de disponibilidade em 2 verificações");
    });
  });

  describe("getClientSustainmentPortalSummaryAction", () => {
    it("should return active monitoring summary for CLIENTE portal", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue({
        userId: "cli_aposchesf",
        name: "Gestor",
        email: "ti@aposchesf.org.br",
        company: "APOSCHESF",
        role: Role.CLIENTE,
      });

      vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
        id: "cli_aposchesf",
        name: "Gestor",
        email: "ti@aposchesf.org.br",
        company: "APOSCHESF",
        contractNumber: "CTR-1",
      } as any);
      vi.spyOn(prisma.ticket, "findMany").mockResolvedValue([]);
      vi.spyOn(prisma.sustainmentChecklistItem, "findMany").mockResolvedValue([]);
      vi.spyOn(prisma.ticket, "findFirst").mockResolvedValue({
        lastOccurrenceAt: new Date("2026-12-05T12:00:00Z"),
      } as any);

      const res = await getClientSustainmentPortalSummaryAction();
      expect(res.success).toBe(true);
      expect(res.data?.uptimePercentage).toBeNull();
      expect(res.data?.hasTelemetry).toBe(false);
      expect(res.data?.openCorrectiveIncidents).toBe(0);
      expect(res.data?.lastCheckedAt).toBeInstanceOf(Date);
    });
  });
});
