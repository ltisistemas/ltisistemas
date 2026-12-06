import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getClientCommercialOverviewAction,
  getPortfolioSummaryAction,
  createContractAction,
  updateContractAction,
  deleteContractAction,
  createReceivableAction,
  updateReceivableStatusAction,
  deleteReceivableAction,
  generateMonthlyReceivableFromContractAction,
  generateAllMissingReceivablesForContractAction,
  createProposalAction,
  updateProposalStatusAction,
  deleteProposalAction,
  getSustainmentChecklistAction,
  applySustainmentTemplateAction,
  createSustainmentChecklistItemAction,
  toggleSustainmentChecklistItemAction,
  updateSustainmentChecklistEvidenceAction,
  deleteSustainmentChecklistItemAction,
} from "@/lib/actions/commercial-actions";
import { getCurrentReferenceMonth } from "@/lib/utils/sustainment-template";
import { prisma } from "@/lib/db/prisma";
import { Role, ContractStatus, ReceivableStatus, ProposalStatus, SustainmentCategory } from "@prisma/client";
import * as sessionModule from "@/lib/auth/session";

describe("lib/actions/commercial-actions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const supportSession = {
    userId: "sup_1",
    name: "Suporte Admin",
    email: "suporte@ltisistemas.com",
    company: "LTI Sistemas",
    role: Role.SUPORTE,
  };

  const clientSession = {
    userId: "cli_aposchesf",
    name: "Gestor Aposchesf",
    email: "gestor@aposchesf.com.br",
    company: "Aposchesf",
    role: Role.CLIENTE,
  };

  describe("Security authorization barrier", () => {
    it("should reject commercial overview access if user role is CLIENTE and attempts to access another client", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(clientSession);

      const res = await getClientCommercialOverviewAction("cli_other_tenant");
      expect(res.success).toBe(false);
      expect(res.error).toContain("Acesso negado");
    });

    it("should allow commercial overview access if user role is CLIENTE accessing their own account", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(clientSession);
      vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
        id: "cli_aposchesf",
        name: "Gestor Aposchesf",
        company: "Aposchesf",
        email: "gestor@aposchesf.com.br",
        contractNumber: "CTR-01",
        systemUrl: null,
        status: "ATIVO",
        createdAt: new Date(),
      } as any);
      vi.spyOn(prisma.clientContract, "findMany").mockResolvedValue([]);
      vi.spyOn(prisma.clientReceivable, "findMany").mockResolvedValue([]);
      vi.spyOn(prisma.clientProposal, "findMany").mockResolvedValue([]);

      const res = await getClientCommercialOverviewAction("cli_aposchesf");
      expect(res.success).toBe(true);
      expect(res.data?.client.name).toBe("Gestor Aposchesf");
    });

    it("should reject contract creation if user role is CLIENTE", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(clientSession);

      const res = await createContractAction({
        userId: "cli_aposchesf",
        title: "Contrato Suporte",
        monthlyValue: 480,
        billingDay: 10,
      });

      expect(res.success).toBe(false);
      expect(res.error).toContain("Acesso negado");
    });
  });

  describe("getClientCommercialOverviewAction", () => {
    it("should calculate active MRR and receivables summary correctly", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
        id: "cli_aposchesf",
        name: "Gestor Aposchesf",
        company: "Aposchesf",
        email: "gestor@aposchesf.com.br",
        contractNumber: "CTR-APOSCHESF-01",
      } as any);

      // 1 active contract of R$ 480/month and 1 cancelled contract of R$ 200/month
      vi.spyOn(prisma.clientContract, "findMany").mockResolvedValue([
        {
          id: "cont_1",
          userId: "cli_aposchesf",
          contractNumber: "CTR-APOSCHESF-01",
          title: "Sustentação Mensal e Telemetria",
          monthlyValue: 480,
          billingDay: 10,
          startDate: new Date("2026-01-01"),
          endDate: null,
          status: ContractStatus.ATIVO,
          notes: "Contrato mensal padrão",
          createdAt: new Date(),
          updatedAt: new Date(),
        } as any,
        {
          id: "cont_2",
          userId: "cli_aposchesf",
          contractNumber: "CTR-OLD",
          title: "Serviço Avulso Encerrado",
          monthlyValue: 200,
          billingDay: 5,
          startDate: new Date("2025-01-01"),
          endDate: new Date("2025-12-31"),
          status: ContractStatus.CANCELADO,
          notes: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as any,
      ]);

      // Receivables: 1 paid (R$ 480), 1 future pending (R$ 480), 1 past overdue (R$ 200)
      vi.spyOn(prisma.clientReceivable, "findMany").mockResolvedValue([
        {
          id: "rec_1",
          userId: "cli_aposchesf",
          contractId: "cont_1",
          description: "Mensalidade 2026-08",
          competence: "2026-08",
          amount: 480,
          dueDate: new Date("2026-08-10"),
          paidDate: new Date("2026-08-09"),
          paymentMethod: "PIX",
          status: ReceivableStatus.PAGO,
          notes: null,
          createdAt: new Date(),
          contract: { title: "Sustentação Mensal e Telemetria" },
        } as any,
        {
          id: "rec_2",
          userId: "cli_aposchesf",
          contractId: "cont_1",
          description: "Mensalidade 2026-10",
          competence: "2026-10",
          amount: 480,
          dueDate: new Date(Date.now() + 86400000 * 10), // 10 days in future -> PENDENTE
          paidDate: null,
          paymentMethod: "PIX",
          status: ReceivableStatus.PENDENTE,
          notes: null,
          createdAt: new Date(),
          contract: { title: "Sustentação Mensal e Telemetria" },
        } as any,
        {
          id: "rec_3",
          userId: "cli_aposchesf",
          contractId: "cont_1",
          description: "Mensalidade 2026-07 Atrasada",
          competence: "2026-07",
          amount: 200,
          dueDate: new Date("2026-07-10"), // in past -> ATRASADO
          paidDate: null,
          paymentMethod: "BOLETO",
          status: ReceivableStatus.PENDENTE,
          notes: null,
          createdAt: new Date(),
          contract: { title: "Sustentação Mensal e Telemetria" },
        } as any,
      ]);

      vi.spyOn(prisma.clientProposal, "findMany").mockResolvedValue([
        {
          id: "prop_1",
          userId: "cli_aposchesf",
          proposalNumber: "PROP-2026-042",
          title: "Módulo de Relatórios Avançados",
          scopeDescription: "Desenvolvimento do módulo de telemetria customizado",
          oneOffValue: 2500,
          monthlyValue: 150,
          sentDate: new Date("2026-09-01"),
          validUntil: new Date("2026-10-01"),
          status: ProposalStatus.ENVIADA,
          documentUrl: "https://docs.lti.com/prop-042.pdf",
          notes: "Aguardando reunião de diretoria",
          createdAt: new Date(),
        } as any,
      ]);

      const res = await getClientCommercialOverviewAction("cli_aposchesf");

      expect(res.success).toBe(true);
      expect(res.data?.client.company).toBe("Aposchesf");
      expect(res.data?.summary.activeMrr).toBe(480); // Only the ATIVO contract counted
      expect(res.data?.summary.totalPaid).toBe(480);
      expect(res.data?.summary.totalPending).toBe(480);
      expect(res.data?.summary.totalOverdue).toBe(200);
      expect(res.data?.summary.proposalsCount).toBe(1);
      expect(res.data?.summary.activeProposalsCount).toBe(1);
    });
  });

  describe("Contracts CRUD & Receivables Generation", () => {
    it("should validate and create a new contract", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      const createSpy = vi.spyOn(prisma.clientContract, "create").mockResolvedValue({
        id: "cont_new_123",
      } as any);

      const res = await createContractAction({
        userId: "cli_aposchesf",
        contractNumber: "CTR-480-2026",
        title: "Sustentação Aposchesf",
        monthlyValue: 480,
        billingDay: 10,
      });

      expect(res.success).toBe(true);
      expect(res.data?.id).toBe("cont_new_123");
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: "cli_aposchesf",
            monthlyValue: 480,
            billingDay: 10,
            status: "ATIVO",
          }),
        })
      );
    });

    it("should generate a monthly receivable from an active contract", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      vi.spyOn(prisma.clientContract, "findUnique").mockResolvedValue({
        id: "cont_1",
        userId: "cli_aposchesf",
        title: "Sustentação Aposchesf",
        monthlyValue: 480,
        billingDay: 10,
      } as any);

      const createRecSpy = vi.spyOn(prisma.clientReceivable, "create").mockResolvedValue({
        id: "rec_new_456",
      } as any);

      const res = await generateMonthlyReceivableFromContractAction({
        contractId: "cont_1",
        competence: "2026-10",
      });

      expect(res.success).toBe(true);
      expect(res.data?.id).toBe("rec_new_456");
      expect(createRecSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: "cli_aposchesf",
            contractId: "cont_1",
            amount: 480,
            competence: "2026-10",
            status: "PENDENTE",
          }),
        })
      );
    });

    it("should generate a monthly receivable with smart auto-detection of next month when current month exists/is paid", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      const now = new Date();
      const currentMonthComp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const nextDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const expectedNextComp = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;

      // Contract has the current month already generated as PAGO
      vi.spyOn(prisma.clientContract, "findUnique").mockResolvedValue({
        id: "cont_1",
        userId: "cli_aposchesf",
        title: "Sustentação Aposchesf",
        monthlyValue: 480,
        billingDay: 15,
        receivables: [
          { competence: currentMonthComp, status: ReceivableStatus.PAGO },
        ],
      } as any);

      vi.spyOn(prisma.clientReceivable, "findFirst").mockResolvedValue(null);

      const createRecSpy = vi.spyOn(prisma.clientReceivable, "create").mockResolvedValue({
        id: "rec_next_789",
        competence: expectedNextComp,
        amount: 480,
      } as any);

      // Omit competence to trigger smart detection
      const res = await generateMonthlyReceivableFromContractAction({
        contractId: "cont_1",
      });

      expect(res.success).toBe(true);
      expect(res.data?.competence).toBe(expectedNextComp);
      expect(createRecSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: "cli_aposchesf",
            contractId: "cont_1",
            amount: 480,
            competence: expectedNextComp,
            status: "PENDENTE",
          }),
        })
      );
    });

    it("should generate all missing receivables for a contract respecting due dates", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      // Contract from 2026-09-01 to 2027-08-31 (12 months), with 2 already generated (2026-09, 2026-10)
      vi.spyOn(prisma.clientContract, "findUnique").mockResolvedValue({
        id: "cont_1",
        userId: "cli_aposchesf",
        title: "Sustentação Aposchesf Anual",
        monthlyValue: 480,
        billingDay: 10,
        startDate: new Date("2026-09-01"),
        endDate: new Date("2027-08-31"),
        receivables: [
          { competence: "2026-09" },
          { competence: "2026-10" },
        ],
      } as any);

      const createRecSpy = vi.spyOn(prisma.clientReceivable, "create").mockResolvedValue({
        id: "rec_batch_1",
      } as any);

      const res = await generateAllMissingReceivablesForContractAction({
        contractId: "cont_1",
      });

      expect(res.success).toBe(true);
      expect(res.data?.count).toBe(10); // 12 - 2 = 10 missing
      expect(res.data?.generatedCompetences).toEqual([
        "2026-11",
        "2026-12",
        "2027-01",
        "2027-02",
        "2027-03",
        "2027-04",
        "2027-05",
        "2027-06",
        "2027-07",
        "2027-08",
      ]);
      expect(createRecSpy).toHaveBeenCalledTimes(10);
    });

    it("should return count 0 when all contract invoices are already generated", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      vi.spyOn(prisma.clientContract, "findUnique").mockResolvedValue({
        id: "cont_1",
        userId: "cli_aposchesf",
        title: "Sustentação Aposchesf",
        monthlyValue: 480,
        billingDay: 10,
        startDate: new Date("2026-09-01"),
        endDate: new Date("2026-10-31"),
        receivables: [
          { competence: "2026-09" },
          { competence: "2026-10" },
        ],
      } as any);

      const createRecSpy = vi.spyOn(prisma.clientReceivable, "create");

      const res = await generateAllMissingReceivablesForContractAction({
        contractId: "cont_1",
      });

      expect(res.success).toBe(true);
      expect(res.data?.count).toBe(0);
      expect(res.data?.generatedCompetences).toEqual([]);
      expect(createRecSpy).not.toHaveBeenCalled();
    });

    it("should update receivable status to PAGO and register paidDate", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      const updateSpy = vi.spyOn(prisma.clientReceivable, "update").mockResolvedValue({
        id: "rec_1",
      } as any);

      const res = await updateReceivableStatusAction({
        id: "rec_1",
        status: ReceivableStatus.PAGO,
        paidDate: "2026-09-10",
        paymentMethod: "PIX",
      });

      expect(res.success).toBe(true);
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "rec_1" },
          data: expect.objectContaining({
            status: "PAGO",
            paymentMethod: "PIX",
          }),
        })
      );
    });
  });

  describe("Proposals Pipeline", () => {
    it("should create and transition proposal status to APROVADA", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      const createPropSpy = vi.spyOn(prisma.clientProposal, "create").mockResolvedValue({
        id: "prop_99",
      } as any);

      const createRes = await createProposalAction({
        userId: "cli_aposchesf",
        proposalNumber: "PROP-099",
        title: "Novo Portal",
        scopeDescription: "Redesign completo do portal web",
        oneOffValue: 5000,
        monthlyValue: 480,
      });

      expect(createRes.success).toBe(true);

      const updatePropSpy = vi.spyOn(prisma.clientProposal, "update").mockResolvedValue({
        id: "prop_99",
      } as any);

      const updateRes = await updateProposalStatusAction({
        id: "prop_99",
        status: ProposalStatus.APROVADA,
        notes: "Aprovado pelo comitê diretivo",
      });

      expect(updateRes.success).toBe(true);
      expect(updatePropSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "prop_99" },
          data: expect.objectContaining({
            status: "APROVADA",
            notes: "Aprovado pelo comitê diretivo",
          }),
        })
      );
    });
  });

  describe("Sustainment Checklist Management", () => {
    it("should reject CLIENTE from mutating sustainment checklist items", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(clientSession);

      const res1 = await applySustainmentTemplateAction({
        contractId: "ctr_1",
        referenceMonth: "2026-12",
      });
      expect(res1.success).toBe(false);
      expect(res1.error).toContain("Acesso negado");

      const res2 = await toggleSustainmentChecklistItemAction({
        id: "chk_1",
        isCompleted: true,
      });
      expect(res2.success).toBe(false);

      const res3 = await createSustainmentChecklistItemAction({
        contractId: "ctr_1",
        referenceMonth: "2026-12",
        category: SustainmentCategory.UPTIME,
        title: "Nova rotina",
      });
      expect(res3.success).toBe(false);

      const res4 = await updateSustainmentChecklistEvidenceAction({
        id: "chk_1",
        evidenceNote: "Nota",
      });
      expect(res4.success).toBe(false);

      const res5 = await deleteSustainmentChecklistItemAction("chk_1");
      expect(res5.success).toBe(false);
    });

    it("should allow CLIENTE to read only own checklist and block other clients", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(clientSession);

      const denied = await getSustainmentChecklistAction({
        clientId: "other_client",
        referenceMonth: "2026-12",
      });
      expect(denied.success).toBe(false);

      vi.spyOn(prisma.sustainmentChecklistItem, "findMany").mockResolvedValue([
        {
          id: "chk_1",
          contractId: "ctr_1",
          contract: { title: "Sustentação" },
          referenceMonth: "2026-12",
          category: SustainmentCategory.UPTIME,
          title: "Uptime",
          isCompleted: true,
          completedAt: new Date("2026-12-05T10:00:00Z"),
          evidenceNote: "99.98%",
          createdAt: new Date(),
          updatedAt: new Date(),
        } as any,
      ]);

      const own = await getSustainmentChecklistAction({
        clientId: "cli_aposchesf",
        referenceMonth: "2026-12",
      });
      expect(own.success).toBe(true);
      expect(own.data?.length).toBe(1);
      expect(own.data?.[0].evidenceNote).toBe("99.98%");
    });

    it("should apply monthly Laravel/Angular template idempotently", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      vi.spyOn(prisma.clientContract, "findUnique").mockResolvedValue({
        id: "ctr_1",
        title: "Contrato APOSCHESF",
      } as any);

      vi.spyOn(prisma.sustainmentChecklistItem, "findMany")
        .mockResolvedValueOnce([
          {
            title: "Monitoramento contínuo de disponibilidade (API Laravel 8 & Frontend Angular 13)",
          } as any,
        ])
        .mockResolvedValueOnce(
          Array.from({ length: 6 }, (_, idx) => ({
            id: `chk_${idx}`,
            contractId: "ctr_1",
            referenceMonth: "2026-12",
            category: SustainmentCategory.UPTIME,
            title: `Rotina ${idx}`,
            isCompleted: false,
            completedAt: null,
            evidenceNote: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          })) as any
        );

      const createSpy = vi
        .spyOn(prisma.sustainmentChecklistItem, "create")
        .mockResolvedValue({ id: "chk_new" } as any);

      const res = await applySustainmentTemplateAction({
        contractId: "ctr_1",
        referenceMonth: "2026-12",
      });

      expect(res.success).toBe(true);
      expect(res.data?.createdCount).toBe(5);
      expect(res.data?.skippedCount).toBe(1);
      expect(createSpy).toHaveBeenCalledTimes(5);
    });

    it("should validate referenceMonth and create/toggle/update/delete checklist items", async () => {
      vi.spyOn(sessionModule, "requireSession").mockResolvedValue(supportSession);

      const invalidRes = await applySustainmentTemplateAction({
        contractId: "ctr_1",
        referenceMonth: "12-2026",
      });
      expect(invalidRes.success).toBe(false);

      vi.spyOn(prisma.sustainmentChecklistItem, "create").mockResolvedValue({ id: "chk_custom" } as any);
      const createRes = await createSustainmentChecklistItemAction({
        contractId: "ctr_1",
        referenceMonth: "2026-12",
        category: SustainmentCategory.SECURITY,
        title: "Revisão de firewall cPanel",
      });
      expect(createRes.success).toBe(true);

      const updateSpy = vi.spyOn(prisma.sustainmentChecklistItem, "update").mockResolvedValue({
        id: "chk_custom",
        contractId: "ctr_1",
        referenceMonth: "2026-12",
        category: SustainmentCategory.SECURITY,
        title: "Revisão de firewall cPanel",
        isCompleted: true,
        completedAt: new Date(),
        evidenceNote: "0 vulnerabilidades",
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const toggleRes = await toggleSustainmentChecklistItemAction({
        id: "chk_custom",
        isCompleted: true,
        evidenceNote: "0 vulnerabilidades",
      });
      expect(toggleRes.success).toBe(true);
      expect(toggleRes.data?.isCompleted).toBe(true);
      expect(updateSpy).toHaveBeenCalled();

      const evRes = await updateSustainmentChecklistEvidenceAction({
        id: "chk_custom",
        evidenceNote: "Atualizado após composer audit",
      });
      expect(evRes.success).toBe(true);

      vi.spyOn(prisma.sustainmentChecklistItem, "delete").mockResolvedValue({ id: "chk_custom" } as any);
      const delRes = await deleteSustainmentChecklistItemAction("chk_custom");
      expect(delRes.success).toBe(true);
      expect(getCurrentReferenceMonth(new Date("2026-12-05T12:00:00Z"))).toBe("2026-12");
    });
  });
});
