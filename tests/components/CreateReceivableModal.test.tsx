import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentMethod, ReceivableStatus } from "@prisma/client";
import { createReceivableAction } from "@/lib/actions/commercial-actions";
import { CreateReceivableModal } from "@/components/suporte/CreateReceivableModal";

vi.mock("@/lib/actions/commercial-actions", () => ({
  createReceivableAction: vi.fn(),
}));

describe("components/suporte/CreateReceivableModal", () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const contracts = [
    { id: "contract_1", title: "Sustentação Mensal", monthlyValue: 480 },
    { id: "contract_2", title: "Auditoria Técnica", monthlyValue: 950 },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates the default description and amount when selecting a contract", () => {
    render(
      <CreateReceivableModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
        contracts={contracts}
      />
    );
    fireEvent.change(screen.getAllByRole("combobox")[0], {
      target: { value: "contract_2" },
    });

    expect(
      screen.getByDisplayValue("Mensalidade de Sustentação — Auditoria Técnica")
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("480,00")).toHaveValue("950");
  });

  it("rejects a non-positive amount before calling the action", async () => {
    render(
      <CreateReceivableModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
        contracts={contracts}
      />
    );
    fireEvent.change(screen.getByPlaceholderText("480,00"), {
      target: { value: "0" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Criar Recebível" }).closest("form")!);

    expect(await screen.findByText("Informe um valor de cobrança válido.")).toBeInTheDocument();
    expect(createReceivableAction).not.toHaveBeenCalled();
  });

  it("creates a receivable with the selected contract and payment details", async () => {
    vi.mocked(createReceivableAction).mockResolvedValue({
      success: true,
      data: { id: "receivable_1" },
    });
    render(
      <CreateReceivableModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
        contracts={contracts}
      />
    );
    fireEvent.change(screen.getByPlaceholderText("480,00"), {
      target: { value: "725,25" },
    });
    fireEvent.change(screen.getAllByRole("combobox")[1], {
      target: { value: PaymentMethod.BOLETO },
    });
    fireEvent.change(screen.getAllByRole("combobox")[2], {
      target: { value: ReceivableStatus.PAGO },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Criar Recebível" }).closest("form")!);

    await waitFor(() => {
      expect(createReceivableAction).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "client_1",
          contractId: "contract_1",
          amount: 725.25,
          paymentMethod: PaymentMethod.BOLETO,
          status: ReceivableStatus.PAGO,
        })
      );
      expect(onSuccess).toHaveBeenCalledOnce();
      expect(onClose).toHaveBeenCalledOnce();
    });
  });

  it("displays action errors and leaves the modal open", async () => {
    vi.mocked(createReceivableAction).mockResolvedValue({
      success: false,
      error: "Competência já cadastrada",
    });
    render(
      <CreateReceivableModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
        contracts={[]}
      />
    );
    fireEvent.submit(screen.getByRole("button", { name: "Criar Recebível" }).closest("form")!);

    expect(await screen.findByText("Competência já cadastrada")).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
