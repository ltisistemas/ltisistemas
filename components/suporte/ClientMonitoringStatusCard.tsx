import Link from "next/link";
import { ShieldCheck, Activity, CheckCircle2, ArrowRight, AlertTriangle } from "lucide-react";
import { ClientPortalSustainmentSummary } from "@/lib/actions/report-actions";
import { SUSTAINMENT_CATEGORY_LABELS } from "@/lib/utils/sustainment-template";

interface ClientMonitoringStatusCardProps {
  summary: ClientPortalSustainmentSummary;
}

export function ClientMonitoringStatusCard({
  summary,
}: ClientMonitoringStatusCardProps) {
  const isStable =
    summary.openCorrectiveIncidents === 0 && summary.uptimePercentage >= 99;

  return (
    <section
      aria-label="Status de Monitoramento e Sustentação Preventiva"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6"
    >
      <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl border ${
                isStable
                  ? "bg-emerald-50 text-emerald-600 border-emerald-200"
                  : "bg-amber-50 text-amber-600 border-amber-200"
              }`}
            >
              {isStable ? (
                <ShieldCheck className="w-6 h-6" />
              ) : (
                <AlertTriangle className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    isStable
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isStable ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                    }`}
                  />
                  {isStable
                    ? "Monitoramento Ativo / Operação Estável"
                    : "Monitoramento Ativo / Atenção Operacional"}
                </span>
                <span className="text-xs text-gray-400 font-mono">
                  Competência {summary.referenceMonth}
                </span>
              </div>
              <p className="text-xs text-gray-600 mt-1.5">
                Acompanhamento contínuo de disponibilidade, integridade do ambiente de produção e rotinas preventivas contratadas.
              </p>
            </div>
          </div>

          <Link
            href="/suporte/relatorios"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-gray-800 text-white text-xs font-semibold shadow-xs transition-colors self-start md:self-center whitespace-nowrap"
          >
            <span>Relatório Executivo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-100">
            <span className="text-[11px] font-medium text-gray-500 block">
              Disponibilidade do Mês (Uptime)
            </span>
            <span className="text-2xl font-bold text-emerald-700">
              {summary.uptimePercentage.toFixed(2)}%
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
            <span className="text-[11px] font-medium text-gray-500 flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-blue-600" />
              <span>Verificações Automáticas</span>
            </span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold text-gray-900">
                {summary.totalHealthchecks}
              </span>
              {summary.avgResponseTimeMs !== null && (
                <span className="text-xs text-gray-500">
                  ({summary.avgResponseTimeMs} ms méd.)
                </span>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
            <span className="text-[11px] font-medium text-gray-500 block">
              Rotinas Preventivas Concluídas
            </span>
            <span className="text-2xl font-bold text-blue-700">
              {summary.checklistCompletedCount}/{summary.checklistTotalCount}
            </span>
          </div>
        </div>

        {summary.completedRoutines.length > 0 && (
          <div className="pt-3 border-t border-gray-100">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">
              Últimas Rotinas Preventivas Concluídas
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {summary.completedRoutines.slice(0, 4).map((routine) => (
                <div
                  key={routine.id}
                  className="flex items-start gap-2 p-2.5 rounded-lg bg-gray-50 border border-gray-200/80 text-xs"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold text-gray-900 block truncate">
                      [{SUSTAINMENT_CATEGORY_LABELS[routine.category] || routine.category}]{" "}
                      {routine.title}
                    </span>
                    {routine.evidenceNote && (
                      <span className="text-[11px] text-gray-500 block truncate">
                        {routine.evidenceNote}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
