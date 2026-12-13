import * as React from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AndroidIcon,
  AppleIcon,
  ArrowRight02Icon,
  ComputerIcon,
  Globe02Icon,
  LaptopIcon,
  Loading03Icon,
  SlidersHorizontalIcon,
  Tick02Icon,
  WindowsNewIcon,
} from "@hugeicons/core-free-icons";
import { FluentFolder, FluentLayout } from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { HubProject, PlatformId } from "./hub-projects-view";

const PROJECT_NAME_REGEX = /^[a-z][a-z0-9_]*$/;

export interface FlutterSdkInfo {
  path: string;
  version: string;
  channel: string;
  label: string;
}

const PLATFORMS = [
  { id: "android", label: "Android", icon: AndroidIcon },
  { id: "ios", label: "iOS", icon: AppleIcon },
  { id: "web", label: "Web", icon: Globe02Icon },
  { id: "macos", label: "macOS", icon: LaptopIcon },
  { id: "windows", label: "Windows", icon: WindowsNewIcon },
  { id: "linux", label: "Linux", icon: ComputerIcon },
] as const satisfies readonly {
  id: PlatformId;
  label: string;
  icon: typeof AndroidIcon;
}[];

type StarterTemplateId = "blank" | "tabs" | "auth" | "gorouter";

const TEMPLATES: {
  id: StarterTemplateId;
  flutterTemplate: "empty" | "app";
  name: string;
  desc: string;
  recommended?: boolean;
}[] = [
  {
    id: "blank",
    flutterTemplate: "empty",
    name: "En blanco (Blank)",
    desc: "App limpia con main.dart básico y MaterialApp lista.",
    recommended: true,
  },
  {
    id: "tabs",
    flutterTemplate: "app",
    name: "Navegación (Tabs)",
    desc: "MaterialApp con BottomNavigationBar y 3 pantallas.",
  },
  {
    id: "auth",
    flutterTemplate: "app",
    name: "Login + Auth",
    desc: "Flujo con pantalla de inicio, login y home configurado.",
  },
  {
    id: "gorouter",
    flutterTemplate: "app",
    name: "Estructura GoRouter",
    desc: "Arquitectura escalable lista con go_router y gestión de rutas.",
  },
];

function TemplatePreview({ id }: { id: StarterTemplateId }) {
  if (id === "blank") {
    return (
      <svg
        viewBox="0 0 64 96"
        className="h-24 w-16 text-muted-foreground/60"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="10"
          y="6"
          width="44"
          height="84"
          rx="8"
          stroke="currentColor"
          strokeWidth="2"
        />
        <rect
          x="24"
          y="11"
          width="16"
          height="3"
          rx="1.5"
          fill="currentColor"
          opacity="0.5"
        />
      </svg>
    );
  }

  if (id === "tabs") {
    return (
      <svg
        viewBox="0 0 64 96"
        className="h-24 w-16 text-muted-foreground/60"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="10"
          y="6"
          width="44"
          height="84"
          rx="8"
          stroke="currentColor"
          strokeWidth="2"
        />
        <rect
          x="24"
          y="11"
          width="16"
          height="3"
          rx="1.5"
          fill="currentColor"
          opacity="0.5"
        />
        <line
          x1="11"
          y1="74"
          x2="53"
          y2="74"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity="0.5"
        />
        <rect x="17" y="79" width="6" height="6" rx="1.5" className="fill-primary" />
        <rect x="29" y="79" width="6" height="6" rx="1.5" fill="currentColor" opacity="0.45" />
        <rect x="41" y="79" width="6" height="6" rx="1.5" fill="currentColor" opacity="0.45" />
      </svg>
    );
  }

  if (id === "auth") {
    return (
      <svg
        viewBox="0 0 64 96"
        className="h-24 w-16 text-muted-foreground/60"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="10"
          y="6"
          width="44"
          height="84"
          rx="8"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="32" cy="28" r="7" fill="currentColor" opacity="0.35" />
        <rect
          x="17"
          y="43"
          width="30"
          height="7"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity="0.6"
        />
        <rect
          x="17"
          y="55"
          width="30"
          height="7"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity="0.6"
        />
        <rect x="17" y="68" width="30" height="8" rx="3" fill="currentColor" opacity="0.55" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 112 96"
      className="h-24 w-28 text-muted-foreground/60"
      fill="none"
      aria-hidden="true"
    >
      <rect x="4" y="28" width="24" height="40" rx="4" stroke="currentColor" strokeWidth="1.75" />
      <rect x="42" y="26" width="26" height="44" rx="4" stroke="currentColor" strokeWidth="1.75" />
      <rect x="47" y="34" width="16" height="4" rx="1.5" fill="currentColor" opacity="0.5" />
      <rect x="47" y="42" width="16" height="4" rx="1.5" fill="currentColor" opacity="0.35" />
      <rect x="84" y="10" width="24" height="34" rx="4" stroke="currentColor" strokeWidth="1.75" />
      <rect x="84" y="52" width="24" height="34" rx="4" stroke="currentColor" strokeWidth="1.75" />
      <path d="M28 48H42" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
      <path d="M68 42H76V27H84" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
      <path d="M68 54H76V69H84" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
    </svg>
  );
}

function getProjectNameError(raw: string): string | null {
  if (!raw) return null;
  if (/\s/.test(raw)) return "No se permiten espacios; usa guiones bajos (_).";
  if (/[A-Z]/.test(raw)) return "Usa solo letras minúsculas.";
  if (/^[0-9_]/.test(raw)) return "Debe comenzar con una letra minúscula.";
  if (!PROJECT_NAME_REGEX.test(raw)) {
    return "Solo se permiten minúsculas, números y guiones bajos.";
  }
  return null;
}

interface HubNewProjectWizardProps {
  sdks: FlutterSdkInfo[];
  isDetectingSdks: boolean;
  onBack: () => void;
  onCreated?: (project: HubProject) => void;
}

export function HubNewProjectWizard({
  sdks,
  isDetectingSdks,
  onBack,
  onCreated,
}: HubNewProjectWizardProps) {
  const [projectName, setProjectName] = React.useState("");
  const [projectPath, setProjectPath] = React.useState("~/Proyectos/Flutter");
  const [org, setOrg] = React.useState("com.velastudio");
  const [platforms, setPlatforms] = React.useState<PlatformId[]>([
    "android",
    "ios",
  ]);
  const [selectedSdkPath, setSelectedSdkPath] = React.useState<string>("");
  const [template, setTemplate] = React.useState<StarterTemplateId>("blank");
  const [isCreating, setIsCreating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const selectedSdk = sdks.find((s) => s.path === selectedSdkPath) ?? sdks[0];
  const nameError = getProjectNameError(projectName);
  const isNameValid = projectName.length > 0 && nameError === null;
  const cleanOrg = org.trim().replace(/\.+$/, "") || "com.velastudio";
  const previewName = projectName.trim() || "mi_primera_app";
  const packageIdPreview = `${cleanOrg}.${previewName}`;
  const cleanBasePath =
    projectPath.trim().replace(/[/\\]+$/, "") || "~/Proyectos/Flutter";
  const selectedTemplate =
    TEMPLATES.find((t) => t.id === template) ?? TEMPLATES[0];

  const togglePlatform = (id: PlatformId) => {
    setPlatforms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBrowseFolder = async () => {
    try {
      const selected = await openDialog({ directory: true, multiple: false });
      if (typeof selected === "string" && selected) {
        setProjectPath(selected);
      }
    } catch {
      // Ignored when running outside Tauri dialog context
    }
  };

  const canCreate = !isCreating && isNameValid && platforms.length > 0;

  const handleCreate = async () => {
    if (!canCreate) return;
    setIsCreating(true);
    setError(null);
    try {
      const createdPath = await invoke<string>("create_flutter_project", {
        projectPath: cleanBasePath,
        projectName,
        template: selectedTemplate.flutterTemplate,
        platforms,
        org: cleanOrg,
        initGit: true,
        includeTests: true,
        flutterBin: selectedSdk?.path || undefined,
        starterKit: template,
      });

      onCreated?.({
        id: crypto.randomUUID(),
        name: projectName,
        path: createdPath || `${cleanBasePath}/${projectName}`,
        hasGit: true,
        platforms,
        flutterVersion: selectedSdk?.version ?? "Local",
        modifiedAt: "Ahora",
      });
    } catch (err) {
      setError(String(err));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden select-none">
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-2 lg:divide-x lg:divide-border/50">
        {/* Columna Izquierda: Configuración del proyecto */}
        <section className="flex flex-col gap-5 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <HugeiconsIcon
              icon={SlidersHorizontalIcon}
              strokeWidth={2}
              className="size-4 text-muted-foreground"
            />
            <h2>Configuración del proyecto</h2>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hub-project-name" className="text-xs font-medium">
              Nombre del proyecto
            </Label>
            <Input
              id="hub-project-name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="mi_primera_app"
              aria-invalid={nameError !== null}
              autoFocus
              className="h-9 rounded-lg text-xs md:text-xs"
            />
            <p
              className={cn(
                "text-[11px]",
                nameError ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {nameError ??
                "Solo minúsculas, números y guiones bajos (snake_case)"}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hub-project-path" className="text-xs font-medium">
              Ubicación
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="hub-project-path"
                value={projectPath}
                onChange={(e) => setProjectPath(e.target.value)}
                placeholder="~/Proyectos/Flutter"
                className="h-9 flex-1 rounded-lg text-xs md:text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleBrowseFolder}
                className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-lg px-3 text-xs"
              >
                <FluentFolder className="size-3.5" />
                <span>Examinar...</span>
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hub-project-org" className="text-xs font-medium">
              ID de organización
            </Label>
            <Input
              id="hub-project-org"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="com.miempresa"
              className="h-9 rounded-lg text-xs md:text-xs"
            />
            <p className="truncate text-[11px] text-muted-foreground">
              Identificador único:{" "}
              <span className="font-mono text-foreground/80">
                {packageIdPreview}
              </span>
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium">
                Plataformas de destino
              </Label>
              {platforms.length === 0 && (
                <span className="text-[11px] text-destructive">
                  Selecciona al menos una
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PLATFORMS.map(({ id, label, icon }) => {
                const isSelected = platforms.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => togglePlatform(id)}
                    className={cn(
                      "flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                      isSelected
                        ? "border-primary/50 bg-primary/12 text-foreground"
                        : "border-border/60 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/40 bg-transparent",
                      )}
                    >
                      {isSelected && (
                        <HugeiconsIcon
                          icon={Tick02Icon}
                          strokeWidth={2.5}
                          className="size-2.5!"
                        />
                      )}
                    </span>
                    <HugeiconsIcon
                      icon={icon}
                      strokeWidth={1.8}
                      className="size-3.5 shrink-0"
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Versión del SDK</Label>
            <Select
              value={selectedSdk?.path ?? ""}
              disabled={isDetectingSdks || sdks.length === 0}
              onValueChange={(value) => {
                if (value) setSelectedSdkPath(value);
              }}
            >
              <SelectTrigger className="h-9 w-full cursor-pointer rounded-lg text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      isDetectingSdks
                        ? "bg-muted-foreground/50"
                        : selectedSdk
                          ? "bg-emerald-500"
                          : "bg-amber-500",
                    )}
                  />
                  <SelectValue>
                    {isDetectingSdks
                      ? "Detectando Flutter SDK..."
                      : (selectedSdk?.label ?? "Flutter SDK no detectado")}
                  </SelectValue>
                </div>
              </SelectTrigger>
              <SelectContent>
                {sdks.map((sdk) => (
                  <SelectItem
                    key={sdk.path}
                    value={sdk.path}
                    className="cursor-pointer text-xs"
                  >
                    {sdk.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </section>

        {/* Columna Derecha: Plantillas / Starter Kit */}
        <section className="flex flex-col gap-5 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <FluentLayout className="size-4 text-muted-foreground" />
            <h2>Selecciona una plantilla</h2>
          </div>

          <div
            role="radiogroup"
            aria-label="Plantilla de proyecto"
            className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {TEMPLATES.map((item) => {
              const isSelected = template === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setTemplate(item.id)}
                  className={cn(
                    "relative flex cursor-pointer flex-col justify-between gap-4 rounded-xl border p-4 text-left transition-colors",
                    isSelected
                      ? "border-primary/60 bg-primary/10"
                      : "border-border/60 bg-muted/20 hover:border-border hover:bg-muted/35",
                  )}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground"
                    >
                      <HugeiconsIcon
                        icon={Tick02Icon}
                        strokeWidth={2.5}
                        className="size-3"
                      />
                    </span>
                  )}

                  <div className="flex flex-1 items-center justify-center py-2">
                    <TemplatePreview id={item.id} />
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-foreground">
                      {item.name}
                    </div>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                    {item.recommended && (
                      <span className="mt-1.5 inline-flex rounded-md bg-primary/20 px-2 py-0.5 text-[10px] font-medium text-primary">
                        Recomendado
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Barra Inferior */}
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border/60 px-6 py-3">
        <div className="min-w-0 flex-1">
          {error && (
            <p className="truncate text-xs text-destructive" title={error}>
              {error}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBack}
            disabled={isCreating}
            className="h-8 cursor-pointer rounded-lg px-4 text-xs"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleCreate}
            disabled={!canCreate}
            className="h-8 cursor-pointer gap-1.5 rounded-lg px-4 text-xs"
          >
            {isCreating ? (
              <>
                <HugeiconsIcon
                  icon={Loading03Icon}
                  strokeWidth={2}
                  className="size-3.5 animate-spin"
                />
                <span>Creando...</span>
              </>
            ) : (
              <>
                <span>Crear proyecto</span>
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={2}
                  className="size-3.5"
                />
              </>
            )}
          </Button>
        </div>
      </footer>
    </div>
  );
}
