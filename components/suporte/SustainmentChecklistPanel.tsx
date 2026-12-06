"use client";

import { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Save,
  Calendar,
  FileText,
} from "lucide-react";
import { ContractStatus, SustainmentCategory } from "@prisma/client";
import {
  SustainmentChecklistItemData,
  getSustainmentChecklistAction,
  applySustainmentTemplateAction,
  createSustainmentChecklistItemAction,
  toggleSustainmentChecklistItemAction,
  updateSustainmentChecklistEvidenceAction,
  deleteSustainmentChecklistItemAction,
} from "@/lib/actions/commercial-actions";
import {
  SUSTAINMENT_CATEGORY_LABELS,
  getCurrentReferenceMonth,
} from "@/lib/utils/sustainment-template";

interface ContractOption {
  id: string;
  title: string;
  status: ContractStatus;
}

interface SustainmentChecklistPanelProps {
  clientId: string;
  contracts: ContractOption[];
  isSupport: boolean;
  onNotify: (notification: { type: "success" | "error" | "info"; message: string }) => void;
}

const CATEGORY_BADGE_CLASSES: Record<SustainmentCategory, string> = {
  UPTIME: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SECURITY: "bg-indigo-50 text-indigo-700 border-indigo-200",
  BACKUP: "bg-blue-50 text-blue-700 border-blue-200",
  DATABASE: "bg-amber-50 text-amber-800 border-amber-200",
  INFRASTRUCTURE: "bg-slate-100 text-slate-700 border-slate-200",
};

export function SustainmentChecklistPanel({
  clientId,
  contracts,
  isSupport,
  onNotify,
}: SustainmentChecklistPanelProps) {
  const defaultContractId =
    contracts.find((c) => c.status === ContractStatus.ATIVO)?.id ||
    contracts[0]?.id ||
    "";

  const [selectedContractId, setSelectedContractId] = useState<string>(defaultContractId);
  const effectiveContractId = selectedContractId || defaultContractId;
  const [referenceMonth, setReferenceMonth] = useState<string>(() =>
    getCurrentReferenceMonth()
  );
  const [items, setItems] = useState<SustainmentChecklistItemData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [applyingTemplate, setApplyingTemplate] = useState<boolean>(false);
  const [evidenceDrafts, setEvidenceDrafts] = useState<Record<string, string>>({});
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<SustainmentCategory>(
    SustainmentCategory.UPTIME
  );

  const applyChecklistItems = useCallback((data: SustainmentChecklistItemData[]) => {
    setItems(data);
    const drafts: Record<string, string> = {};
    data.forEach((item) => {
      drafts[item.id] = item.evidenceNote || "";
    });
    setEvidenceDrafts(drafts);
  }, []);

  const fetchChecklist = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    try {
      const res = await getSustainmentChecklistAction({
        clientId,
        contractId: effectiveContractId || undefined,
        referenceMonth,
      });
      if (res.success && res.data) {
        applyChecklistItems(res.data);
      } else if (!res.success) {
        onNotify({
          type: "error",
          message: res.error || "Erro ao carregar checklist preventivo.",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [clientId, effectiveContractId, referenceMonth, onNotify, applyChecklistItems]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    getSustainmentChecklistAction({
      clientId,
      contractId: effectiveContractId || undefined,
      referenceMonth,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          applyChecklistItems(res.data);
        } else if (!res.success) {
          onNotify({
            type: "error",
            message: res.error || "Erro ao carregar checklist preventivo.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId, effectiveContractId, referenceMonth, onNotify, applyChecklistItems]);

  const handleApplyTemplate = async () => {
    if (!effectiveContractId) {
      onNotify({
        type: "error",
        message: "Cadastre ou selecione um contrato antes de aplicar o template mensal.",
      });
      return;
    }
    setApplyingTemplate(true);
    try {
      const res = await applySustainmentTemplateAction({
        contractId: effectiveContractId,
        referenceMonth,
      });
      if (res.success && res.data) {
        onNotify({
          type: "success",
          message:
            res.data.createdCount > 0
              ? `Template Laravel/Angular aplicado: ${res.data.createdCount} rotina(s) adicionada(s).`
              : "Todas as 6 rotinas padrão já estavam aplicadas para este mês.",
        });
        await fetchChecklist();
      } else {
        onNotify({
          type: "error",
          message: res.error || "Falha ao aplicar template mensal.",
        });
      }
    } finally {
      setApplyingTemplate(false);
    }
  };

  const handleToggleItem = async (item: SustainmentChecklistItemData) => {
    if (!isSupport) return;
    setBusyId(item.id);
    try {
      const res = await toggleSustainmentChecklistItemAction({
        id: item.id,
        isCompleted: !item.isCompleted,
        evidenceNote: evidenceDrafts[item.id],
      });
      if (res.success) {
        await fetchChecklist();
      } else {
        onNotify({
          type: "error",
          message: res.error || "Falha ao atualizar status da rotina.",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEvidence = async (itemId: string) => {
    if (!isSupport) return;
    setBusyId(itemId);
    try {
      const res = await updateSustainmentChecklistEvidenceAction({
        id: itemId,
        evidenceNote: evidenceDrafts[itemId] || "",
      });
      if (res.success) {
        onNotify({ type: "success", message: "Evidência técnica salva com sucesso." });
        await fetchChecklist();
      } else {
        onNotify({
          type: "error",
          message: res.error || "Erro ao salvar evidência.",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCustomItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupport || !effectiveContractId || !newTitle.trim()) return;
    setBusyId("new");
    try {
      const res = await createSustainmentChecklistItemAction({
        contractId: effectiveContractId,
        referenceMonth,
        category: newCategory,
        title: newTitle.trim(),
      });
      if (res.success) {
        setNewTitle("");
        onNotify({ type: "success", message: "Rotina preventiva adicionada." });
        await fetchChecklist();
      } else {
        onNotify({
          type: "error",
          message: res.error || "Falha ao adicionar rotina.",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!isSupport) return;
    setBusyId(id);
    try {
      const res = await deleteSustainmentChecklistItemAction(id);
      if (res.success) {
        onNotify({ type: "info", message: "Item removido do checklist." });
        await fetchChecklist();
      } else {
        onNotify({
          type: "error",
          message: res.error || "Erro ao remover rotina.",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const completedCount = items.filter((i) => i.isCompleted).length;
  const totalCount = items.length;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <span>Sustentação Preventiva & Evidências Contratuais</span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Checklist mensal de observabilidade, segurança, backups e rotinas de produção para comprovação executiva.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-gray-400" />
              <select
                aria-label="Contrato de Sustentação"
                value={effectiveContractId}
                onChange={(e) => setSelectedContractId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {contracts.length === 0 ? (
                  <option value="">Nenhum contrato cadastrado</option>
                ) : (
                  contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-gray-400" />
              <input
                type="month"
                aria-label="Mês de Referência"
                value={referenceMonth}
                onChange={(e) => setReferenceMonth(e.target.value)}
                className="px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {isSupport && (
              <button
                type="button"
                onClick={handleApplyTemplate}
                disabled={applyingTemplate || !effectiveContractId}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {applyingTemplate
                    ? "Aplicando..."
                    : "Aplicar Template Mensal (Laravel/Angular)"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-5 pt-4 border-t border-gray-100">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-gray-700">
              Progresso do Mês ({referenceMonth})
            </span>
            <span className="font-bold text-emerald-700">
              {completedCount}/{totalCount} rotinas concluídas ({completionPct}%)
            </span>
          </div>
          <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Checklist Items */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-4">
        {loading ? (
          <p className="text-xs text-gray-500 text-center py-6">
            Carregando rotinas preventivas...
          </p>
        ) : items.length === 0 ? (
          <div className="text-center py-8 space-y-2">
            <ShieldCheck className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-sm font-semibold text-gray-700">
              Nenhuma rotina preventiva registrada para {referenceMonth}.
            </p>
            {isSupport && effectiveContractId && (
              <p className="text-xs text-gray-500">
                Clique em <strong>Aplicar Template Mensal (Laravel/Angular)</strong> para preencher as 6 rotinas padrão.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className={`p-4 rounded-xl border transition-colors ${
                  item.isCompleted
                    ? "bg-emerald-50/40 border-emerald-200"
                    : "bg-gray-50/50 border-gray-200"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1">
                    <button
                      type="button"
                      onClick={() => handleToggleItem(item)}
                      disabled={!isSupport || busyId === item.id}
                      aria-label={`Marcar rotina ${item.title}`}
                      className="mt-0.5 text-emerald-600 disabled:opacity-60"
                    >
                      {item.isCompleted ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Circle className="w-5 h-5 text-gray-400 hover:text-emerald-600" />
                      )}
                    </button>

                    <div className="flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            CATEGORY_BADGE_CLASSES[item.category]
                          }`}
                        >
                          {SUSTAINMENT_CATEGORY_LABELS[item.category]}
                        </span>
                        {item.isCompleted && item.completedAt && (
                          <span className="text-[11px] text-emerald-700 font-medium">
                            Concluída em{" "}
                            {new Date(item.completedAt).toLocaleDateString("pt-BR")}
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-xs font-semibold ${
                          item.isCompleted ? "text-gray-900" : "text-gray-800"
                        }`}
                      >
                        {item.title}
                      </p>

                      {isSupport ? (
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            placeholder="Nota de evidência (ex: composer audit 0 CVEs, backup validado 03:00)"
                            value={evidenceDrafts[item.id] ?? ""}
                            onChange={(e) =>
                              setEvidenceDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEvidence(item.id)}
                            disabled={busyId === item.id}
                            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Salvar Evidência</span>
                          </button>
                        </div>
                      ) : (
                        item.evidenceNote && (
                          <p className="text-xs text-gray-600 bg-white/80 px-3 py-1.5 rounded-lg border border-gray-200">
                            <span className="font-semibold">Evidência:</span>{" "}
                            {item.evidenceNote}
                          </p>
                        )
                      )}
                    </div>
                  </div>

                  {isSupport && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      disabled={busyId === item.id}
                      aria-label={`Excluir rotina ${item.title}`}
                      className="self-end sm:self-start p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {isSupport && effectiveContractId && (
          <form
            onSubmit={handleCreateCustomItem}
            className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row gap-2"
          >
            <select
              aria-label="Categoria da nova rotina"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as SustainmentCategory)}
              className="px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs font-medium text-gray-700"
            >
              {Object.entries(SUSTAINMENT_CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Adicionar rotina preventiva customizada..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-gray-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={!newTitle.trim() || busyId === "new"}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-gray-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Rotina</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
