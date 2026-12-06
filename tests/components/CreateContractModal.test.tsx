import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContractStatus } from "@prisma/client";
import {
  createContractAction,
  updateContractAction,
} from "@/lib/actions/commercial-actions";
import { CreateContractModal } from "@/components/suporte/CreateContractModal";

vi.mock("@/lib/actions/commercial-actions", () => ({
  createContractAction: vi.fn(),
  updateContractAction: vi.fn(),
}));

describe("components/suporte/CreateContractModal", () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderModal = (
    initialData?: Parameters<typeof CreateContractModal>[0]["initialData"]
  ) =>
    render(
      <CreateContractModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
        initialData={initialData}
      />
    );

  it("does not render when closed", () => {
    const { container } = render(
      <CreateContractModal
        isOpen={false}
        onClose={onClose}
        onSuccess={onSuccess}
        userId="client_1"
        clientName="APOSCHESF"
      />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("validates the monthly value before creating a contract", async () => {
    renderModal();
    fireEvent.change(screen.getByPlaceholderText("480,00"), {
      target: { value: "invalid" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Criar Contrato" }).closest("form")!);

    expect(await screen.findByText("Informe um valor mensal válido.")).toBeInTheDocument();
    expect(createContractAction).not.toHaveBeenCalled();
  });

  it("creates a contract with parsed currency and calls success callbacks", async () => {
    vi.mocked(createContractAction).mockResolvedValue({
      success: true,
      data: { id: "contract_1" },
    });
    renderModal();
    fireEvent.change(screen.getByPlaceholderText("480,00"), {
      target: { value: "625,50" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Criar Contrato" }).closest("form")!);

    await waitFor(() => {
      expect(createContractAction).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "client_1",
          title: "Sustentação Mensal & Telemetria",
          monthlyValue: 625.5,
          billingDay: 10,
          status: ContractStatus.ATIVO,
        })
      );
      expect(onSuccess).toHaveBeenCalledOnce();
      expect(onClose).toHaveBeenCalledOnce();
    });
  });

  it("updates an existing contract and reports action errors", async () => {
    vi.mocked(updateContractAction).mockResolvedValue({
      success: false,
      error: "Contrato bloqueado",
    });
    renderModal({
      id: "contract_1",
      title: "Sustentação Atual",
      monthlyValue: 500,
      billingDay: 12,
      startDate: new Date("2026-01-01T00:00:00Z"),
      status: ContractStatus.ATIVO,
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Salvar Alterações" }).closest("form")!
    );

    expect(await screen.findByText("Contrato bloqueado")).toBeInTheDocument();
    expect(updateContractAction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "contract_1",
        title: "Sustentação Atual",
        monthlyValue: 500,
      })
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
