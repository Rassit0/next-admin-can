/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { PermissionsProvider } from "@/shared/providers/PermissionsProvider";
import {
  REGULARIZE_MEMBERSHIP_CHARGES_PERMISSION,
  TriggerLateFeesButton,
} from "./TriggerLateFeesButton";
import {
  executeMassRegularizationAction,
  MassRegularizationResult,
  previewMassRegularizationAction,
} from "../actions/trigger-late-fees";

const mockRefresh = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));

jest.mock("../actions/trigger-late-fees", () => ({
  previewMassRegularizationAction: jest.fn(),
  executeMassRegularizationAction: jest.fn(),
}));

jest.mock("@heroui/react", () => {
  type MockButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
    onPress?: () => void;
    isDisabled?: boolean;
    isPending?: boolean;
    variant?: string;
    size?: string;
  };
  const Button = ({
    children,
    onPress,
    isDisabled,
    isPending,
    variant: _variant,
    size: _size,
    ...rest
  }: MockButtonProps) => {
    void _variant;
    void _size;
    return (
      <button
        type="button"
        onClick={onPress}
        disabled={Boolean(isDisabled || isPending)}
        {...rest}
      >
        {children}
      </button>
    );
  };

  type ChildrenProps = { children?: React.ReactNode };
  const ModalRoot = ({ children }: ChildrenProps) => <>{children}</>;
  const ModalBackdrop = ({
    isOpen,
    children,
  }: {
    isOpen?: boolean;
    children?: React.ReactNode;
  }) => (isOpen ? <div data-testid="modal-backdrop">{children}</div> : null);
  const ModalContainer = ({ children }: ChildrenProps) => <div>{children}</div>;
  const ModalDialog = ({ children }: ChildrenProps) => (
    <div role="dialog">{children}</div>
  );
  const ModalCloseTrigger = () => null;
  const ModalHeader = ({ children }: ChildrenProps) => <div>{children}</div>;
  const ModalHeading = ({ children }: ChildrenProps) => <h2>{children}</h2>;
  const ModalBody = ({ children }: ChildrenProps) => <div>{children}</div>;
  const ModalFooter = ({ children }: ChildrenProps) => <div>{children}</div>;

  const Modal = Object.assign(ModalRoot, {
    Backdrop: ModalBackdrop,
    Container: ModalContainer,
    Dialog: ModalDialog,
    CloseTrigger: ModalCloseTrigger,
    Header: ModalHeader,
    Heading: ModalHeading,
    Body: ModalBody,
    Footer: ModalFooter,
  });

  return { Button, Modal };
}, { virtual: true });

const previewMockResponse: MassRegularizationResult = {
  mode: "PREVIEW",
  evaluatedAt: "2026-05-10T23:59:59.999Z",
  completed: true,
  membershipRegularization: {
    evaluatedMemberships: 12,
    pendingChargesDetected: 3,
    chargesToGenerate: 3,
    chargesGenerated: 0,
    skippedCount: 9,
    skippedReasons: [{ reason: "Cargos del período ya generados", count: 9 }],
    totalAmount: 450,
    items: [
      {
        membershipId: "mem-1",
        type: "RECURRING_FEE",
        description: "Cuota Abril - Sub-18",
        dueDate: "2026-04-01T12:00:00.000Z",
        amount: 150,
        billingYear: 2026,
        billingMonth: 4,
        billingCycle: null,
        membershipStatus: "ACTIVE",
      },
    ],
  },
  lateFeeRegularization: {
    evaluatedCharges: 5,
    lateFeesDetected: 2,
    lateFeesToRegularize: 2,
    lateFeesRegularized: 0,
    createdCount: 0,
    updatedCount: 0,
    skippedCount: 3,
    skippedReasons: [{ reason: "Mora ya generada y actualizada", count: 3 }],
    totalAmount: 120,
    items: [
      {
        baseChargeId: "chg-1",
        membershipId: "mem-1",
        description: "Cuota Marzo - Sub-18",
        dueDate: "2026-03-01T12:00:00.000Z",
        action: "CREATE",
        amount: 70,
        deltaAmount: 70,
        penaltyDays: 7,
        source: "EXISTING_CHARGE",
      },
    ],
  },
  warnings: [],
  errors: [],
};

const executionMockResponse: MassRegularizationResult = {
  mode: "EXECUTION",
  evaluatedAt: "2026-05-10T23:59:59.999Z",
  completed: true,
  membershipRegularization: {
    evaluatedMemberships: 12,
    pendingChargesDetected: 3,
    chargesToGenerate: 3,
    chargesGenerated: 2,
    skippedCount: 10,
    skippedReasons: [
      {
        reason: "Omitido por ejecución concurrente (otro proceso ya generó el cargo)",
        count: 1,
      },
    ],
    totalAmount: 300,
    items: [
      {
        membershipId: "mem-1",
        type: "RECURRING_FEE",
        description: "Cuota Abril - Sub-18",
        dueDate: "2026-04-01T12:00:00.000Z",
        amount: 150,
        billingYear: 2026,
        billingMonth: 4,
        billingCycle: null,
        membershipStatus: "ACTIVE",
      },
    ],
  },
  lateFeeRegularization: {
    evaluatedCharges: 6,
    lateFeesDetected: 2,
    lateFeesToRegularize: 2,
    lateFeesRegularized: 2,
    createdCount: 1,
    updatedCount: 1,
    skippedCount: 4,
    skippedReasons: [{ reason: "Mora ya generada y actualizada", count: 4 }],
    totalAmount: 95,
    items: [],
  },
  warnings: ["Membresía mem-2: se detectaron 1 cargos pendientes y ya existía."],
  errors: [],
};

describe("TriggerLateFeesButton — Regularizar membresías y mora", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("4. Usuario autorizado con REGULARIZE_MEMBERSHIP_CHARGES visualiza el botón", () => {
    render(
      <PermissionsProvider
        permissions={[REGULARIZE_MEMBERSHIP_CHARGES_PERMISSION]}
      >
        <TriggerLateFeesButton />
      </PermissionsProvider>,
    );

    const btn = screen.getByTestId("regularize-memberships-button");
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveTextContent("Regularizar membresías y mora");
  });

  it("5. Usuario sin permiso REGULARIZE_MEMBERSHIP_CHARGES (incluso con CREATE_MEMBERSHIP_CHARGES) NO visualiza el botón", () => {
    render(
      <PermissionsProvider
        permissions={["CREATE_MEMBERSHIP_CHARGES", "READ_MEMBERSHIP_CHARGES"]}
      >
        <TriggerLateFeesButton />
      </PermissionsProvider>,
    );

    expect(
      screen.queryByTestId("regularize-memberships-button"),
    ).not.toBeInTheDocument();
  });

  it("6 y 7. Previsualización distingue membresías vs mora y la ejecución refleja exactamente la respuesta real del backend", async () => {
    (previewMassRegularizationAction as jest.Mock).mockResolvedValue({
      error: false,
      data: previewMockResponse,
      message: "Previsualización lista",
    });
    (executeMassRegularizationAction as jest.Mock).mockResolvedValue({
      error: false,
      data: executionMockResponse,
      message: "Regularización ejecutada",
    });

    render(
      <PermissionsProvider
        permissions={[REGULARIZE_MEMBERSHIP_CHARGES_PERMISSION]}
      >
        <TriggerLateFeesButton />
      </PermissionsProvider>,
    );

    fireEvent.click(screen.getByTestId("regularize-memberships-button"));

    await waitFor(() => {
      expect(
        screen.getByTestId("regularize-memberships-section"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("confirm-regularize-button"),
      ).not.toBeDisabled();
    });

    // Verifica distinción clara en previsualización
    const membershipSection = screen.getByTestId(
      "regularize-memberships-section",
    );
    expect(membershipSection).toHaveTextContent("Regularización de membresías");
    expect(membershipSection).toHaveTextContent("Membresías evaluadas");
    expect(membershipSection).toHaveTextContent("12");
    expect(membershipSection).toHaveTextContent("Cargos que se generarían");
    expect(membershipSection).toHaveTextContent("3");
    expect(membershipSection).toHaveTextContent(
      "Cargos del período ya generados",
    );

    const lateFeeSection = screen.getByTestId("regularize-late-fees-section");
    expect(lateFeeSection).toHaveTextContent("Regularización de mora");
    expect(lateFeeSection).toHaveTextContent("Cargos evaluados");
    expect(lateFeeSection).toHaveTextContent("5");
    expect(lateFeeSection).toHaveTextContent("Moras a regularizar");
    expect(lateFeeSection).toHaveTextContent("2");

    // Ejecutar regularización real
    fireEvent.click(screen.getByTestId("confirm-regularize-button"));

    await waitFor(() => {
      expect(executeMassRegularizationAction).toHaveBeenCalledTimes(1);
      expect(
        screen.getByTestId("regularize-general-summary"),
      ).toHaveTextContent("Operación completada");
    });

    // No confunde detectados (3) con efectivamente generados (2)
    expect(membershipSection).toHaveTextContent(
      "Cargos efectivamente generados",
    );
    expect(membershipSection).toHaveTextContent("2");
    expect(lateFeeSection).toHaveTextContent("Moras regularizadas");
    expect(lateFeeSection).toHaveTextContent("1 nuevas / 1 act.");
    expect(
      screen.getByTestId("regularize-general-summary"),
    ).toHaveTextContent("Advertencias (1)");
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});
