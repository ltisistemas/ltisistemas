import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ClientMonitoringStatusCard } from "@/components/suporte/ClientMonitoringStatusCard";
import { SustainmentCategory } from "@prisma/client";

describe("components/suporte/ClientMonitoringStatusCard", () => {
  it("should render active monitoring stable state with uptime and routines", () => {
    render(
      <ClientMonitoringStatusCard
        summary={{
          referenceMonth: "2026-12",
          uptimePercentage: 99.98,
          totalHealthchecks: 120,
          successfulHealthchecks: 120,
          avgResponseTimeMs: 39,
          hasTelemetry: true,
          lastCheckedAt: new Date("2026-12-05T12:00:00Z"),
          openCorrectiveIncidents: 0,
          checklistCompletedCount: 5,
          checklistTotalCount: 6,
          completedRoutines: [
            {
              id: "r1",
              contractTitle: "APOSCHESF",
              referenceMonth: "2026-12",
              category: SustainmentCategory.BACKUP,
              title: "Validação de backups cPanel",
              isCompleted: true,
              completedAt: new Date("2026-12-05T03:00:00Z"),
              evidenceNote: "Snapshot validado sem erros",
            },
          ],
        }}
      />
    );

    expect(screen.getByText("Monitoramento Ativo / Operação Estável")).toBeInTheDocument();
    expect(screen.getByText("99.98%")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("(39 ms méd.)")).toBeInTheDocument();
    expect(screen.getByText("5/6")).toBeInTheDocument();
    expect(screen.getByText(/Validação de backups cPanel/i)).toBeInTheDocument();
    expect(screen.getByText("Snapshot validado sem erros")).toBeInTheDocument();
  });

  it("should render attention state when open corrective incidents exist", () => {
    render(
      <ClientMonitoringStatusCard
        summary={{
          referenceMonth: "2026-12",
          uptimePercentage: 98.5,
          totalHealthchecks: 20,
          successfulHealthchecks: 19,
          avgResponseTimeMs: null,
          hasTelemetry: true,
          lastCheckedAt: null,
          openCorrectiveIncidents: 1,
          checklistCompletedCount: 0,
          checklistTotalCount: 0,
          completedRoutines: [],
        }}
      />
    );

    expect(screen.getByText("Monitoramento Ativo / Atenção Operacional")).toBeInTheDocument();
    expect(screen.getByText("98.50%")).toBeInTheDocument();
  });

  it("should not label uptime below 99.9% as stable", () => {
    render(
      <ClientMonitoringStatusCard
        summary={{
          referenceMonth: "2026-12",
          uptimePercentage: 99.5,
          totalHealthchecks: 200,
          successfulHealthchecks: 199,
          avgResponseTimeMs: null,
          hasTelemetry: true,
          lastCheckedAt: null,
          openCorrectiveIncidents: 0,
          checklistCompletedCount: 0,
          checklistTotalCount: 0,
          completedRoutines: [],
        }}
      />
    );

    expect(screen.getByText("Monitoramento Ativo / Atenção Operacional")).toBeInTheDocument();
  });

  it("should show unavailable status instead of stable uptime when no telemetry exists", () => {
    render(
      <ClientMonitoringStatusCard
        summary={{
          referenceMonth: "2026-12",
          uptimePercentage: null,
          totalHealthchecks: 0,
          successfulHealthchecks: 0,
          avgResponseTimeMs: null,
          hasTelemetry: false,
          lastCheckedAt: null,
          openCorrectiveIncidents: 0,
          checklistCompletedCount: 0,
          checklistTotalCount: 0,
          completedRoutines: [],
        }}
      />
    );

    expect(screen.getByText("Sem dados de monitoramento")).toBeInTheDocument();
    expect(screen.getByText("Sem dados")).toBeInTheDocument();
    expect(screen.queryByText("Monitoramento Ativo / Operação Estável")).not.toBeInTheDocument();
  });
});
