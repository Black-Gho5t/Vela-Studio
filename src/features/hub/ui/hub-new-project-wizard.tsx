import * as React from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Loading03Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import {
  FluentExtensions,
  FluentFolder,
  FluentLayout,
  FluentNewFile,
  FluentSymbolNamespace,
  FluentSymbolStructure,
} from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { HubProject, PlatformId } from "./hub-projects-view";

const TEMPLATES = [
  {
    id: "app",
    name: "Application",
    desc: "App Flutter estándar con ejemplo",
    Icon: FluentLayout,
    supportsPlatforms: true,
  },
  {
    id: "empty",
    name: "Empty App",
    desc: "Sin código de ejemplo ni boilerplate",
    Icon: FluentNewFile,
    supportsPlatforms: true,
  },
  {
    id: "package",
    name: "Package",
    desc: "Código Dart reutilizable",
    Icon: FluentSymbolNamespace,
    supportsPlatforms: false,
  },
  {
    id: "plugin",
    name: "Plugin",
    desc: "Paquete con puentes nativos",
    Icon: FluentExtensions,
    supportsPlatforms: true,
  },
  {
    id: "module",
    name: "Module",
    desc: "Módulo embebible en apps nativas",
    Icon: FluentSymbolStructure,
    supportsPlatforms: false,
  },
] as const;

type TemplateId = (typeof TEMPLATES)[number]["id"];

const PLATFORMS: { id: PlatformId; label: string }[] = [
  { id: "ios", label: "iOS" },
  { id: "android", label: "Android" },
  { id: "web", label: "Web" },
  { id: "macos", label: "macOS" },
  { id: "windows", label: "Windows" },
  { id: "linux", label: "Linux" },
];

function toFlutterPackageName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/^_+|_+$/g, "");
  if (!cleaned) return "untitled_app";
  return /^[0-9]/.test(cleaned) ? `app_${cleaned}` : cleaned;
}

function OptionSwitch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0 space-y-0.5">
        <div className="text-xs font-medium text-foreground">{label}</div>
        <div className="text-[11px] text-muted-foreground">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          checked ? "bg-primary" : "bg-muted-foreground/30",
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block size-4 rounded-full bg-background shadow-xs transition-transform",
            checked ? "translate-x-4" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}

interface HubNewProjectWizardProps {
  onBack: () => void;
  onCreated?: (project: HubProject) => void;
}

export function HubNewProjectWizard({
  onBack,
  onCreated,
}: HubNewProjectWizardProps) {
  const [template, setTemplate] = React.useState<TemplateId>("app");
  const [projectName, setProjectName] = React.useState("");
  const [projectPath, setProjectPath] = React.useState("~/Projects");
  const [org, setOrg] = React.useState("com.example");
  const [platforms, setPlatforms] = React.useState<PlatformId[]>([
    "ios",
    "android",
    "web",
  ]);
  const [initGit, setInitGit] = React.useState(true);
  const [includeTests, setIncludeTests] = React.useState(true);
  const [advancedOpen, setAdvancedOpen] = React.useState(false);
  const [description, setDescription] = React.useState("");
  const [androidLang, setAndroidLang] = React.useState<"kotlin" | "java">(
    "kotlin",
  );
  const [iosLang, setIosLang] = React.useState<"swift" | "objc">("swift");
  const [isCreating, setIsCreating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const selectedTemplate =
    TEMPLATES.find((t) => t.id === template) ?? TEMPLATES[0];
  const normalizedName = toFlutterPackageName(projectName);
  const cleanBasePath = projectPath.trim().replace(/[/\\]+$/, "") || "~/Projects";
  const resolvedPath = `${cleanBasePath}/${normalizedName}`;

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

  const canCreate =
    !isCreating &&
    (!selectedTemplate.supportsPlatforms || platforms.length > 0);

  const handleCreate = async () => {
    if (!canCreate) return;
    setIsCreating(true);
    setError(null);
    try {
      await invoke("create_flutter_project", {
        projectPath: cleanBasePath,
        projectName: normalizedName,
        template,
        platforms: selectedTemplate.supportsPlatforms ? platforms : undefined,
        org: org.trim() || undefined,
        description: description.trim() || undefined,
        androidLanguage:
          selectedTemplate.supportsPlatforms && platforms.includes("android")
            ? androidLang
            : undefined,
        iosLanguage:
          selectedTemplate.supportsPlatforms && platforms.includes("ios")
            ? iosLang
            : undefined,
        initGit,
        includeTests,
      });

      onCreated?.({
        id: crypto.randomUUID(),
        name: normalizedName,
        path: resolvedPath,
        hasGit: initGit,
        platforms: selectedTemplate.supportsPlatforms ? platforms : [],
        flutterVersion: "Local SDK",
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
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border/50 px-5 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onBack}
          disabled={isCreating}
          aria-label="Regresar a proyectos"
          className="size-7 cursor-pointer rounded-md text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            strokeWidth={2}
            className="size-4"
          />
        </Button>
        <h2 className="text-sm font-semibold text-foreground">
          Nuevo Proyecto
        </h2>
      </div>

      {/* 2-Column Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Template selection */}
        <div className="w-56 shrink-0 space-y-1.5 overflow-y-auto border-r border-border/50 p-4">
          <div className="px-1 pb-1 text-[11px] font-medium text-muted-foreground">
            Plantilla
          </div>
          {TEMPLATES.map(({ id, name, desc, Icon }) => {
            const isSelected = template === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTemplate(id)}
                className={cn(
                  "flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    isSelected ? "text-primary" : "text-muted-foreground",
                  )}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-foreground">
                    {name}
                  </div>
                  <div className="text-[11px] leading-snug text-muted-foreground">
                    {desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Configuration */}
        <div className="min-w-0 flex-1 space-y-6 overflow-y-auto p-5">
          {/* Block 1: Project details */}
          <section className="space-y-3.5">
            <h3 className="text-xs font-semibold text-foreground">Proyecto</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="hub-project-name" className="text-xs">
                  Nombre
                </Label>
                <Input
                  id="hub-project-name"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="mi_app_flutter"
                  className="h-8 rounded-xl text-xs md:text-xs"
                />
                {projectName.trim() &&
                  projectName.trim() !== normalizedName && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Paquete: {normalizedName}
                    </p>
                  )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hub-project-org" className="text-xs">
                  Organización
                </Label>
                <Input
                  id="hub-project-org"
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  placeholder="com.example"
                  className="h-8 rounded-xl font-mono text-xs md:text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hub-project-path" className="text-xs">
                Ubicación
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="hub-project-path"
                  value={projectPath}
                  onChange={(e) => setProjectPath(e.target.value)}
                  placeholder="~/Projects"
                  className="h-8 flex-1 rounded-xl font-mono text-xs md:text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleBrowseFolder}
                  className="h-8 cursor-pointer gap-1.5 rounded-xl text-xs"
                >
                  <FluentFolder className="size-3.5" />
                  <span>Explorar</span>
                </Button>
              </div>
            </div>
          </section>

          {/* Block 2: Platforms */}
          {selectedTemplate.supportsPlatforms && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-foreground">
                  Plataformas a generar
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  {platforms.length} seleccionada
                  {platforms.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map(({ id, label }) => {
                  const isActive = platforms.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => togglePlatform(id)}
                      className={cn(
                        "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isActive
                          ? "border-primary/60 bg-primary/12 text-foreground"
                          : "border-border bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-3.5 items-center justify-center rounded-[4px] border transition-colors",
                          isActive
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground/40",
                        )}
                      >
                        {isActive && (
                          <HugeiconsIcon
                            icon={Tick02Icon}
                            strokeWidth={2.5}
                            className="size-2.5!"
                          />
                        )}
                      </span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
              {platforms.length === 0 && (
                <p className="text-[11px] text-destructive">
                  Selecciona al menos una plataforma.
                </p>
              )}
            </section>
          )}

          {/* Block 3: Options & Advanced */}
          <section className="space-y-1">
            <h3 className="pb-1 text-xs font-semibold text-foreground">
              Opciones de generación
            </h3>
            <div className="divide-y divide-border/40 rounded-xl border border-border/60 px-3.5 py-1">
              <OptionSwitch
                label="Inicializar repositorio Git"
                description="Ejecuta git init dentro del proyecto al finalizar"
                checked={initGit}
                onChange={setInitGit}
              />
              <OptionSwitch
                label="Generar tests base"
                description="Mantiene la carpeta test/ con el test inicial de Flutter"
                checked={includeTests}
                onChange={setIncludeTests}
              />
            </div>

            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
              <CollapsibleTrigger className="mt-3 flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                <HugeiconsIcon
                  icon={ArrowDown01Icon}
                  strokeWidth={2}
                  className={cn(
                    "size-3.5 transition-transform duration-150",
                    !advancedOpen && "-rotate-90",
                  )}
                />
                <span>Avanzado</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3 space-y-3.5 rounded-xl border border-border/60 p-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="hub-project-desc" className="text-xs">
                    Descripción
                  </Label>
                  <Input
                    id="hub-project-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Una nueva aplicación creada con Vela."
                    className="h-8 rounded-xl text-xs md:text-xs"
                  />
                </div>

                {selectedTemplate.supportsPlatforms && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {platforms.includes("android") && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Lenguaje Android</Label>
                        <div className="flex gap-1.5">
                          {(["kotlin", "java"] as const).map((lang) => (
                            <Button
                              key={lang}
                              type="button"
                              size="xs"
                              variant={
                                androidLang === lang ? "default" : "outline"
                              }
                              onClick={() => setAndroidLang(lang)}
                              className="flex-1 cursor-pointer capitalize"
                            >
                              {lang}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}

                    {platforms.includes("ios") && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Lenguaje iOS</Label>
                        <div className="flex gap-1.5">
                          {(
                            [
                              { id: "swift", label: "Swift" },
                              { id: "objc", label: "Objective-C" },
                            ] as const
                          ).map(({ id, label }) => (
                            <Button
                              key={id}
                              type="button"
                              size="xs"
                              variant={iosLang === id ? "default" : "outline"}
                              onClick={() => setIosLang(id)}
                              className="flex-1 cursor-pointer"
                            >
                              {label}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
          </section>

          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive select-text">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Fixed Footer */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border/50 px-5 py-3">
        <span
          title={resolvedPath}
          className="min-w-0 truncate font-mono text-[11px] text-muted-foreground"
        >
          {resolvedPath}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBack}
            disabled={isCreating}
            className="h-8 cursor-pointer text-xs"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleCreate}
            disabled={!canCreate}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            {isCreating && (
              <HugeiconsIcon
                icon={Loading03Icon}
                strokeWidth={2}
                className="size-3.5 animate-spin"
              />
            )}
            <span>{isCreating ? "Creando..." : "Crear proyecto"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
