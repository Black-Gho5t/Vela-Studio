import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  HardDriveIcon,
  MoreHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import {
  FluentAdd,
  FluentFolder,
  FluentGithub,
  FluentScm,
  FluentSearch,
  FluentTrash,
} from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { HubNewProjectWizard } from "./hub-new-project-wizard";

const PLATFORMS = [
  { id: "web", label: "Web" },
  { id: "ios", label: "iOS" },
  { id: "android", label: "Android" },
  { id: "macos", label: "macOS" },
  { id: "windows", label: "Windows" },
  { id: "linux", label: "Linux" },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];

const PLATFORM_LABELS: Record<PlatformId, string> = {
  web: "Web",
  ios: "iOS",
  android: "Android",
  macos: "macOS",
  windows: "Windows",
  linux: "Linux",
};

export interface HubProject {
  id: string;
  name: string;
  path: string;
  hasGit: boolean;
  platforms: PlatformId[];
  flutterVersion: string;
  modifiedAt: string;
}

// shortcut: mock projects for UI development, replace with persisted projects store/Tauri backend
const MOCK_PROJECTS: HubProject[] = [
  {
    id: "1",
    name: "vela_shop_mobile",
    path: "~/Projects/vela_shop_mobile",
    hasGit: true,
    platforms: ["ios", "android"],
    flutterVersion: "3.29.2",
    modifiedAt: "Hace 12 min",
  },
  {
    id: "2",
    name: "pulse_dashboard",
    path: "~/Projects/pulse_dashboard",
    hasGit: true,
    platforms: ["web", "macos", "windows"],
    flutterVersion: "3.29.2",
    modifiedAt: "Hace 2 h",
  },
  {
    id: "3",
    name: "offline_notes_proto",
    path: "~/Desktop/offline_notes_proto",
    hasGit: false,
    platforms: ["macos", "linux"],
    flutterVersion: "3.27.4",
    modifiedAt: "Ayer",
  },
  {
    id: "4",
    name: "fittrack_wear",
    path: "~/Projects/fittrack_wear",
    hasGit: true,
    platforms: ["ios", "android", "web"],
    flutterVersion: "3.27.4",
    modifiedAt: "Hace 3 días",
  },
  {
    id: "5",
    name: "ui_sandbox_local",
    path: "~/Documents/ui_sandbox_local",
    hasGit: false,
    platforms: ["web"],
    flutterVersion: "3.24.5",
    modifiedAt: "14 nov 2026",
  },
  {
    id: "6",
    name: "desktop_pos_client",
    path: "~/Work/desktop_pos_client",
    hasGit: true,
    platforms: ["windows", "macos", "linux"],
    flutterVersion: "3.29.0",
    modifiedAt: "2 nov 2026",
  },
];

export function HubProjectsView() {
  const [projects, setProjects] = React.useState<HubProject[]>(MOCK_PROJECTS);
  const [isCreatingProject, setIsCreatingProject] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [platformSearch, setPlatformSearch] = React.useState("");
  const [selectedPlatforms, setSelectedPlatforms] = React.useState<
    PlatformId[]
  >([]);

  const togglePlatform = (id: PlatformId) => {
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const filteredPlatforms = React.useMemo(() => {
    const query = platformSearch.trim().toLowerCase();
    if (!query) return PLATFORMS;
    return PLATFORMS.filter((p) => p.label.toLowerCase().includes(query));
  }, [platformSearch]);

  const filteredProjects = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesQuery =
        !query ||
        project.name.toLowerCase().includes(query) ||
        project.path.toLowerCase().includes(query);
      const matchesPlatform =
        selectedPlatforms.length === 0 ||
        selectedPlatforms.some((platform) =>
          project.platforms.includes(platform),
        );
      return matchesQuery && matchesPlatform;
    });
  }, [projects, searchQuery, selectedPlatforms]);

  const platformLabel =
    selectedPlatforms.length === 0
      ? "Plataforma"
      : selectedPlatforms.length === 1
        ? PLATFORM_LABELS[selectedPlatforms[0]]
        : `Plataformas (${selectedPlatforms.length})`;

  if (isCreatingProject) {
    return (
      <HubNewProjectWizard
        onBack={() => setIsCreatingProject(false)}
        onCreated={(project) => {
          setProjects((prev) => [project, ...prev]);
          setIsCreatingProject(false);
        }}
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-5 py-3">
        <DropdownMenu
          onOpenChange={(open) => {
            if (!open) setPlatformSearch("");
          }}
        >
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 cursor-pointer gap-1.5 text-xs font-medium"
              />
            }
          >
            <span>{platformLabel}</span>
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              strokeWidth={2}
              className="size-3.5 text-muted-foreground"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" sideOffset={6} className="w-52">
            <div className="relative px-1 pt-1 pb-1.5">
              <FluentSearch className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={platformSearch}
                onChange={(e) => setPlatformSearch(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Buscar plataforma..."
                aria-label="Buscar plataforma"
                className="h-7 rounded-xl pl-7 text-xs md:text-xs"
              />
            </div>

            <DropdownMenuGroup>
              {filteredPlatforms.length === 0 ? (
                <div className="px-3 py-2 text-center text-xs text-muted-foreground">
                  Sin resultados
                </div>
              ) : (
                filteredPlatforms.map(({ id, label }) => {
                  const isChecked = selectedPlatforms.includes(id);
                  return (
                    <DropdownMenuCheckboxItem
                      key={id}
                      checked={isChecked}
                      onCheckedChange={() => togglePlatform(id)}
                      className="cursor-pointer pr-3 text-xs [&_[data-slot=dropdown-menu-checkbox-item-indicator]]:hidden"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors",
                          isChecked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground/40 bg-transparent",
                        )}
                      >
                        {isChecked && (
                          <HugeiconsIcon
                            icon={Tick02Icon}
                            strokeWidth={2.5}
                            className="size-2.5!"
                          />
                        )}
                      </span>
                      <span>{label}</span>
                    </DropdownMenuCheckboxItem>
                  );
                })
              )}
            </DropdownMenuGroup>
            {selectedPlatforms.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setSelectedPlatforms([])}
                  className="cursor-pointer text-xs text-muted-foreground"
                >
                  Limpiar filtro
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="relative min-w-[200px] flex-1">
          <FluentSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar proyectos..."
            aria-label="Buscar proyectos"
            className="h-8 pl-8 text-xs md:text-xs"
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 cursor-pointer gap-1.5 text-xs font-medium"
              />
            }
          >
            <span>Importar</span>
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              strokeWidth={2}
              className="size-3.5 text-muted-foreground"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" sideOffset={6} className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuItem className="cursor-pointer text-xs">
                <FluentFolder />
                <span>Importar desde el disco</span>
              </DropdownMenuItem>
              <DropdownMenuItem className="cursor-pointer text-xs">
                <FluentGithub />
                <span>Añadir repo de GitHub</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          type="button"
          size="sm"
          onClick={() => setIsCreatingProject(true)}
          className="h-8 cursor-pointer gap-1.5 text-xs font-medium"
        >
          <FluentAdd />
          <span>Nuevo proyecto</span>
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        <table className="w-full border-collapse text-left select-none">
          <thead className="sticky top-0 z-10 bg-background">
            <tr className="border-b border-border/60 text-xs font-medium text-muted-foreground">
              <th
                scope="col"
                aria-label="Gestor de versiones"
                title="Gestor de versiones"
                className="w-10 py-2.5 pl-2 pr-2 font-medium"
              >
                <FluentScm className="size-4" />
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Nombre
              </th>
              <th scope="col" className="w-48 px-3 py-2.5 font-medium">
                Plataforma(s)
              </th>
              <th scope="col" className="w-36 px-3 py-2.5 font-medium">
                Versión de Flutter
              </th>
              <th
                scope="col"
                className="w-28 py-2.5 pl-3 pr-2 text-right font-medium"
              >
                Modificado
              </th>
              <th
                scope="col"
                aria-label="Acciones"
                className="w-10 py-2.5 pl-1 pr-2 font-medium"
              />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {filteredProjects.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  No se encontraron proyectos con los filtros actuales.
                </td>
              </tr>
            ) : (
              filteredProjects.map((project) => (
                <tr
                  key={project.id}
                  className="group transition-colors hover:bg-muted/40"
                >
                  <td className="py-2.5 pl-2 pr-2">
                    {project.hasGit ? (
                      <span
                        title="Repositorio Git"
                        aria-label="Repositorio Git"
                        className="inline-flex text-foreground/80"
                      >
                        <FluentGithub className="size-4" />
                      </span>
                    ) : (
                      <span
                        title="Solo en disco local"
                        aria-label="Solo en disco local"
                        className="inline-flex text-muted-foreground"
                      >
                        <HugeiconsIcon
                          icon={HardDriveIcon}
                          strokeWidth={1.8}
                          className="size-4"
                        />
                      </span>
                    )}
                  </td>
                  <td className="max-w-0 px-3 py-2.5">
                    <div className="truncate text-xs font-medium text-foreground">
                      {project.name}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {project.path}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {project.platforms.map((platform) => (
                        <span
                          key={platform}
                          className="rounded-md bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {PLATFORM_LABELS[platform]}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">
                    {project.flutterVersion}
                  </td>
                  <td className="py-2.5 pl-3 pr-2 text-right text-xs whitespace-nowrap text-muted-foreground">
                    {project.modifiedAt}
                  </td>
                  <td className="py-2.5 pl-1 pr-2 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Opciones de ${project.name}`}
                            className="cursor-pointer text-muted-foreground opacity-70 hover:text-foreground hover:opacity-100"
                          />
                        }
                      >
                        <HugeiconsIcon
                          icon={MoreHorizontalIcon}
                          strokeWidth={2}
                          className="size-4"
                        />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={4}
                        className="w-48"
                      >
                        <DropdownMenuGroup>
                          <DropdownMenuItem className="cursor-pointer text-xs">
                            <FluentFolder />
                            <span>Mostrar en el disco</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            className="cursor-pointer text-xs"
                          >
                            <FluentTrash />
                            <span>Quitar de la lista</span>
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
