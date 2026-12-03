"use server";
import { api } from "@/utils/api";
import { ServiceResponse } from "@/types/api";
import { handleServerAction } from "@/utils";
import { auth } from "@/auth";
import { updateTag } from "next/cache";

export interface IRole {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  isSuperAdmin: boolean;
}

export interface IRolesResponse {
  data: IRole[];
  meta: any;
}

export const getRoles = async (
  searchParams?: Record<string, string>,
): Promise<ServiceResponse<IRolesResponse>> => {
  const session = await auth();
  if (!session?.user?.token) return { error: true, statusCode: 401, message: "No autorizado" };

  return handleServerAction(async () => {
    const params = new URLSearchParams();
    if (searchParams) {
      Object.entries(searchParams).forEach(([key, val]) => {
        if (val) params.set(key, val);
      });
    }

    const res = await api.get<IRolesResponse>(`roles?${params.toString()}`, {
      headers: { Authorization: `Bearer ${session.user.token}` },
      next: { tags: ["roles"] },
    });
    return { error: false, data: res, message: "Roles obtenidos" };
  });
};

export const createRole = async (
  data: { name: string; description: string; permissionIds: string[] },
): Promise<ServiceResponse<IRole>> => {
  const session = await auth();
  if (!session?.user?.token) return { error: true, statusCode: 401, message: "No autorizado" };

  return handleServerAction(async () => {
    const res = await api.post<{ data?: IRole; message?: string } | IRole>("roles", data, {
      headers: { Authorization: `Bearer ${session.user.token}` },
    });
    updateTag("roles");
    updateTag("permissions");
    const role = (res as { data?: IRole })?.data ?? (res as IRole);
    return { error: false, data: role, message: "Rol creado" };
  });
};

export const updateRole = async (
  id: string,
  data: { name: string; description: string; permissionIds?: string[] },
): Promise<ServiceResponse<IRole>> => {
  const session = await auth();
  if (!session?.user?.token) return { error: true, statusCode: 401, message: "No autorizado" };

  return handleServerAction(async () => {
    const res = await api.patch<{ data?: IRole; message?: string } | IRole>(`roles/${id}`, data, {
      headers: { Authorization: `Bearer ${session.user.token}` },
    });
    updateTag("roles");
    updateTag("permissions");
    const role = (res as { data?: IRole })?.data ?? (res as IRole);
    return { error: false, data: role, message: "Rol actualizado" };
  });
};

export const deleteRole = async (id: string): Promise<ServiceResponse<IRole>> => {
  const session = await auth();
  if (!session?.user?.token) return { error: true, statusCode: 401, message: "No autorizado" };

  return handleServerAction(async () => {
    const res = await api.delete<{ data?: IRole; message?: string } | IRole>(`roles/${id}`, {
      headers: { Authorization: `Bearer ${session.user.token}` },
    });
    updateTag("roles");
    updateTag("permissions");
    const role = (res as { data?: IRole })?.data ?? (res as IRole);
    return { error: false, data: role, message: "Rol eliminado" };
  });
};

export const getPermissions = async (
  searchParams?: Record<string, string>,
): Promise<ServiceResponse<any>> => {
  const session = await auth();
  if (!session?.user?.token) return { error: true, statusCode: 401, message: "No autorizado" };

  return handleServerAction(async () => {
    const params = new URLSearchParams();
    if (searchParams) {
      Object.entries(searchParams).forEach(([key, val]) => {
        if (val) params.set(key, val);
      });
    }

    const res = await api.get<any>(`roles/permissions?${params.toString()}`, {
      headers: { Authorization: `Bearer ${session.user.token}` },

      next: { tags: ["permissions"] },
    });
    return { error: false, data: res, message: "Permisos obtenidos" };
  });
};

export const getPermissionsArray = async ({
  roleId,
  skip401Redirect = false,
}: {
  roleId?: string;
  skip401Redirect?: boolean;
}): Promise<ServiceResponse<string[]>> => {
  return handleServerAction(async () => {
    const params = new URLSearchParams();
    if (roleId) params.set("roleId", roleId);

    const res = await api.get<{ message: string; data: string[] }>(
      `roles/permissions/array?${params.toString()}`,
      {
        next: {
          tags: ["roles", "permissions"],
        },
      },
    );

    return {
      error: false,
      data: res.data,
      message: res.message || "Permisos obtenidos exitosamente",
    };
  }, undefined, skip401Redirect);
};

export type PermissionModule =
  | "INSTITUTIONS"
  | "LOCATIONS"
  | "DISCIPLINES"
  | "CATEGORIES"
  | "ROLES"
  | "PERMISSIONS"
  | "USERS"
  | "PERSONS"
  | "CLUBS"
  | "TEAMS"
  | "PLAYERS"
  | "TEAM_SEASONS"
  | "STAFF"
  | "TEAM_SEASON_STAFF"
  | "SEASONS"
  | "SCHOOLS"
  | "COURSES"
  | "COURSE_SEASONS"
  | "COURSE_SEASON_STAFF"
  | "STUDENTS"
  | "PAYMENT_PLANS"
  | "STUDENT_MEMBERSHIPS"
  | "PLAYER_MEMBERSHIPS"
  | "MEMBERSHIP_DISCOUNTS"
  | "MEMBERSHIP_CHARGES"
  | "STUDENT_CHARGES"
  | "STUDENT_DISCOUNTS"
  | "TRANSACTIONS"
  | "SCHEDULES"
  | "SESSIONS"
  | "SESSION_BOOKINGS"
  | "MATCHES"
  | "MATCH_LINEUPS"
  | "SESSION_INCIDENTS"
  | "PROGRESS_EVALUATIONS"
  | "AUDIT_LOGS"
  | "DASHBOARD"
  | "SHIFTS"
  | "CHARGES";
