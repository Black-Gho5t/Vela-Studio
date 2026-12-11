import { ArrowRight01Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FluentAdd,
  FluentFiles,
  FluentFolder,
  FluentLayout,
  FluentScm,
  FluentSearch,
  FluentTerminal,
} from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Kbd } from "@/components/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { usePlatform } from "@/hooks/use-platform";

const quickActions = [
  { id: "new-project", label: "Nuevo proyecto", Icon: FluentAdd },
  { id: "open-folder", label: "Abrir carpeta", Icon: FluentFolder },
  { id: "clone-repo", label: "Clonar repositorio", Icon: FluentScm },
] as const;

const navItems = [
  { id: "recent", label: "Recientes", hugeIcon: Clock01Icon },
  { id: "all-projects", label: "Todos los proyectos", Icon: FluentFiles },
  { id: "templates", label: "Plantillas", Icon: FluentLayout },
  { id: "sdk", label: "Entorno / SDK", Icon: FluentTerminal },
] as const;

const collapsibleSections = [
  { id: "pinned", label: "Fijados", emptyLabel: "Sin proyectos fijados" },
  { id: "recent-list", label: "Recientes", emptyLabel: "Sin proyectos recientes" },
] as const;

const menuButtonClass =
  "cursor-pointer text-foreground/85 hover:bg-foreground/10 hover:text-foreground data-active:bg-foreground/12";

// shortcut: hardcoded Flutter version until a get_flutter_version Tauri command exists
const FLUTTER_VERSION = "3.29.2";

export function HubSidebar() {
  const { isMac } = usePlatform();

  return (
    <Sidebar
      collapsible="offcanvas"
      className="border-r-0! [&_[data-slot=sidebar-inner]]:bg-transparent! select-none"
    >
      <SidebarHeader
        data-tauri-drag-region
        className="h-[36px] shrink-0 p-0"
      />
      <SidebarContent className="gap-0">
        <div className="flex items-center justify-between gap-2 py-1.5 pr-2 pl-3">
          <span className="truncate text-sm font-semibold tracking-tight text-foreground">
            Vela Studio
          </span>
          {/* shortcut: search UI not wired yet; connect onClick and keydown listener when command palette exists */}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label="Buscar"
            className="h-6 shrink-0 cursor-pointer gap-1 rounded-md px-1.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
          >
            <FluentSearch className="size-3.5" />
            <Kbd className="h-4 min-w-0 rounded bg-foreground/10 px-1 text-[10px] text-muted-foreground">
              {isMac ? "⌘K" : "Ctrl+K"}
            </Kbd>
          </Button>
        </div>

        {/* shortcut: sidebar actions/routes are UI-only until Hub navigation and handlers are wired */}
        <SidebarGroup className="py-1.5">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {quickActions.map(({ id, label, Icon }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton size="sm" className={menuButtonClass}>
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator className="mx-3 my-1 w-auto bg-foreground/10" />

        <SidebarGroup className="py-1.5">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {navItems.map((item) => (
                <SidebarMenuItem key={item.id}>
                  <SidebarMenuButton size="sm" className={menuButtonClass}>
                    {"Icon" in item ? (
                      <item.Icon />
                    ) : (
                      <HugeiconsIcon icon={item.hugeIcon} strokeWidth={2} />
                    )}
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {collapsibleSections.map(({ id, label, emptyLabel }) => (
          <Collapsible key={id} defaultOpen>
            <SidebarGroup className="py-1">
              <CollapsibleTrigger className="group/trigger flex w-full cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground">
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  strokeWidth={2}
                  className="size-3 transition-transform duration-150 group-data-[panel-open]/trigger:rotate-90"
                />
                <span>{label}</span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <SidebarGroupContent>
                  <p className="px-2 py-1.5 text-xs text-muted-foreground/60">
                    {emptyLabel}
                  </p>
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-2">
        <div className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground">
          <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span>Flutter</span>
          <span className="ml-auto font-mono text-[11px] text-muted-foreground/80">
            {FLUTTER_VERSION}
          </span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
