import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import * as reportActions from "@/lib/actions/report-actions";
import { ClientReportView } from "@/components/suporte/ClientReportView";
import { Role, TicketStatus, TicketType, IncidentOrigin, SustainmentCategory } from "@prisma/client";
import { SessionPayload } from "@/lib/auth/session";
import { ClientReportData } from "@/lib/actions/report-actions";

describe("components/suporte/ClientReportView", () => {
  const supportUser: SessionPayload = {
    userId: "sup_1",
    name: "Suporte Técnico",
    email: "suporte@lti.com",
    company: "LTI Sistemas",
    role: Role.SUPORTE,
  };

  const clients = [
    { id: "cli_1", name: "João", company: "Empresa Alpha", email: "joao@alpha.com" },
    { id: "cli_2", name: "Maria", company: "Beta Corp", email: "maria@beta.com" },
  ];

  const mockReportData: ClientReportData = {
    client: {
      id: "cli_1",
      name: "João",
      company: "Empresa Alpha",
      email: "joao@alpha.com",
      contractNumber: "CTR-99",
    },
    period: {
      startDate: "2026-09-01",
      endDate: "2026-09-30",
      formattedRange: "01/09/2026 até 30/09/2026",
    },
    metrics: {
      totalTickets: 2,
      closedTickets: 2,
      openTickets: 0,
      pendingTickets: 0,
      resolutionRate: 100,
      slaComplianceRate: 100,
      totalOccurrences: 6,
      avgOccurrencesPerTicket: 3,
    },
    originBreakdown: [
      { origin: IncidentOrigin.FRONT, label: "Frontend / Interface", count: 2, percentage: 100 },
    ],
    topScreens: [
      { screenName: "Checkout", count: 2, percentage: 100 },
    ],
    preventiveSustainment: {
      uptimePercentage: 99.95,
      totalHealthchecks: 120,
      successfulHealthchecks: 119,
      failedHealthchecks: 1,
      avgResponseTimeMs: 44,
      preventiveRoutinesCount: 2,
      hasTelemetry: true,
      checklistCompletedCount: 1,
      checklistTotalCount: 1,
      checklistItems: [
        {
          id: "chk_1",
          contractTitle: "Sustentação Alpha",
          referenceMonth: "2026-09",
          category: SustainmentCategory.BACKUP,
          title: "Validação de backups cPanel",
          isCompleted: true,
          completedAt: new Date("2026-09-15T10:00:00Z"),
          evidenceNote: "Backup validado com sucesso",
        },
      ],
    },
    executiveCopy: {
      headline: "Relatório Executivo Mensal de Sustentação & Telemetria — Empresa Alpha",
      greeting: "Prezados Gestores da Empresa Alpha (A/C João),",
      executiveSummary: "Durante o período, foram processados 2 chamados com 100% de SLA.",
      stabilityDiagnostic: "Alta estabilidade com resolução rápida.",
      telemetryInsights: "6 ocorrências interceptadas e deduplicadas.",
      actionPlan: "Manter rotinas preventivas de testes.",
      preventiveSustainment: "Disponibilidade apurada (Uptime): 99.95%",
      fullFormattedText: "Texto completo do relatório executivo",
    },
    tickets: [
      {
        id: "t_1",
        ticketNumber: 1,
        code: "LTI-BUG-000001-2026-09-01-10-00",
        title: "Botão com erro",
        screenName: "Checkout",
        type: TicketType.BUG,
        status: TicketStatus.FECHADO,
        origin: IncidentOrigin.FRONT,
        occurrenceCount: 6,
        createdAt: new Date("2026-09-01T10:00:00Z"),
        resolvedAt: new Date("2026-09-01T12:00:00Z"),
        slaDueAt: new Date("2026-09-01T16:00:00Z"),
        slaMet: true,
      },
    ],
  };

  it("should render KPIs, executive narrative and tickets table", () => {
    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={mockReportData}
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    expect(screen.getByText("Relatório de Atendimento & Telemetria")).toBeInTheDocument();
    expect(screen.getAllByText("100%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Empresa Alpha (João)")).toBeInTheDocument();
    expect(screen.getByText("Prezados Gestores da Empresa Alpha (A/C João),")).toBeInTheDocument();
    expect(screen.getByText("1. Síntese Executiva & Nível de Serviço (SLA)")).toBeInTheDocument();
    expect(screen.getByText("Botão com erro")).toBeInTheDocument();
    expect(screen.getByText("LTI-BUG-000001-2026-09-01-10-00")).toBeInTheDocument();
    expect(screen.getByText("No Prazo")).toBeInTheDocument();
  });

  it("should handle copy to clipboard", async () => {
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextSpy,
      },
    });

    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={mockReportData}
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    const copyBtn = screen.getByRole("button", { name: /Copiar Texto Executivo/i });
    fireEvent.click(copyBtn);

    expect(writeTextSpy).toHaveBeenCalledWith("Texto completo do relatório executivo");
  });

  it("should toggle SLA inclusion on and off", () => {
    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={mockReportData}
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    const slaCheckbox = screen.getByRole("checkbox", { name: /Exibir \/ Imprimir com SLA/i });
    expect(slaCheckbox).toBeChecked();
    expect(screen.getByText("Cumprimento SLA")).toBeInTheDocument();

    // Toggle off SLA
    fireEvent.click(slaCheckbox);
    expect(slaCheckbox).not.toBeChecked();
    expect(screen.queryByText("Cumprimento SLA")).not.toBeInTheDocument();
    expect(screen.queryByText("No Prazo")).not.toBeInTheDocument();
  });

  it("should handle period presets click", () => {
    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={mockReportData}
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    const lastMonthBtn = screen.getByRole("button", { name: "Mês Anterior" });
    fireEvent.click(lastMonthBtn);

    const past90Btn = screen.getByRole("button", { name: "Últimos 90 Dias" });
    fireEvent.click(past90Btn);
  });

  it("should render preventive sustainment block and zero-incident stability callout", () => {
    const zeroIncidentReport: ClientReportData = {
      ...mockReportData,
      metrics: {
        ...mockReportData.metrics,
        totalTickets: 0,
        closedTickets: 0,
      },
      tickets: [],
    };

    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={zeroIncidentReport}
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    expect(
      screen.getByText("Sustentação Preventiva, Disponibilidade e Segurança")
    ).toBeInTheDocument();
    expect(screen.getByText("Uptime 99.95%")).toBeInTheDocument();
    expect(screen.getByText("Validação de backups cPanel")).toBeInTheDocument();
    expect(screen.getByText(/Backup validado com sucesso/i)).toBeInTheDocument();
    expect(screen.getByText(/Sem chamados corretivos:/i)).toBeInTheDocument();
  });

  it("should show uptime as unavailable when a zero-ticket period has no telemetry", () => {
    const reportWithoutTelemetry: ClientReportData = {
      ...mockReportData,
      metrics: {
        ...mockReportData.metrics,
        totalTickets: 0,
        closedTickets: 0,
      },
      preventiveSustainment: {
        ...mockReportData.preventiveSustainment,
        uptimePercentage: null,
        totalHealthchecks: 0,
        successfulHealthchecks: 0,
        failedHealthchecks: 0,
        hasTelemetry: false,
      },
      executiveCopy: {
        ...mockReportData.executiveCopy,
        stabilityDiagnostic: "A disponibilidade não foi apurada.",
        preventiveSustainment: "Disponibilidade não apurada.",
      },
      tickets: [],
    };

    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={reportWithoutTelemetry}
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    expect(screen.getByText("Uptime sem dados")).toBeInTheDocument();
    expect(screen.getAllByText("Sem dados").length).toBeGreaterThan(0);
    expect(screen.getByText(/Sem dados de telemetria:/i)).toBeInTheDocument();
    expect(screen.queryByText(/Operação Estável \(99,9%\+\):/i)).not.toBeInTheDocument();
  });

  it("should generate and display Gemini copy for a selected client and period", async () => {
    const generatedCopy = {
      ...mockReportData.executiveCopy,
      executiveSummary: "Copy executivo revisado com Gemini.",
      fullFormattedText: "Relatório executivo revisado com Gemini.",
    };
    vi.spyOn(reportActions, "generateGeminiExecutiveCopyAction").mockResolvedValue({
      success: true,
      data: generatedCopy,
    });

    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={mockReportData}
        initialClientId="cli_1"
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Gerar copy com Gemini" }));

    expect(await screen.findByText("Copy executivo revisado com Gemini.")).toBeInTheDocument();
    expect(
      screen.getByText("Copy gerado com Gemini usando as métricas e as evidências manuais deste período.")
    ).toBeInTheDocument();
    expect(reportActions.generateGeminiExecutiveCopyAction).toHaveBeenCalledWith({
      clientId: "cli_1",
      startDate: "2026-09-01",
      endDate: "2026-09-30",
      includeSla: true,
    });
  });

  it("should keep the report and show an explicit error when Gemini fails", async () => {
    vi.spyOn(reportActions, "generateGeminiExecutiveCopyAction").mockResolvedValue({
      success: false,
      error: "Não foi encontrado coleta_dados.MD",
    });

    render(
      <ClientReportView
        user={supportUser}
        clients={clients}
        initialReportData={mockReportData}
        initialClientId="cli_1"
        initialStartDate="2026-09-01"
        initialEndDate="2026-09-30"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Gerar copy com Gemini" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi encontrado coleta_dados.MD"
    );
    expect(screen.getByText(mockReportData.executiveCopy.executiveSummary)).toBeInTheDocument();
  });
});
