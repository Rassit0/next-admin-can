import React, { useState, useEffect } from "react";
import { Button } from "@heroui/react";
import { Monitor, Smartphone, Tablet, X } from "lucide-react";
import { NewsDetail } from "@/app/(web)/present/[slug]/news-detail";
import { PublicNewsDetail } from "@/modules/portal/news/actions/news.action";
import { ParticlesBackground } from "@/modules/portal/home/components/particles-background";

interface NewsPreviewProps {
  article: PublicNewsDetail;
  isDirty: boolean;
  onClose: () => void;
  puckConfig?: unknown;
}

export function NewsPreview({
  article,
  isDirty,
  onClose,
  puckConfig,
}: NewsPreviewProps) {
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">(
    "desktop",
  );

  // Handle escape key and body scroll lock
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    // Lock body scroll
    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalStyle;
    };
  }, [onClose]);

  const getContainerStyles = (): React.CSSProperties => {
    switch (viewport) {
      case "mobile":
        return {
          width: "390px",
          maxWidth: "calc(100% - 32px)",
          margin: "24px auto",
          border: "1px solid var(--border)",
          borderRadius: "24px",
          backgroundColor: "var(--background)",
          minHeight: "calc(100% - 48px)",
          boxShadow:
            "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
          overflow: "hidden",
        };
      case "tablet":
        return {
          width: "768px",
          maxWidth: "calc(100% - 32px)",
          margin: "24px auto",
          border: "1px solid var(--border)",
          borderRadius: "16px",
          backgroundColor: "var(--background)",
          minHeight: "calc(100% - 48px)",
          boxShadow:
            "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
          overflow: "hidden",
        };
      case "desktop":
      default:
        return {
          width: "100%",
          minHeight: "100%",
          backgroundColor: "transparent",
        };
    }
  };

  return (
    <div
      className="fixed inset-0 z-100 flex flex-col bg-[var(--background-portal)] light text-foreground font-sans antialiased"
      data-theme="light"
    >
      <ParticlesBackground />

      {/* Preview Toolbar */}
      <div className="relative z-10 flex h-14 shrink-0 items-center justify-between border-b border-border bg-white/85 backdrop-blur-md px-4 shadow-sm">
        <div className="flex items-center gap-2 sm:gap-4">
          <span className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-oxford">
            Vista previa
          </span>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-1 z-100">
            <Button
              isIconOnly
              variant={viewport === "desktop" ? "primary" : "ghost"}
              size="sm"
              onPress={() => setViewport("desktop")}
              aria-label="Escritorio (100%)"
            >
              <Monitor size={18} />
            </Button>
            <Button
              isIconOnly
              variant={viewport === "tablet" ? "primary" : "ghost"}
              size="sm"
              onPress={() => setViewport("tablet")}
              aria-label="Tablet (768px)"
            >
              <Tablet size={18} />
            </Button>
            <Button
              isIconOnly
              variant={viewport === "mobile" ? "primary" : "ghost"}
              size="sm"
              onPress={() => setViewport("mobile")}
              aria-label="Móvil (390px)"
            >
              <Smartphone size={18} />
            </Button>
          </div>
          <span className="hidden md:inline-block text-xs text-muted-foreground">
            {viewport === "desktop"
              ? "Escritorio (100%)"
              : viewport === "tablet"
              ? "Tablet (768px)"
              : "Móvil (390px)"}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          {isDirty ? (
            <span
              className="text-xs sm:text-sm font-medium text-warning flex items-center gap-2"
              title="Cambios sin guardar en el editor"
            >
              <span className="h-2 w-2 rounded-full bg-warning animate-pulse" />
              <span className="hidden sm:inline">Cambios sin guardar</span>
            </span>
          ) : (
            <span className="text-xs sm:text-sm font-medium text-muted-foreground hidden sm:inline">
              Sincronizado
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            onPress={onClose}
            className="min-w-10 px-2 text-foreground hover:bg-muted"
            aria-label="Volver al editor"
          >
            <X size={18} className="sm:mr-2" />
            <span className="hidden sm:inline">Volver al editor</span>
          </Button>
        </div>
      </div>

      {/* Preview Content Area */}
      <div className="relative z-0 flex-1 overflow-auto bg-transparent">
        <div
          style={getContainerStyles()}
          className="transition-all duration-300 relative light"
          data-theme="light"
          data-preview-viewport={viewport}
        >
          <div className="font-sans antialiased bg-transparent text-foreground">
            <NewsDetail
              article={article}
              puckConfig={puckConfig}
              isPreview={true}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
