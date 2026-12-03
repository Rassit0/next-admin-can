"use server";
import { api } from "@/utils/api";
import { ServiceResponse } from "@/types/api";
import { handleServerAction } from "@/utils";
import { updateTag } from "next/cache";

export interface SkippedReasonSummary {
  reason: string;
  count: number;
}

export interface PendingMembershipChargeItem {
  membershipId: string;
  type: string;
  description: string;
  dueDate: string;
  amount: number;
  billingYear: number | null;
  billingMonth: number | null;
  billingCycle: number | null;
  membershipStatus: string;
}

export interface LateFeeRegularizationItem {
  baseChargeId: string;
  membershipId: string | null;
  description: string;
  dueDate: string;
  action: "CREATE" | "UPDATE";
  amount: number;
  deltaAmount: number;
  penaltyDays: number;
  source: "EXISTING_CHARGE" | "PENDING_MEMBERSHIP_CHARGE";
}

export interface MembershipRegularizationSummary {
  evaluatedMemberships: number;
  pendingChargesDetected: number;
  chargesToGenerate: number;
  chargesGenerated: number;
  skippedCount: number;
  skippedReasons: SkippedReasonSummary[];
  totalAmount: number;
  items: PendingMembershipChargeItem[];
}

export interface LateFeeRegularizationSummary {
  evaluatedCharges: number;
  lateFeesDetected: number;
  lateFeesToRegularize: number;
  lateFeesRegularized: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  skippedReasons: SkippedReasonSummary[];
  totalAmount: number;
  items: LateFeeRegularizationItem[];
}

export interface MassRegularizationResult {
  mode: "PREVIEW" | "EXECUTION";
  evaluatedAt: string;
  completed: boolean;
  membershipRegularization: MembershipRegularizationSummary;
  lateFeeRegularization: LateFeeRegularizationSummary;
  warnings: string[];
  errors: string[];
}

interface MassRegularizationApiResponse {
  message?: string;
  data: MassRegularizationResult;
}

export const previewMassRegularizationAction = async (): Promise<
  ServiceResponse<MassRegularizationResult>
> => {
  return handleServerAction(async () => {
    const res = await api.get<MassRegularizationApiResponse>(
      "membership-charges/regularize-mass/preview",
      { cache: "no-store" },
    );

    return {
      error: false,
      data: res.data,
      message:
        res.message ||
        "Previsualización de regularización obtenida correctamente.",
    };
  });
};

export const executeMassRegularizationAction = async (): Promise<
  ServiceResponse<MassRegularizationResult>
> => {
  return handleServerAction(async () => {
    const res = await api.post<MassRegularizationApiResponse>(
      "membership-charges/regularize-mass",
      undefined,
    );

    updateTag("charges");
    updateTag("player-memberships");
    updateTag("dashboard");

    return {
      error: false,
      data: res.data,
      message:
        res.message ||
        "Regularización integral de membresías y mora ejecutada correctamente.",
    };
  });
};

export const triggerLateFeesAction = executeMassRegularizationAction;
