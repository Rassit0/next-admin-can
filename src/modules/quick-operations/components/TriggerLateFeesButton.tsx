"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Modal } from "@heroui/react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCcw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { usePermissions } from "@/shared/providers/PermissionsProvider";
import {
  executeMassRegularizationAction,
  MassRegularizationResult,
  previewMassRegularizationAction,
} from "../actions/trigger-late-fees";

export const REGULARIZE_MEMBERSHIP_CHARGES_PERMISSION =
  "REGULARIZE_MEMBERSHIP_CHARGES";

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("es-BO", {
    style: "currency",
    currency: "BOB",
    minimumFractionDigits: 2,
  }).format(amount);

const formatDate = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("es-BO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export const TriggerLateFeesButton = () => {
  const router = useRouter();
  const permissions = usePermissions();
  const hasPermission = permissions.includes(
    REGULARIZE_MEMBERSHIP_CHARGES_PERMISSION,
  );

  const [isOpen, setIsOpen] = useState(false);
  const [result, setResult] = useState<MassRegularizationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoadingPreview, startPreviewTransition] = useTransition();
  const [isExecuting, startExecuteTransition] = useTransition();

  if (!hasPermission) {
    return null;
  }

  const loadPreview = () => {
    setErrorMessage(null);
    startPreviewTransition(async () => {
      try {
        const res = await previewMassRegularizationAction();
        if (res.error) {
          const msg =
            res.message || "Error al previsualizar la regularización.";
          setErrorMessage(msg);
          toast.error(msg);
        } else if (res.data) {
          setResult(res.data);
        }
      } catch {
        const msg =
          "Ocurrió un error inesperado al previsualizar la regularización.";
        setErrorMessage(msg);
        toast.error(msg);
      }
    });
  };

  const handleOpen = () => {
    setIsOpen(true);
    setResult(null);
    setErrorMessage(null);
    loadPreview();
  };

  const handleExecute = () => {
    setErrorMessage(null);
    startExecuteTransition(async () => {
      try {
        const res = await executeMassRegularizationAction();
        if (res.error) {
          const msg =
            res.message || "Error al ejecutar la regularización integral.";
          setErrorMessage(msg);
          toast.error(msg);
        } else if (res.data) {
          setResult(res.data);
          if (res.data.completed) {
            toast.success(
              res.message ||
                "Regularización integral de membresías y mora completada.",
            );
          } else {
            toast.warning(
              res.message ||
                "La regularización finalizó con advertencias o errores.",
            );
          }
          router.refresh();
        }
      } catch {
        const msg =
          "Ocurrió un error inesperado al ejecutar la regularización.";
        setErrorMessage(msg);
        toast.error(msg);
      }
    });
  };

  const isPreview = result?.mode === "PREVIEW";
  const isExecution = result?.mode === "EXECUTION";
  const isBusy = isLoadingPreview || isExecuting;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onPress={handleOpen}
        className="text-default-600 hover:text-default-900"
        data-testid="regularize-memberships-button"
      >
        <span>Regularizar membresías y mora</span>
        <RefreshCcw className="w-4 h-4" />
      </Button>

      <Modal>
        <Modal.Backdrop isOpen={isOpen} onOpenChange={setIsOpen}>
          <Modal.Container placement="auto" scroll="inside">
            <Modal.Dialog className="sm:max-w-3xl bg-background-tertiary">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>Regularizar membresías y mora</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <div className="flex flex-col gap-4">
                  <div className="rounded-xl border border-divider bg-content1 p-4 text-sm text-default-600">
                    <p className="font-medium text-foreground mb-1">
                      Alcance de la operación integral
                    </p>
                    <p>
                      Esta operación evalúa manualmente el estado actual sin
                      esperar al Cron Job nocturno y ejecuta dos pasos en orden:
                    </p>
                    <ul className="list-disc pl-5 mt-2 space-y-1">
                      <li>
                        <strong>Generar cargos de membresías pendientes:</strong>{" "}
                        detecta ciclos exigibles que aún no tienen cargo según
                        las fechas vigentes de temporada y reglas activas.
                      </li>
                      <li>
                        <strong>Regularizar moras correspondientes:</strong>{" "}
                        evalúa cargos vencidos existentes y los nuevos cargos
                        generados cuando corresponda aplicar recargo.
                      </li>
                    </ul>
                  </div>

                  {isLoadingPreview && !result && (
                    <div
                      className="rounded-xl border border-divider bg-content1 p-6 text-center text-sm text-default-500"
                      data-testid="regularize-loading-preview"
                    >
                      Calculando previsualización sin modificar datos...
                    </div>
                  )}

                  {errorMessage && (
                    <div
                      className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger flex items-start gap-2"
                      role="alert"
                    >
                      <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {result && (
                    <div className="flex flex-col gap-4">
                      {/* Resultado general */}
                      <div
                        className={`rounded-xl border p-4 ${
                          result.errors.length > 0
                            ? "border-danger/30 bg-danger/10"
                            : result.warnings.length > 0 || !result.completed
                              ? "border-warning/40 bg-warning/10"
                              : isExecution
                                ? "border-success/40 bg-success/10"
                                : "border-primary/30 bg-primary/5"
                        }`}
                        data-testid="regularize-general-summary"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-semibold text-sm">
                            {isExecution ? (
                              result.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-success" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 text-warning" />
                              )
                            ) : (
                              <Clock className="w-4 h-4 text-primary" />
                            )}
                            <span>
                              {isPreview
                                ? "Resultado general — Previsualización (sin cambios guardados)"
                                : result.completed
                                  ? "Resultado general — Operación completada"
                                  : "Resultado general — Finalizada con advertencias o errores"}
                            </span>
                          </div>
                          <span className="text-xs text-default-500">
                            Evaluado: {formatDate(result.evaluatedAt)}
                          </span>
                        </div>

                        {result.warnings.length > 0 && (
                          <div className="mt-3 space-y-1">
                            <p className="text-xs font-semibold text-warning-700">
                              Advertencias ({result.warnings.length})
                            </p>
                            <ul className="list-disc pl-5 text-xs text-warning-700 space-y-0.5">
                              {result.warnings.map((w, idx) => (
                                <li key={`warn-${idx}`}>{w}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {result.errors.length > 0 && (
                          <div className="mt-3 space-y-1">
                            <p className="text-xs font-semibold text-danger">
                              Errores ({result.errors.length})
                            </p>
                            <ul className="list-disc pl-5 text-xs text-danger space-y-0.5">
                              {result.errors.map((err, idx) => (
                                <li key={`err-${idx}`}>{err}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Sección 1: Regularización de membresías */}
                      <section
                        className="rounded-xl border border-divider bg-content1 p-4 space-y-3"
                        data-testid="regularize-memberships-section"
                      >
                        <div className="flex items-center justify-between border-b border-divider pb-2">
                          <h4 className="font-semibold text-sm flex items-center gap-2">
                            <FileText className="w-4 h-4 text-primary" />
                            <span>Regularización de membresías</span>
                          </h4>
                          <span className="text-xs font-medium text-default-600">
                            Monto {isPreview ? "estimado" : "generado"}:{" "}
                            {formatCurrency(
                              result.membershipRegularization.totalAmount,
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              Membresías evaluadas
                            </p>
                            <p className="text-lg font-bold">
                              {
                                result.membershipRegularization
                                  .evaluatedMemberships
                              }
                            </p>
                          </div>
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              Cargos pendientes detectados
                            </p>
                            <p className="text-lg font-bold">
                              {
                                result.membershipRegularization
                                  .pendingChargesDetected
                              }
                            </p>
                          </div>
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              {isPreview
                                ? "Cargos que se generarían"
                                : "Cargos efectivamente generados"}
                            </p>
                            <p className="text-lg font-bold text-primary">
                              {isPreview
                                ? result.membershipRegularization
                                    .chargesToGenerate
                                : result.membershipRegularization
                                    .chargesGenerated}
                            </p>
                          </div>
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              Registros omitidos
                            </p>
                            <p className="text-lg font-bold text-default-600">
                              {result.membershipRegularization.skippedCount}
                            </p>
                          </div>
                        </div>

                        {result.membershipRegularization.skippedReasons.length >
                          0 && (
                          <div className="text-xs text-default-600">
                            <p className="font-medium mb-1">
                              Motivos de omisión:
                            </p>
                            <ul className="list-disc pl-5 space-y-0.5">
                              {result.membershipRegularization.skippedReasons.map(
                                (item) => (
                                  <li key={item.reason}>
                                    {item.reason}: <strong>{item.count}</strong>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>
                        )}

                        {result.membershipRegularization.items.length > 0 && (
                          <div className="text-xs">
                            <p className="font-medium text-default-600 mb-1">
                              Detalle de cargos{" "}
                              {isPreview ? "a generar" : "generados"} (mostrando{" "}
                              {result.membershipRegularization.items.length}):
                            </p>
                            <div className="max-h-36 overflow-y-auto rounded-lg border border-divider divide-y divide-divider">
                              {result.membershipRegularization.items.map(
                                (item, index) => (
                                  <div
                                    key={`${item.membershipId}-${item.type}-${index}`}
                                    className="px-3 py-2 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="font-medium text-foreground truncate">
                                        {item.description}
                                      </p>
                                      <p className="text-default-500">
                                        Vencimiento: {formatDate(item.dueDate)}
                                      </p>
                                    </div>
                                    <span className="font-semibold shrink-0">
                                      {formatCurrency(item.amount)}
                                    </span>
                                  </div>
                                ),
                              )}
                            </div>
                          </div>
                        )}
                      </section>

                      {/* Sección 2: Regularización de mora */}
                      <section
                        className="rounded-xl border border-divider bg-content1 p-4 space-y-3"
                        data-testid="regularize-late-fees-section"
                      >
                        <div className="flex items-center justify-between border-b border-divider pb-2">
                          <h4 className="font-semibold text-sm flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-warning" />
                            <span>Regularización de mora</span>
                          </h4>
                          <span className="text-xs font-medium text-default-600">
                            Monto {isPreview ? "estimado" : "regularizado"}:{" "}
                            {formatCurrency(
                              result.lateFeeRegularization.totalAmount,
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              Cargos evaluados
                            </p>
                            <p className="text-lg font-bold">
                              {result.lateFeeRegularization.evaluatedCharges}
                            </p>
                          </div>
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              Moras detectadas
                            </p>
                            <p className="text-lg font-bold">
                              {result.lateFeeRegularization.lateFeesDetected}
                            </p>
                          </div>
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              {isPreview
                                ? "Moras a regularizar"
                                : "Moras regularizadas"}
                            </p>
                            <p className="text-lg font-bold text-warning-600">
                              {isPreview
                                ? result.lateFeeRegularization
                                    .lateFeesToRegularize
                                : result.lateFeeRegularization
                                    .lateFeesRegularized}
                            </p>
                            {isExecution && (
                              <p className="text-[11px] text-default-500">
                                {result.lateFeeRegularization.createdCount}{" "}
                                nuevas /{" "}
                                {result.lateFeeRegularization.updatedCount}{" "}
                                act.
                              </p>
                            )}
                          </div>
                          <div className="rounded-lg bg-default-100/60 p-2.5">
                            <p className="text-xs text-default-500">
                              Registros omitidos
                            </p>
                            <p className="text-lg font-bold text-default-600">
                              {result.lateFeeRegularization.skippedCount}
                            </p>
                          </div>
                        </div>

                        {result.lateFeeRegularization.skippedReasons.length >
                          0 && (
                          <div className="text-xs text-default-600">
                            <p className="font-medium mb-1">
                              Motivos de omisión:
                            </p>
                            <ul className="list-disc pl-5 space-y-0.5">
                              {result.lateFeeRegularization.skippedReasons.map(
                                (item) => (
                                  <li key={item.reason}>
                                    {item.reason}: <strong>{item.count}</strong>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>
                        )}

                        {result.lateFeeRegularization.items.length > 0 && (
                          <div className="text-xs">
                            <p className="font-medium text-default-600 mb-1">
                              Detalle de moras{" "}
                              {isPreview ? "detectadas" : "regularizadas"}{" "}
                              (mostrando{" "}
                              {result.lateFeeRegularization.items.length}):
                            </p>
                            <div className="max-h-36 overflow-y-auto rounded-lg border border-divider divide-y divide-divider">
                              {result.lateFeeRegularization.items.map(
                                (item, index) => (
                                  <div
                                    key={`${item.baseChargeId}-${index}`}
                                    className="px-3 py-2 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="font-medium text-foreground truncate">
                                        {item.description}
                                      </p>
                                      <p className="text-default-500">
                                        {item.action === "CREATE"
                                          ? "Nueva mora"
                                          : "Actualización de mora"}{" "}
                                        · {item.penaltyDays} días penalizables
                                        {item.source ===
                                        "PENDING_MEMBERSHIP_CHARGE"
                                          ? " (sobre cargo pendiente a generar)"
                                          : ""}
                                      </p>
                                    </div>
                                    <span className="font-semibold shrink-0">
                                      {formatCurrency(item.deltaAmount)}
                                    </span>
                                  </div>
                                ),
                              )}
                            </div>
                          </div>
                        )}
                      </section>
                    </div>
                  )}
                </div>
              </Modal.Body>
              <Modal.Footer>
                <Button
                  variant="ghost"
                  onPress={() => setIsOpen(false)}
                  isDisabled={isExecuting}
                >
                  Cerrar
                </Button>
                <Button
                  variant="secondary"
                  onPress={loadPreview}
                  isPending={isLoadingPreview}
                  isDisabled={isExecuting}
                >
                  {isLoadingPreview
                    ? "Previsualizando..."
                    : "Volver a previsualizar"}
                </Button>
                <Button
                  variant="primary"
                  onPress={handleExecute}
                  isPending={isExecuting}
                  isDisabled={isBusy}
                  data-testid="confirm-regularize-button"
                >
                  {isExecuting
                    ? "Regularizando..."
                    : "Ejecutar regularización"}
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </>
  );
};
