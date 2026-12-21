import { ReactNode, useEffect, useRef, useState, type ComponentType } from "react";
import { cn } from "@/lib/utils";
import { NotificationCenter } from "@/components/admin/notifications/NotificationCenter";
import {
  LayoutDashboard,
  Package,
  Users,
  FileText,
  Upload,
  Settings,
  CreditCard,
  Layers,
  DollarSign,
  TrendingUp,
  BarChart3,
  Gauge,
  Wallet,
  Menu,
  X,
  CalendarClock,
  MessageSquare,
  ShoppingCart,
  RefreshCw,
  Truck,
  FileSearch,
  Box,
  Grid,
  Tag,
  Coins,
  Gift,
  ChevronRight,
} from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { adminNavigationConfig } from "@/config/admin-navigation.config";
import { ScanlineOverlay } from "@/components/arcade/ArcadeLayout";

interface AdminLayoutProps {
  children: ReactNode;
}

// Mapeamento de nomes de ícones para componentes
const iconMap: Record<string, ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  FileText,
  ShoppingCart,
  RefreshCw,
  Calendar: CalendarClock,
  Truck,
  Package,
  FileSearch,
  Upload,
  Layers,
  Box,
  Grid,
  DollarSign,
  CreditCard,
  TrendingUp,
  Tag,
  Users,
  MessageSquare,
  Settings,
  Coins,
  Gift,
  Gauge,
  Wallet,
  BarChart3,
};

export function AdminLayout({ children }: AdminLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);

  // O menu mobile é um diálogo modal: Escape fecha e devolve o foco ao botão.
  useEffect(() => {
    if (!sidebarOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setSidebarOpen(false);
      mobileMenuButtonRef.current?.focus();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [sidebarOpen]);

  const isActive = (path: string) => {
    if (path === "/admin") {
      return location.pathname === "/admin";
    }
    return location.pathname.startsWith(path);
  };

  const handleNavigate = (path: string) => {
    navigate(path);
    setSidebarOpen(false);
  };

  // Sidebar nav arcade-styled
  const SidebarNav = () => (
    <nav className="space-y-5">
      {adminNavigationConfig.map((section) => (
        <div key={section.id}>
          <h3
            className="px-3 mb-2 text-[10px] tracking-[0.3em] uppercase text-[hsl(var(--gold-accent)/0.6)]"
            style={{ fontFamily: "'Press Start 2P', monospace" }}
          >
            {section.title}
          </h3>

          <div className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = iconMap[item.icon || "Settings"];
              const active = isActive(item.path);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.path)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "w-full flex min-h-11 items-center gap-3 px-3 py-2 text-xs font-mono tracking-wider transition-all duration-200 border border-transparent",
                    active
                      ? "bg-[hsl(var(--gold-accent)/0.15)] text-[hsl(var(--gold-accent))] border-[hsl(var(--gold-accent)/0.3)]"
                      : "text-[hsl(0,0%,50%)] hover:text-[hsl(0,0%,80%)] hover:bg-[hsl(0,0%,12%)]"
                  )}
                >
                  <Icon className="h-4 w-4 flex-shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <div className="ml-auto flex items-center gap-2">
                    {item.badge && (
                      <span className="text-[8px] tracking-wider px-1.5 py-0.5 border border-[hsl(var(--gold-accent)/0.3)] text-[hsl(var(--gold-accent)/0.7)] uppercase">
                        {item.badge}
                      </span>
                    )}
                    {active && <ChevronRight className="h-3 w-3 text-[hsl(var(--gold-accent)/0.5)]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="dark min-h-screen bg-[hsl(0,0%,5%)] text-[hsl(0,0%,90%)] relative">
      <ScanlineOverlay />

      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-12 border-b border-[hsl(var(--gold-accent)/0.15)] bg-[hsl(0,0%,5%)]/95 backdrop-blur-md">
        <h1
          className="text-[10px] tracking-[0.3em] uppercase text-[hsl(var(--gold-accent))]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ORDAX OPS
        </h1>
        <div className="flex items-center gap-2">
          <NotificationCenter />
          <button
            ref={mobileMenuButtonRef}
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={sidebarOpen}
            aria-controls="admin-mobile-sidebar"
            className="inline-flex h-11 w-11 items-center justify-center text-[hsl(0,0%,55%)] hover:text-[hsl(var(--gold-accent))] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold-accent))]"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/70" onClick={() => setSidebarOpen(false)} />
          <div
            id="admin-mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="Menu administrativo"
            className="absolute left-0 top-0 h-full w-72 bg-[hsl(0,0%,6%)] border-r border-[hsl(var(--gold-accent)/0.15)] p-4 pt-16 overflow-y-auto animate-fade-in"
          >
            <SidebarNav />
          </div>
        </div>
      )}

      {/* Layout */}
      <div className="flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 flex-shrink-0 sticky top-0 h-screen overflow-y-auto border-r border-[hsl(var(--gold-accent)/0.1)] bg-[hsl(0,0%,6%)]">
          <div className="p-4">
            {/* Admin header */}
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-[hsl(var(--gold-accent)/0.15)]">
              <h2
                className="text-[10px] tracking-[0.3em] uppercase text-[hsl(var(--gold-accent))]"
                style={{ fontFamily: "'Press Start 2P', monospace" }}
              >
                BACKOFFICE
              </h2>
              <NotificationCenter />
            </div>
            <SidebarNav />
          </div>
        </aside>

        {/* Main content (o landmark <main> único é o do ArcadeFrame) */}
        <div className="flex-1 min-w-0 p-4 md:p-6 lg:p-8">{children}</div>
      </div>
    </div>
  );
}
