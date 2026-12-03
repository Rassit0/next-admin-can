/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SplitViewRoles } from "./SplitViewRoles";
import { IRole, updateRole } from "../../actions/roles";

const mockRefresh = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("../../actions/roles", () => ({
  createRole: jest.fn(),
  updateRole: jest.fn(),
  deleteRole: jest.fn(),
}));

jest.mock("@hugeicons/react", () => ({
  HugeiconsIcon: () => <span data-testid="icon" />,
}));

jest.mock("../modal/ConfirmAlertDialog", () => ({
  ConfirmAlertDialog: () => null,
}));

jest.mock(
  "@heroui/react",
  () => {
    const CheckboxGroupContext = React.createContext<{
      value: string[];
      onChange: (next: string[]) => void;
      isDisabled: boolean;
    }>({
      value: [],
      onChange: () => {},
      isDisabled: false,
    });

    type ChildrenProps = { children?: React.ReactNode };

    const CheckboxGroup = ({
      value,
      onChange,
      isDisabled = false,
      children,
    }: {
      value: string[];
      onChange: (next: string[]) => void;
      isDisabled?: boolean;
      children?: React.ReactNode;
    }) => (
      <CheckboxGroupContext.Provider value={{ value, onChange, isDisabled }}>
        <div>{children}</div>
      </CheckboxGroupContext.Provider>
    );

    const CheckboxRoot = ({
      value,
      children,
    }: {
      value: string;
      children?: React.ReactNode;
    }) => {
      const ctx = React.useContext(CheckboxGroupContext);
      const checked = ctx.value.includes(value);
      const toggle = () => {
        if (ctx.isDisabled) return;
        const next = checked
          ? ctx.value.filter((v) => v !== value)
          : [...ctx.value, value];
        ctx.onChange(next);
      };
      return (
        <label>
          <input
            type="checkbox"
            checked={checked}
            disabled={ctx.isDisabled}
            onChange={toggle}
            data-testid={`perm-checkbox-${value}`}
          />
          {children}
        </label>
      );
    };

    const Checkbox = Object.assign(CheckboxRoot, {
      Content: ({ children }: ChildrenProps) => <span>{children}</span>,
      Control: ({ children }: ChildrenProps) => <span>{children}</span>,
      Indicator: () => null,
    });

    type MockButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
      onPress?: () => void;
      isDisabled?: boolean;
      isIconOnly?: boolean;
      isPending?: boolean;
      variant?: string;
      size?: string;
    };

    const Button = ({
      children,
      onPress,
      type,
      isDisabled,
      isIconOnly,
      isPending,
      variant,
      size,
      ...rest
    }: MockButtonProps) => {
      void isIconOnly;
      void isPending;
      void variant;
      void size;
      return (
        <button
          type={type || "button"}
          onClick={onPress}
          disabled={Boolean(isDisabled)}
          {...rest}
        >
          {children}
        </button>
      );
    };

    const InputGroup = Object.assign(
      ({ children }: ChildrenProps) => <div>{children}</div>,
      {
        Prefix: ({ children }: ChildrenProps) => <span>{children}</span>,
        Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
          <input {...props} />
        ),
      },
    );

    return {
      Button,
      Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <input {...props} />
      ),
      InputGroup,
      Label: ({ children }: ChildrenProps) => <label>{children}</label>,
      Surface: ({ children }: ChildrenProps) => <div>{children}</div>,
      TextArea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
        <textarea {...props} />
      ),
      TextField: ({ children }: ChildrenProps) => <div>{children}</div>,
      Checkbox,
      CheckboxGroup,
    };
  },
  { virtual: true },
);

const permissionsFixture = [
  {
    id: "perm-read",
    name: "READ_MEMBERSHIP_CHARGES",
    description: "Permiso para leer en el módulo de membership charges",
    module: { name: "MEMBERSHIP_CHARGES", displayName: "Membership charges" },
  },
  {
    id: "perm-regularize",
    name: "REGULARIZE_MEMBERSHIP_CHARGES",
    description:
      "Regularizar membresías y mora: permite ejecutar manualmente la regularización de cargos de membresías pendientes y moras correspondientes",
    module: { name: "MEMBERSHIP_CHARGES", displayName: "Membership charges" },
  },
];

type RoleWithPermissions = IRole & {
  permissions: Array<{ permission: { id: string } }>;
};

const initialRole: RoleWithPermissions = {
  id: "role-ops",
  name: "OPERADOR_CAJA",
  description: "Operador de secretaría",
  isSystem: false,
  isSuperAdmin: false,
  permissions: [{ permission: { id: "perm-read" } }],
};

describe("SplitViewRoles — Administración del permiso REGULARIZE_MEMBERSHIP_CHARGES", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("1, 2 y 3. Muestra el permiso con su descripción, permite asignarlo, retirarlo y persiste tras guardar y volver a editar", async () => {
    const savedRoleWithPerm: RoleWithPermissions = {
      ...initialRole,
      permissions: [
        { permission: { id: "perm-read" } },
        { permission: { id: "perm-regularize" } },
      ],
    };

    const savedRoleWithoutPerm: RoleWithPermissions = {
      ...initialRole,
      permissions: [{ permission: { id: "perm-read" } }],
    };

    (updateRole as jest.Mock)
      .mockResolvedValueOnce({
        error: false,
        data: savedRoleWithPerm,
        message: "Rol actualizado",
      })
      .mockResolvedValueOnce({
        error: false,
        data: savedRoleWithoutPerm,
        message: "Rol actualizado",
      });

    const { rerender } = render(
      <SplitViewRoles
        initialRoles={[initialRole]}
        permissions={permissionsFixture}
      />,
    );

    fireEvent.click(screen.getByText("OPERADOR_CAJA"));

    // 1. Verificar que el permiso y su descripción aparecen agrupados en su módulo
    expect(screen.getByText("Membership charges")).toBeInTheDocument();
    expect(
      screen.getByText("REGULARIZE_MEMBERSHIP_CHARGES"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Regularizar membresías y mora: permite ejecutar manualmente/i,
      ),
    ).toBeInTheDocument();

    const checkbox = screen.getByTestId(
      "perm-checkbox-perm-regularize",
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    // 2a. Entrar en modo edición y asignar el permiso
    fireEvent.click(screen.getByRole("button", { name: /editar/i }));
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);

    // Guardar asignación
    fireEvent.click(screen.getByRole("button", { name: /guardar rol/i }));

    await waitFor(() => {
      expect(updateRole).toHaveBeenNthCalledWith(1, "role-ops", {
        name: "OPERADOR_CAJA",
        description: "Operador de secretaría",
        permissionIds: ["perm-read", "perm-regularize"],
      });
    });

    // 3. Simular recarga desde backend (router.refresh actualiza initialRoles) y comprobar persistencia
    rerender(
      <SplitViewRoles
        initialRoles={[savedRoleWithPerm]}
        permissions={permissionsFixture}
      />,
    );
    expect(
      (screen.getByTestId("perm-checkbox-perm-regularize") as HTMLInputElement)
        .checked,
    ).toBe(true);

    // 2b. Volver a editar y retirar el permiso
    fireEvent.click(screen.getByRole("button", { name: /editar/i }));
    fireEvent.click(screen.getByTestId("perm-checkbox-perm-regularize"));
    fireEvent.click(screen.getByRole("button", { name: /guardar rol/i }));

    await waitFor(() => {
      expect(updateRole).toHaveBeenNthCalledWith(2, "role-ops", {
        name: "OPERADOR_CAJA",
        description: "Operador de secretaría",
        permissionIds: ["perm-read"],
      });
    });

    rerender(
      <SplitViewRoles
        initialRoles={[savedRoleWithoutPerm]}
        permissions={permissionsFixture}
      />,
    );
    expect(
      (screen.getByTestId("perm-checkbox-perm-regularize") as HTMLInputElement)
        .checked,
    ).toBe(false);
  });
});
