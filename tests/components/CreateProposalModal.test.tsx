import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProposalStatus } from "@prisma/client";
import { createProposalAction } from "@/lib/actions/commercial-actions";
import { CreateProposalModal } from "@/components/suporte/CreateProposalModal";

vi.mock("@/lib/actions/commercial-actions", () => ({
  createProposalAction: vi.fn(),
}));

describe("components/suporte/CreateProposalModal", () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a title and scope before creating a proposal", async () => {
    render(
      <CreateProposalModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
      />
    );
    fireEvent.submit(screen.getByRole("button", { name: "Criar Proposta" }).closest("form")!);

    expect(
      await screen.findByText("Número da proposta, título e descrição do escopo são obrigatórios.")
    ).toBeInTheDocument();
    expect(createProposalAction).not.toHaveBeenCalled();
  });

  it("submits parsed amounts and selected status", async () => {
    vi.mocked(createProposalAction).mockResolvedValue({
      success: true,
      data: { id: "proposal_1" },
    });
    render(
      <CreateProposalModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
      />
    );
    fireEvent.change(
      screen.getByPlaceholderText("Ex: Desenvolvimento de Módulo de Faturamento & Sustentação"),
      { target: { value: "  Sustentação  " } }
    );
    fireEvent.change(
      screen.getByPlaceholderText("Descreva as entregas técnicas, arquitetura proposta, cronograma estimado e garantias..."),
      { target: { value: "  Monitoramento preventivo  " } }
    );
    fireEvent.change(screen.getByPlaceholderText("2.500,00"), {
      target: { value: "1500,75" },
    });
    fireEvent.change(screen.getByPlaceholderText("480,00"), {
      target: { value: "625,50" },
    });
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: ProposalStatus.EM_NEGOCIACAO },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Criar Proposta" }).closest("form")!);

    await waitFor(() => {
      expect(createProposalAction).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "client_1",
          title: "Sustentação",
          scopeDescription: "Monitoramento preventivo",
          oneOffValue: 1500.75,
          monthlyValue: 625.5,
          status: ProposalStatus.EM_NEGOCIACAO,
        })
      );
      expect(onSuccess).toHaveBeenCalledOnce();
      expect(onClose).toHaveBeenCalledOnce();
    });
  });

  it("shows a server action failure without closing", async () => {
    vi.mocked(createProposalAction).mockResolvedValue({
      success: false,
      error: "Proposta duplicada",
    });
    render(
      <CreateProposalModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
      />
    );
    fireEvent.change(
      screen.getByPlaceholderText("Ex: Desenvolvimento de Módulo de Faturamento & Sustentação"),
      { target: { value: "Sustentação" } }
    );
    fireEvent.change(
      screen.getByPlaceholderText("Descreva as entregas técnicas, arquitetura proposta, cronograma estimado e garantias..."),
      { target: { value: "Escopo" } }
    );
    fireEvent.submit(screen.getByRole("button", { name: "Criar Proposta" }).closest("form")!);

    expect(await screen.findByText("Proposta duplicada")).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
