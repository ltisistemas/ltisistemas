import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NfseStatus } from "@prisma/client";
import { NfseStatusBadge } from "@/components/suporte/NfseStatusBadge";

describe("components/suporte/NfseStatusBadge", () => {
  it.each([
    [NfseStatus.AUTORIZADA, "NFS-e Autorizada"],
    [NfseStatus.PROCESSANDO, "Transmitindo..."],
    [NfseStatus.REJEITADA, "NFS-e Rejeitada"],
    [NfseStatus.CANCELADA, "NFS-e Cancelada"],
    [NfseStatus.SUBSTITUIDA, "NFS-e Substituída"],
    [NfseStatus.RASCUNHO, "Rascunho"],
  ])("renders the %s status label", (status, label) => {
    render(<NfseStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("shows the invoice number and forwards clicks", () => {
    const onClick = vi.fn();
    render(
      <NfseStatusBadge
        status={NfseStatus.AUTORIZADA}
        numeroNfse="2026-001"
        className="custom-badge"
        onClick={onClick}
      />
    );

    const badge = screen.getByText("NFS-e Nº 2026-001");
    expect(badge).toHaveClass("custom-badge", "cursor-pointer");
    fireEvent.click(badge);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
