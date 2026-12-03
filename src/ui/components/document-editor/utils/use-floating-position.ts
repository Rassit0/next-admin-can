"use client";

import { useEffect, useState, useCallback, type RefObject } from "react";
import {
  computePosition,
  autoUpdate,
  flip,
  shift,
  offset,
  size,
  type Placement,
  type Strategy,
} from "@floating-ui/dom";

export interface UseFloatingPositionOptions {
  open: boolean;
  referenceRef: RefObject<HTMLElement | null>;
  floatingRef: RefObject<HTMLElement | null>;
  placement?: Placement;
  strategy?: Strategy;
  offsetPx?: number;
  padding?: number;
  constrainSize?: boolean;
}

export interface FloatingPositionState {
  x: number;
  y: number;
  strategy: Strategy;
  isPositioned: boolean;
  maxWidth?: number;
  maxHeight?: number;
  update: () => void;
}

/**
 * Hook reutilizable basado en `@floating-ui/dom` para posicionar toolbars y popovers
 * sin desbordamiento del viewport y adaptándose dinámicamente al teclado virtual
 * (`window.visualViewport`) en dispositivos móviles y tablets.
 */
export function useFloatingPosition({
  open,
  referenceRef,
  floatingRef,
  placement = "top",
  strategy = "fixed",
  offsetPx = 8,
  padding = 8,
  constrainSize = true,
}: UseFloatingPositionOptions): FloatingPositionState {
  const [coords, setCoords] = useState<Omit<FloatingPositionState, "update">>({
    x: 0,
    y: 0,
    strategy,
    isPositioned: false,
  });

  const update = useCallback(() => {
    const reference = referenceRef.current;
    const floating = floatingRef.current;
    if (!reference || !floating) return;

    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    const viewportWidth = vv?.width ?? (typeof window !== "undefined" ? window.innerWidth : 1024);
    const viewportHeight = vv?.height ?? (typeof window !== "undefined" ? window.innerHeight : 768);
    const viewportOffsetTop = vv?.offsetTop ?? 0;
    const viewportOffsetLeft = vv?.offsetLeft ?? 0;

    // Usar boundary basado en visualViewport cuando existe para evitar solapamiento con teclado virtual
    const boundaryRect = {
      x: viewportOffsetLeft,
      y: viewportOffsetTop,
      width: viewportWidth,
      height: viewportHeight,
    };

    const middleware = [
      offset(offsetPx),
      flip({
        padding,
        boundary: boundaryRect,
        fallbackAxisSideDirection: "start",
      }),
      shift({
        padding,
        boundary: boundaryRect,
        crossAxis: true,
      }),
    ];

    let computedMaxWidth: number | undefined;
    let computedMaxHeight: number | undefined;

    if (constrainSize) {
      middleware.push(
        size({
          padding,
          boundary: boundaryRect,
          apply({ availableWidth, availableHeight }) {
            computedMaxWidth = Math.max(180, Math.min(viewportWidth - padding * 2, availableWidth));
            computedMaxHeight = Math.max(140, Math.min(viewportHeight - padding * 2, availableHeight));
          },
        }),
      );
    }

    computePosition(reference, floating, {
      placement,
      strategy,
      middleware,
    })
      .then(({ x, y, strategy: resolvedStrategy }) => {
        const clampedX = Number.isFinite(x) ? Math.max(padding, x) : padding;
        const clampedY = Number.isFinite(y) ? Math.max(padding, y) : padding;
        setCoords({
          x: clampedX,
          y: clampedY,
          strategy: resolvedStrategy,
          isPositioned: true,
          maxWidth: computedMaxWidth ?? Math.max(180, viewportWidth - padding * 2),
          maxHeight: computedMaxHeight ?? Math.max(140, viewportHeight - padding * 2),
        });
      })
      .catch(() => {
        // Fallback seguro en entornos de test sin geometría completa
      });
  }, [referenceRef, floatingRef, placement, strategy, offsetPx, padding, constrainSize]);

  useEffect(() => {
    if (!open) return;

    const reference = referenceRef.current;
    const floating = floatingRef.current;
    if (!reference || !floating) return;

    let cleanupAutoUpdate: (() => void) | null = null;
    try {
      cleanupAutoUpdate = autoUpdate(reference, floating, update, {
        ancestorScroll: true,
        ancestorResize: true,
        elementResize: true,
        layoutShift: true,
      });
    } catch {
      update();
    }

    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (vv) {
      vv.addEventListener("resize", update);
      vv.addEventListener("scroll", update);
    }
    window.addEventListener("resize", update, { passive: true });
    window.addEventListener("scroll", update, { capture: true, passive: true });

    return () => {
      if (cleanupAutoUpdate) {
        cleanupAutoUpdate();
      }
      if (vv) {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", update);
      }
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, { capture: true });
    };
  }, [open, referenceRef, floatingRef, update]);

  return { ...coords, update };
}
