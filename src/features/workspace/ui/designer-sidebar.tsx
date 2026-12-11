import * as React from "react";
import {
  FluentAdd,
  FluentEditorLayout,
  FluentExtensions,
  FluentLayout,
  FluentLock,
  FluentRefresh,
  FluentSettings,
  FluentSidebarLeftCollapse,
  FluentSplitHorizontal,
  FluentSymbolClass,
  FluentSymbolColor,
  FluentSymbolEvent,
  FluentSymbolField,
  FluentSymbolMisc,
  FluentSymbolString,
  FluentSymbolStructure,
  FluentUnlock,
} from "@react-symbols/icons/fluent";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowRight01Icon, Copy01Icon, DragDropVerticalIcon, EyeIcon, EyeOffIcon, MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "../model/workspace.store";
import type { CanvasDeviceFrame, CanvasWidgetElement } from "./designer-canvas";
import {
  loadFlutterThemeVariables,
  saveFlutterThemeVariables,
  type ColorVariableItem,
} from "../model/flutter-theme-parser";
import { resolveAbsoluteFilePath } from "../model/designer-frame-file";

export type DesignerLeftRailTab = "layers" | "screens" | "files" | "components" | "variables";
export type { ColorVariableItem };

export interface FlutterComponentItem {
  id: string;
  name: string;
  fileName: string;
  filePath: string;
  description: string;
  type?: string;
}

interface DesignerSidebarProps extends React.HTMLAttributes<HTMLDivElement> {
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  floatingHeader?: React.ReactNode;
  open?: boolean;
  onToggleMinimize?: () => void;
  title?: string;
  icon?: React.ReactNode;
  activeRailTab?: DesignerLeftRailTab;
  onRailTabChange?: (tab: DesignerLeftRailTab) => void;
  frames?: CanvasDeviceFrame[];
  selectedFrameId?: string;
  onSelectFrameId?: (id: string) => void;
  selectedElementId?: string;
  onSelectElementId?: (id: string) => void;
  onAddElementToFrame?: (frameId: string, element: Omit<CanvasWidgetElement, "id">) => void;
  onDeleteElement?: (frameId: string, elementId: string) => void;
  onUpdateElement?: (frameId: string, element: CanvasWidgetElement) => void;
  width?: number;
  onWidthChange?: (width: number) => void;
  minWidth?: number;
  maxWidth?: number;
}

function LayerTreeRow({
  icon: Icon,
  name,
  tag,
  onClick,
  isSelected,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  name: string;
  tag?: string;
  onClick?: () => void;
  isSelected?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "group/layer flex items-center justify-between py-1 px-1.5 rounded text-[11px] cursor-pointer transition-colors select-none",
        isSelected
          ? "bg-sidebar-accent/70 text-sidebar-accent-foreground font-medium"
          : "hover:bg-sidebar-accent/40 text-muted-foreground hover:text-foreground"
      )}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <Icon className="size-3 shrink-0 text-muted-foreground group-hover/layer:text-primary transition-colors" />
        <span className="truncate">{name}</span>
      </div>
      {tag && (
        <span className="text-[9px] font-mono text-muted-foreground/50 group-hover/layer:text-muted-foreground/80 px-1 py-0.2 bg-muted/40 rounded shrink-0">
          {tag}
        </span>
      )}
    </div>
  );
}

const DRAGGABLE_COMPONENTS = [
  {
    type: "button" as const,
    name: "Botón",
    label: "Botón",
    description: "Botón para pulsación interactiva",
    icon: FluentSymbolEvent,
    width: 120,
    height: 40,
    badge: "Acción",
  },
  {
    type: "text" as const,
    name: "Texto",
    label: "Título de Pantalla",
    description: "Etiqueta o encabezado de texto",
    icon: FluentSymbolString,
    width: 130,
    height: 30,
    badge: "Tipografía",
  },
  {
    type: "card" as const,
    name: "Tarjeta",
    label: "Tarjeta",
    description: "Superficie de contenido elevada",
    icon: FluentSymbolClass,
    width: 150,
    height: 70,
    badge: "Contenedor",
  },
  {
    type: "input" as const,
    name: "Campo de Texto",
    label: "Escribe algo...",
    description: "Entrada para formularios",
    icon: FluentSymbolField,
    width: 150,
    height: 40,
    badge: "Formulario",
  },
  {
    type: "icon" as const,
    name: "Icono",
    label: "Icono",
    description: "Icono gráfico Flutter",
    icon: FluentSymbolMisc,
    width: 40,
    height: 40,
    badge: "Medios",
  },
  {
    type: "container" as const,
    name: "Contenedor",
    label: "Caja",
    description: "Caja con borde para agrupar widgets",
    icon: FluentSymbolStructure,
    width: 130,
    height: 75,
    badge: "Layout",
  },
];

export function DesignerSidebar({
  side = "left",
  variant = "sidebar",
  floatingHeader,
  open = true,
  onToggleMinimize,
  title,
  icon,
  activeRailTab: externalActiveRailTab,
  onRailTabChange,
  frames = [],
  selectedFrameId,
  onSelectFrameId,
  selectedElementId,
  onSelectElementId,
  onAddElementToFrame,
  onDeleteElement,
  onUpdateElement,
  width,
  onWidthChange,
  minWidth,
  maxWidth,
  className,
  children,
  ...props
}: DesignerSidebarProps) {
  const isRight = side === "right";
  const defaultWidth = isRight ? 280 : 260;
  const actualMinWidth = minWidth ?? 240;
  const actualMaxWidth = maxWidth ?? 650;

  const [internalWidth, setInternalWidth] = React.useState(() => {
    const saved = localStorage.getItem(`vela-resize-designer-${side}`);
    return saved ? parseInt(saved, 10) : defaultWidth;
  });

  const currentWidth = width ?? internalWidth;
  const sidebarRef = React.useRef<HTMLDivElement>(null);
  const rafRef = React.useRef<number | null>(null);
  const isDragging = React.useRef(false);

  const handleMouseDown = React.useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      isDragging.current = true;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const startX = e.clientX;
      const startWidth = sidebarRef.current?.getBoundingClientRect().width ?? currentWidth;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        if (!isDragging.current) return;
        const delta = isRight ? startX - moveEvent.clientX : moveEvent.clientX - startX;
        const newWidth = Math.min(Math.max(startWidth + delta, actualMinWidth), actualMaxWidth);

        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
        }
        rafRef.current = requestAnimationFrame(() => {
          if (sidebarRef.current) {
            sidebarRef.current.style.setProperty("--sidebar-width", `${newWidth}px`);
          }
          rafRef.current = null;
        });
      };

      const handleMouseUp = (upEvent: MouseEvent) => {
        if (!isDragging.current) return;
        isDragging.current = false;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);

        const delta = isRight ? startX - upEvent.clientX : upEvent.clientX - startX;
        const finalWidth = Math.min(Math.max(startWidth + delta, actualMinWidth), actualMaxWidth);
        if (sidebarRef.current) {
          sidebarRef.current.style.setProperty("--sidebar-width", `${finalWidth}px`);
        }
        setInternalWidth(finalWidth);
        onWidthChange?.(finalWidth);
        localStorage.setItem(`vela-resize-designer-${side}`, finalWidth.toString());
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },
    [currentWidth, isRight, actualMinWidth, actualMaxWidth, onWidthChange, side]
  );

  const [internalRailTab, setInternalRailTab] = React.useState<DesignerLeftRailTab>("layers");
  const [colorVariables, setColorVariables] = React.useState<ColorVariableItem[]>([]);
  const [themeSource, setThemeSource] = React.useState<string | null>(null);
  const [isLoadingTheme, setIsLoadingTheme] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [isAddingColor, setIsAddingColor] = React.useState(false);
  const [newColorName, setNewColorName] = React.useState("");
  const [newColorValue, setNewColorValue] = React.useState("#38bdf8");

  // Layers Tree State
  const [collapsedFrames, setCollapsedFrames] = React.useState<Set<string>>(new Set());
  const [hiddenFrames, setHiddenFrames] = React.useState<Set<string>>(new Set());

  // Components Library State
  const [components, setComponents] = React.useState<FlutterComponentItem[]>([]);
  const [isComponentsInitialized, setIsComponentsInitialized] = React.useState(false);
  const [isInitializingComponents, setIsInitializingComponents] = React.useState(false);
  const [copiedCompId, setCopiedCompId] = React.useState<string | null>(null);

  const detectedScreens = useWorkspaceStore((s) => s.detectedScreens) || [];
  const isScanningScreens = useWorkspaceStore((s) => s.isScanningScreens) || false;
  const scanScreens = useWorkspaceStore((s) => s.scanScreens);
  const projectPath = useWorkspaceStore((s) => s.projectPath);

  const refreshThemeVariables = React.useCallback(async () => {
    setIsLoadingTheme(true);
    try {
      const res = await loadFlutterThemeVariables();
      setColorVariables(res.variables);
      setThemeSource(res.sourceFile);
    } finally {
      setIsLoadingTheme(false);
    }
  }, []);

  // Load theme variables from Flutter project on mount
  React.useEffect(() => {
    refreshThemeVariables();
  }, [refreshThemeVariables]);

  // Check if components already exist on disk
  React.useEffect(() => {
    const checkComponents = async () => {
      const { projectPath } = useWorkspaceStore.getState();
      if (!projectPath) return;
      try {
        const { workspaceApi } = await import("../api/workspace.api");
        const resolved = resolveAbsoluteFilePath("lib/components/custom_button.dart", projectPath);
        await workspaceApi.readFile(resolved);
        // File exists on disk
        setComponents((prev) => {
          if (prev.some((c) => c.fileName === "custom_button.dart")) return prev;
          return [
            ...prev,
            {
              id: "comp-button",
              name: "CustomButton",
              fileName: "custom_button.dart",
              filePath: resolved,
              description: "Botón primario con icono y acción",
              type: "button",
            },
          ];
        });
        setIsComponentsInitialized(true);
      } catch {
        // Not yet initialized
      }
    };
    checkComponents();
  }, []);

  const activeRailTab = externalActiveRailTab ?? internalRailTab;
  const isLayersActive = activeRailTab === "layers" || activeRailTab === "files";

  const handleRailTabChange = (tab: DesignerLeftRailTab) => {
    setInternalRailTab(tab);
    onRailTabChange?.(tab);
    if (tab === "variables") {
      refreshThemeVariables();
    }
  };

  const toggleFrameCollapse = (id: string) => {
    setCollapsedFrames((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleFrameVisibility = (id: string) => {
    setHiddenFrames((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyColor = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1500);
  };

  const handleCopyComponentCode = (id: string, name: string) => {
    navigator.clipboard.writeText(`<${name} />`);
    setCopiedCompId(id);
    setTimeout(() => {
      setCopiedCompId((curr) => (curr === id ? null : curr));
    }, 1500);
  };

  const handleAddColor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColorName.trim()) return;
    const cleanName = newColorName.trim().replace(/^--/, "");
    const newItem: ColorVariableItem = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      value: newColorValue,
      description: "Variable añadida desde el Diseñador",
    };
    const updated = [...colorVariables, newItem];
    setColorVariables(updated);
    setNewColorName("");
    setIsAddingColor(false);

    // Save back to Flutter project file (lib/theme/app_colors.dart)
    const result = await saveFlutterThemeVariables(updated);
    if (result.success) {
      setThemeSource("lib/theme/app_colors.dart");
    }
  };

  // Iniciar biblioteca de componentes Flutter
  const handleInitComponents = async () => {
    setIsInitializingComponents(true);
    try {
      const { projectPath, addTab, setFileTree } = useWorkspaceStore.getState();
      const fileName = "custom_button.dart";
      const relativePath = `lib/components/${fileName}`;
      const resolvedPath = resolveAbsoluteFilePath(relativePath, projectPath);

      const buttonCode = `import 'package:flutter/material.dart';

class CustomButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final Color? color;

  const CustomButton({
    super.key,
    required this.label,
    this.onPressed,
    this.icon,
    this.color,
  });

  @override
  Widget build(BuildContext context) {
    return ElevatedButton.icon(
      onPressed: onPressed ?? () {},
      icon: Icon(icon ?? Icons.touch_app, size: 18),
      label: Text(label),
      style: ElevatedButton.styleFrom(
        backgroundColor: color,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
        ),
      ),
    );
  }
}
`;

      try {
        const { workspaceApi } = await import("../api/workspace.api");
        await workspaceApi.saveFile(resolvedPath, buttonCode);
        if (projectPath) {
          const tree = await workspaceApi.getDirectoryChildren(projectPath);
          setFileTree(tree);
        }
      } catch (err) {
        console.warn("Could not save component to disk:", err);
      }

      addTab({
        id: resolvedPath,
        name: fileName,
        path: resolvedPath,
        isActive: false,
        isModified: false,
        content: buttonCode,
      });

      const initialComp: FlutterComponentItem = {
        id: "comp-button",
        name: "CustomButton",
        fileName,
        filePath: resolvedPath,
        description: "Botón primario con icono y acción",
        type: "button",
      };

      setComponents([initialComp]);
      setIsComponentsInitialized(true);
    } finally {
      setIsInitializingComponents(false);
    }
  };

  // Right sidebar stays clean and simple
  if (isRight) {
    const rightSidebarContent = (
      <Sidebar
        ref={sidebarRef}
        side="right"
        variant={variant}
        collapsible={variant === "floating" ? "offcanvas" : "none"}
        data-side="right"
        style={{ "--sidebar-width": `${currentWidth}px` } as React.CSSProperties}
        className={cn(
          variant === "floating"
            ? "!absolute top-8 bottom-4 data-[side=right]:right-8 right-8 h-auto p-0 z-40 transition-none select-none [&_[data-slot=sidebar-inner]]:rounded-2xl [&_[data-slot=sidebar-inner]]:border [&_[data-slot=sidebar-inner]]:border-border/80 [&_[data-slot=sidebar-inner]]:bg-background/90 [&_[data-slot=sidebar-inner]]:backdrop-blur-xl [&_[data-slot=sidebar-inner]]:shadow-xl [&_[data-slot=sidebar-inner]]:ring-0"
            : "relative shrink-0 select-none z-20",
          !open && "hidden",
          className
        )}
        {...props}
      >
        {/* Resize Handle (Left edge) */}
        <div
          onMouseDown={handleMouseDown}
          className="absolute top-0 bottom-0 -left-1 w-2 cursor-col-resize z-50 flex items-center justify-center group"
          title="Arrastrar para redimensionar"
        >
          <div className="h-full w-0.5 bg-transparent group-hover:bg-primary/50 group-active:bg-primary transition-colors" />
        </div>

        {variant === "floating" && floatingHeader && (
          <div className="flex items-center justify-start gap-1 h-9 px-3 border-b border-border/50 shrink-0">
            {floatingHeader}
          </div>
        )}

        <SidebarHeader className="h-9 px-3 py-0 flex-row items-center justify-between shrink-0 gap-0">
          <div className="flex items-center gap-2 min-w-0">
            {icon || <FluentSettings className="size-3.5 text-primary shrink-0" />}
            <span className="text-xs font-semibold text-foreground truncate tracking-tight">
              {title || "Propiedades"}
            </span>
          </div>
        </SidebarHeader>

        <SidebarContent className="gap-0 overflow-hidden">
          <ScrollArea className="flex-1 min-h-0" viewportClassName="p-2">
            {children}
          </ScrollArea>
        </SidebarContent>
      </Sidebar>
    );

    if (variant === "floating") {
      if (!open) return null;
      return (
        <div className="contents [&_[data-slot=sidebar-gap]]:hidden">
          <SidebarProvider
            open={true}
            className="contents"
            style={{ "--sidebar-width": `${currentWidth}px` } as React.CSSProperties}
          >
            {rightSidebarContent}
          </SidebarProvider>
        </div>
      );
    }

    return rightSidebarContent;
  }

  // Left sidebar with Primary Rail (Screens / Capas / Componentes / Variables)
  const leftRailItems = [
    {
      id: "screens" as const,
      label: "Screens",
      description: "Pantallas detectadas en el proyecto",
      icon: FluentEditorLayout,
    },
    {
      id: "layers" as const,
      label: "Capas",
      description: "Árbol de capas y componentes",
      icon: FluentSymbolStructure,
    },
    {
      id: "components" as const,
      label: "Componentes",
      description: "Biblioteca de componentes Flutter",
      icon: FluentExtensions,
    },
    {
      id: "variables" as const,
      label: "Variables",
      description: "Variables de color",
      icon: FluentSymbolColor,
    },
  ];

  return (
    <Sidebar
      ref={sidebarRef}
      side="left"
      collapsible="none"
      data-side="left"
      style={{ "--sidebar-width": `${currentWidth}px` } as React.CSSProperties}
      className={cn(
        "relative shrink-0 flex-row select-none z-20",
        !open && "hidden",
        className
      )}
      {...props}
    >
      {/* Resize Handle (Right edge) */}
      <div
        onMouseDown={handleMouseDown}
        className="absolute top-0 bottom-0 -right-1 w-2 cursor-col-resize z-50 flex items-center justify-center group"
        title="Arrastrar para redimensionar"
      >
        <div className="h-full w-0.5 bg-transparent group-hover:bg-primary/50 group-active:bg-primary transition-colors" />
      </div>
      {/* ── Left Primary Rail ── */}
      <div className="flex h-full w-12 shrink-0 flex-col items-center justify-between bg-sidebar py-3 px-1.5 select-none">
        <div className="flex flex-col items-center gap-1.5 w-full">
          {leftRailItems.map(({ id, label, description, icon: Icon }) => {
            const isActive = id === "layers" ? isLayersActive : activeRailTab === id;
            return (
              <div
                key={id}
                className="group/nav relative flex items-center justify-center w-full"
              >
                {/* Active indicator pill */}
                <span
                  className={cn(
                    "absolute left-0 top-1/2 -translate-y-1/2 w-[2.5px] rounded-full transition-all duration-150",
                    isActive
                      ? "h-3.5 bg-primary group-hover/nav:h-4"
                      : "h-0 bg-transparent"
                  )}
                  aria-hidden="true"
                />

                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        className={cn(
                          "group/btn relative flex size-7 items-center justify-center rounded-md outline-none transition-all duration-150 ease-out",
                          "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:scale-95",
                          isActive
                            ? "text-sidebar-accent-foreground bg-sidebar-accent shadow-xs"
                            : "text-muted-foreground"
                        )}
                        onClick={() => handleRailTabChange(id)}
                      >
                        <Icon className="size-4 shrink-0" />
                      </button>
                    }
                  />
                  <TooltipContent side="right" sideOffset={12}>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-semibold">{label}</span>
                      <span className="text-[10px] text-muted-foreground">{description}</span>
                    </div>
                  </TooltipContent>
                </Tooltip>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Right Content Pane ── */}
      <div className="flex flex-1 min-w-0 flex-col h-full bg-sidebar overflow-hidden">
        {/* Pane Header */}
        <div className="h-9 px-3 flex flex-row items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {isLayersActive ? (
              <>
                <FluentSymbolStructure className="size-3.5 text-primary shrink-0" />
                <span className="text-xs font-semibold text-foreground truncate tracking-tight">
                  Capas y Widgets
                </span>
              </>
            ) : activeRailTab === "screens" ? (
              <>
                <FluentEditorLayout className="size-3.5 text-primary shrink-0" />
                <span className="text-xs font-semibold text-foreground truncate tracking-tight">
                  Screens ({detectedScreens.length})
                </span>
              </>
            ) : activeRailTab === "components" ? (
              <>
                <FluentExtensions className="size-3.5 text-primary shrink-0" />
                <span className="text-xs font-semibold text-foreground truncate tracking-tight">
                  Componentes
                </span>
              </>
            ) : (
              <>
                <FluentSymbolColor className="size-3.5 text-primary shrink-0" />
                <span className="text-xs font-semibold text-foreground truncate tracking-tight">
                  Variables de Color
                </span>
              </>
            )}
          </div>

          {onToggleMinimize && (
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={onToggleMinimize}
              title="Minimizar panel"
              className="size-6 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <FluentSidebarLeftCollapse className="size-3.5" />
            </Button>
          )}
        </div>

        {/* Pane Content with ScrollArea */}
        <ScrollArea className="flex-1 min-h-0" viewportClassName="p-2.5">
          <div className="space-y-4">
            {children ? (
              children
            ) : isLayersActive ? (
              /* ── Árbol de Capas / Componentes en Canvas ── */
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                    Árbol de Capas ({frames.length})
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground/80 bg-muted/60 px-1.5 py-0.5 rounded">
                    Canvas
                  </span>
                </div>

                {frames.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-6 text-center border border-dashed border-sidebar-border/80 rounded-lg bg-sidebar-accent/10 space-y-2">
                    <div className="size-8 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <FluentSymbolStructure className="size-4" />
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs font-medium text-foreground">Sin capas en el canvas</span>
                      <p className="text-[10px] text-muted-foreground leading-normal">
                        Añade un marco usando la herramienta Marco (F) para visualizar su árbol de componentes.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {frames.map((frame) => {
                      const isSelected = frame.id === selectedFrameId;
                      const isCollapsed = collapsedFrames.has(frame.id);
                      const isHidden = hiddenFrames.has(frame.id);

                      return (
                        <div key={frame.id} className="space-y-1">
                          {/* Frame Root Item */}
                          <div
                            onClick={() => onSelectFrameId?.(frame.id)}
                            className={cn(
                              "group w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-colors border cursor-pointer select-none",
                              isSelected
                                ? "bg-sidebar-accent border-sidebar-border text-sidebar-accent-foreground font-medium shadow-xs"
                                : "border-transparent hover:bg-sidebar-accent/50 text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFrameCollapse(frame.id);
                                }}
                                className="size-4 flex items-center justify-center rounded hover:bg-muted text-muted-foreground shrink-0"
                              >
                                {isCollapsed ? (
                                  <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
                                ) : (
                                  <HugeiconsIcon icon={ArrowDown01Icon} className="size-3" />
                                )}
                              </button>
                              <FluentEditorLayout className="size-3.5 shrink-0 text-primary" />
                              <span className="text-xs truncate font-medium">{frame.name}</span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[10px] font-mono text-muted-foreground/70 group-hover:hidden">
                                {frame.width}×{frame.height}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFrameVisibility(frame.id);
                                }}
                                className="hidden group-hover:flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                title={isHidden ? "Mostrar marco" : "Ocultar marco"}
                              >
                                {isHidden ? (
                                  <HugeiconsIcon icon={EyeOffIcon} className="size-3 text-muted-foreground/60" />
                                ) : (
                                  <HugeiconsIcon icon={EyeIcon} className="size-3" />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Widget Layer Subtree */}
                          {!isCollapsed && (
                            <div className="ml-3 pl-2.5 border-l border-sidebar-border/60 space-y-0.5 pt-0.5">
                              {/* Screen Root Widget */}
                              <LayerTreeRow
                                icon={FluentLayout}
                                name="Scaffold"
                                tag={frame.screenLayout || "Root"}
                                onClick={() => onSelectFrameId?.(frame.id)}
                                isSelected={isSelected && !selectedElementId}
                              />

                              {/* Primary Layout Container (if declared) */}
                              {frame.layoutFlow && frame.layoutFlow !== "none" && (
                                <div className="ml-2.5 pl-2 border-l border-sidebar-border/40 space-y-0.5">
                                  <LayerTreeRow
                                    icon={FluentSplitHorizontal}
                                    name={
                                      frame.layoutFlow === "horizontal"
                                        ? "Row"
                                        : frame.layoutFlow === "wrap"
                                          ? "Wrap"
                                          : "Column"
                                    }
                                    tag="Layout"
                                    onClick={() => onSelectFrameId?.(frame.id)}
                                  />
                                </div>
                              )}

                              {/* Declared widget elements placed on the frame */}
                              {frame.elements && frame.elements.length > 0 ? (
                                <div className="ml-2.5 pl-2 border-l border-sidebar-border/40 space-y-0.5 pt-0.5">
                                  {frame.elements.map((el) => {
                                    const isSelectedEl = el.id === selectedElementId;
                                    return (
                                      <div
                                        key={el.id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onSelectFrameId?.(frame.id);
                                          onSelectElementId?.(el.id);
                                        }}
                                        className={cn(
                                          "group/el flex items-center justify-between py-1 px-1.5 rounded text-[11px] cursor-pointer transition-colors select-none",
                                          isSelectedEl
                                            ? "bg-primary/15 text-primary font-medium"
                                            : "hover:bg-sidebar-accent/50 text-muted-foreground hover:text-foreground"
                                        )}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          {el.type === "button" ? (
                                            <FluentSymbolEvent className="size-3 text-primary shrink-0" />
                                          ) : el.type === "text" ? (
                                            <FluentSymbolString className="size-3 text-sky-400 shrink-0" />
                                          ) : el.type === "card" ? (
                                            <FluentSymbolClass className="size-3 text-amber-400 shrink-0" />
                                          ) : el.type === "input" ? (
                                            <FluentSymbolField className="size-3 text-emerald-400 shrink-0" />
                                          ) : (
                                            <FluentSymbolMisc className="size-3 text-purple-400 shrink-0" />
                                          )}
                                          <span className="truncate">{el.label || el.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            title={el.isVisible === false ? "Mostrar elemento" : "Ocultar elemento"}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onUpdateElement?.(frame.id, {
                                                ...el,
                                                isVisible: el.isVisible === false ? true : false,
                                              });
                                            }}
                                            className={cn(
                                              "size-4 items-center justify-center rounded hover:bg-sidebar-accent text-muted-foreground transition-colors",
                                              el.isVisible === false ? "flex text-destructive" : "hidden group-hover/el:flex"
                                            )}
                                          >
                                            {el.isVisible === false ? <HugeiconsIcon icon={EyeOffIcon} className="size-2.5" /> : <HugeiconsIcon icon={EyeIcon} className="size-2.5" />}
                                          </button>
                                          <button
                                            type="button"
                                            title={el.isLocked ? "Desbloquear elemento" : "Bloquear elemento"}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onUpdateElement?.(frame.id, {
                                                ...el,
                                                isLocked: !el.isLocked,
                                              });
                                            }}
                                            className={cn(
                                              "size-4 items-center justify-center rounded hover:bg-sidebar-accent text-muted-foreground transition-colors",
                                              el.isLocked ? "flex text-amber-500" : "hidden group-hover/el:flex"
                                            )}
                                          >
                                            {el.isLocked ? <FluentLock className="size-2.5" /> : <FluentUnlock className="size-2.5" />}
                                          </button>
                                          <span className="text-[9px] font-mono text-muted-foreground/50">
                                            {el.x},{el.y}
                                          </span>
                                          {onDeleteElement && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onDeleteElement(frame.id, el.id);
                                              }}
                                              title="Eliminar elemento"
                                              className="hidden group-hover/el:flex size-4 items-center justify-center rounded hover:bg-destructive/10 hover:text-destructive text-muted-foreground transition-colors"
                                            >
                                              <HugeiconsIcon icon={MinusSignIcon} className="size-2.5" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="ml-2.5 pl-2 py-1 text-[10px] text-muted-foreground/50 italic">
                                  Sin widgets declarados
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : activeRailTab === "screens" ? (
              /* ── Pantallas Detectadas en el Proyecto ── */
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                    Pantallas ({detectedScreens.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => scanScreens()}
                    disabled={!projectPath || isScanningScreens}
                    title="Re-escanear pantallas del proyecto"
                    className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <FluentRefresh className={cn("size-3", isScanningScreens && "animate-spin")} />
                    <span>Escanear</span>
                  </button>
                </div>

                {!projectPath ? (
                  <div className="flex flex-col items-center justify-center p-6 text-center border border-dashed border-sidebar-border/80 rounded-lg bg-sidebar-accent/10 space-y-2">
                    <div className="size-8 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <FluentEditorLayout className="size-4" />
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs font-medium text-foreground">Sin proyecto abierto</span>
                      <p className="text-[10px] text-muted-foreground leading-normal">
                        Abre un proyecto Flutter para detectar sus pantallas.
                      </p>
                    </div>
                  </div>
                ) : isScanningScreens && detectedScreens.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-6 text-center text-[11px] text-muted-foreground animate-pulse">
                    Escaneando pantallas en lib/...
                  </div>
                ) : detectedScreens.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-6 text-center border border-dashed border-sidebar-border/80 rounded-lg bg-sidebar-accent/10 space-y-2">
                    <div className="size-8 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <FluentEditorLayout className="size-4" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-xs font-medium text-foreground">Sin pantallas detectadas</span>
                      <p className="text-[10px] text-muted-foreground leading-normal">
                        No se encontraron pantallas con Scaffold o registradas en el router dentro de lib/.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {detectedScreens.map((screen) => {
                      const matchedFrame = frames.find(
                        (f) =>
                          f.id === screen.id ||
                          f.filePath === screen.filePath ||
                          f.fileName === screen.fileName
                      );
                      const isSelected =
                        selectedFrameId === screen.id ||
                        (matchedFrame && selectedFrameId === matchedFrame.id);

                      return (
                        <button
                          key={screen.id}
                          type="button"
                          onClick={() => onSelectFrameId?.(matchedFrame?.id || screen.id)}
                          className={cn(
                            "w-full flex flex-col gap-1 p-2 rounded-lg border text-left transition-all cursor-pointer group",
                            isSelected
                              ? "border-primary/50 bg-primary/10"
                              : "border-sidebar-border/60 bg-sidebar-accent/15 hover:bg-sidebar-accent/40"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FluentEditorLayout
                                className={cn(
                                  "size-3.5 shrink-0",
                                  isSelected ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                                )}
                              />
                              <span className="text-xs font-medium text-foreground truncate">
                                {screen.name}
                              </span>
                            </div>
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-muted/70 text-muted-foreground shrink-0">
                              {screen.elements.length}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 w-full pl-5">
                            <span className="text-[10px] font-mono text-muted-foreground truncate">
                              {screen.relativePath}
                            </span>
                            <span className="text-[9px] text-muted-foreground/70 shrink-0">
                              {screen.widgetType}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : activeRailTab === "components" ? (
              /* ── Biblioteca de Componentes UI (Arrastrar y Soltar) ── */
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                      Componentes UI ({DRAGGABLE_COMPONENTS.length})
                    </span>
                    <span className="text-[9px] font-mono text-muted-foreground/80 bg-muted/60 px-1.5 py-0.5 rounded">
                      Arrastrar al Marco
                    </span>
                  </div>
                  <p className="text-[10px] text-muted-foreground px-1 leading-tight">
                    Arrastra cualquier componente dentro de una pantalla para posicionarlo libremente.
                  </p>
                </div>

                {/* Draggable components list */}
                <div className="space-y-1.5">
                  {DRAGGABLE_COMPONENTS.map((comp) => {
                    const CompIcon = comp.icon;
                    return (
                      <div
                        key={comp.type}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            "application/vela-component",
                            JSON.stringify({
                              type: comp.type,
                              name: comp.name,
                              label: comp.label,
                              width: comp.width,
                              height: comp.height,
                            })
                          );
                          e.dataTransfer.effectAllowed = "copy";
                        }}
                        className="group flex items-center justify-between p-2 rounded-lg border border-sidebar-border/60 bg-sidebar-accent/20 hover:bg-sidebar-accent/50 hover:border-primary/40 cursor-grab active:cursor-grabbing transition-all select-none"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <HugeiconsIcon icon={DragDropVerticalIcon} className="size-3 text-muted-foreground/40 group-hover:text-muted-foreground shrink-0" />
                          <div className="size-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <CompIcon className="size-3.5" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-medium text-foreground truncate">
                                {comp.name}
                              </span>
                              <span className="text-[9px] font-mono text-muted-foreground/60 px-1 py-0.2 bg-muted/40 rounded">
                                {comp.badge}
                              </span>
                            </div>
                            <span className="text-[10px] text-muted-foreground truncate">
                              {comp.description}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const targetFrameId = selectedFrameId || (frames.length > 0 ? frames[0].id : "");
                            if (targetFrameId) {
                              onAddElementToFrame?.(targetFrameId, {
                                type: comp.type,
                                name: comp.name,
                                label: comp.label,
                                x: 40,
                                y: 80,
                                width: comp.width,
                                height: comp.height,
                              });
                            }
                          }}
                          title="Añadir a la pantalla activa"
                          className="size-6 flex items-center justify-center rounded text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors shrink-0"
                        >
                          <FluentAdd className="size-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Reusable Code Files (lib/components) */}
                <div className="pt-2 border-t border-sidebar-border/60 space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                      Archivos Flutter (lib/components)
                    </span>
                  </div>

                  {!isComponentsInitialized && components.length === 0 ? (
                    <div className="p-3 border border-sidebar-border/60 rounded-lg bg-sidebar-accent/10 space-y-2 text-center">
                      <span className="text-xs font-medium text-foreground block">
                        Código Reutilizable
                      </span>
                      <p className="text-[10px] text-muted-foreground leading-normal">
                        Crea archivos .dart en lib/components/ para tus widgets.
                      </p>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={handleInitComponents}
                        disabled={isInitializingComponents}
                        className="w-full text-xs h-6 font-medium gap-1"
                      >
                        {isInitializingComponents ? (
                          <FluentRefresh className="size-3 animate-spin" />
                        ) : (
                          <FluentSymbolMisc className="size-3" />
                        )}
                        Crear archivo inicial
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {components.map((comp) => {
                        const isCopied = copiedCompId === comp.id;
                        return (
                          <div
                            key={comp.id}
                            className="group flex flex-col p-2 rounded-lg border border-sidebar-border/60 bg-sidebar-accent/20 hover:bg-sidebar-accent/40 transition-colors space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <FluentExtensions className="size-3 text-primary shrink-0" />
                                <span className="text-xs font-medium text-foreground truncate">
                                  {comp.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleCopyComponentCode(comp.id, comp.name)}
                                  title="Copiar etiqueta del widget"
                                  className="size-5 flex items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                >
                                  {isCopied ? (
                                    <HugeiconsIcon icon={Tick02Icon} className="size-3 text-emerald-500" />
                                  ) : (
                                    <HugeiconsIcon icon={Copy01Icon} className="size-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                            <span className="text-[9px] font-mono text-muted-foreground/60 truncate">
                              lib/components/{comp.fileName}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* ── Variables de Color View ── */
              <div className="space-y-3">
                {/* Header / Add button / Refresh button */}
                <div className="flex items-center justify-between px-1">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                      Variables Flutter ({colorVariables.length})
                    </span>
                    {themeSource && (
                      <span
                        title={`Origen: ${themeSource}`}
                        className="text-[9px] font-mono text-muted-foreground/70 truncate max-w-[130px]"
                      >
                        {themeSource}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={refreshThemeVariables}
                      disabled={isLoadingTheme}
                      title="Recargar variables desde el código Flutter"
                      className="size-5 text-muted-foreground hover:text-foreground"
                    >
                      <FluentRefresh
                        className={cn("size-3", isLoadingTheme && "animate-spin text-primary")}
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setIsAddingColor((v) => !v)}
                      title="Añadir variable de color a Flutter"
                      className="size-5 text-muted-foreground hover:text-foreground"
                    >
                      <FluentAdd className="size-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Inline Add Color Form */}
                {isAddingColor && (
                  <form
                    onSubmit={handleAddColor}
                    className="p-2 rounded-lg border border-sidebar-border bg-sidebar-accent/30 space-y-2 animate-in fade-in-0 duration-150"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={newColorValue}
                        onChange={(e) => setNewColorValue(e.target.value)}
                        className="size-6 rounded cursor-pointer border border-border/60 bg-transparent p-0 shrink-0"
                        title="Seleccionar color"
                      />
                      <input
                        type="text"
                        placeholder="nombre-variable"
                        value={newColorName}
                        onChange={(e) => setNewColorName(e.target.value)}
                        className="flex-1 min-w-0 h-6 px-1.5 text-xs bg-background border border-border rounded outline-none focus:border-primary text-foreground"
                        autoFocus
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setIsAddingColor(false)}
                        className="h-5 px-1.5 text-[10px]"
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        variant="default"
                        size="xs"
                        className="h-5 px-2 text-[10px]"
                      >
                        Guardar
                      </Button>
                    </div>
                  </form>
                )}

                {/* Color Variables List */}
                <div className="space-y-1">
                  {colorVariables.map((color) => {
                    const isCopied = copiedId === color.id;
                    return (
                      <div
                        key={color.id}
                        className="group flex items-center justify-between p-1.5 rounded-lg border border-transparent hover:border-sidebar-border/60 hover:bg-sidebar-accent/50 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {/* Color swatch */}
                          <div
                            className="size-4 rounded-full border border-black/20 dark:border-white/20 shrink-0 shadow-xs"
                            style={{ backgroundColor: color.value }}
                            title={color.value}
                          />
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-mono text-foreground truncate">
                              {color.name}
                            </span>
                            {color.description && (
                              <span className="text-[9px] text-muted-foreground/60 truncate">
                                {color.description}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Value + Copy */}
                        <button
                          type="button"
                          onClick={() => handleCopyColor(color.id, color.value)}
                          title="Copiar valor hexadecimal"
                          className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted/60 transition-colors shrink-0"
                        >
                          <span>{color.value}</span>
                          {isCopied ? (
                            <HugeiconsIcon icon={Tick02Icon} className="size-2.5 text-emerald-500" />
                          ) : (
                            <HugeiconsIcon icon={Copy01Icon} className="size-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </Sidebar>
  );
}
