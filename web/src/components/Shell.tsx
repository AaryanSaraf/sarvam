import {
  ArrowLeftRight,
  CalendarClock,
  ChartNoAxesColumn,
  House,
  Landmark,
  type LucideIcon,
  Mic,
  Moon,
  Plus,
  ReceiptText,
  Search,
  Settings,
  Shapes,
  Sun,
  Target,
  Users,
} from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { useTheme } from "../theme";
import { Logo } from "./Logo";

type Place = { to: string; name: string; icon: LucideIcon };

const home: Place = { to: "/", name: "Home", icon: House };
const entries: Place = { to: "/entries", name: "Entries", icon: ArrowLeftRight };
const analytics: Place = { to: "/analytics", name: "Analytics", icon: ChartNoAxesColumn };
const groups: Place = { to: "/groups", name: "Groups", icon: Users };

const sections: { name: string; places: Place[] }[] = [
  { name: "Money", places: [home, entries, analytics] },
  { name: "Shared", places: [groups, { to: "/split", name: "Split a bill", icon: ReceiptText }] },
  {
    name: "Planning",
    places: [
      { to: "/accounts", name: "Accounts", icon: Landmark },
      { to: "/recurring", name: "Recurring", icon: CalendarClock },
      { to: "/goals", name: "Goals", icon: Target },
      { to: "/categories", name: "Categories", icon: Shapes },
    ],
  },
];

export function Shell({ children }: { children: ReactNode }) {
  // An open split has its own bars on a phone, to leave room for the bill
  const [inSplit] = useRoute("/split/:id");
  return (
    <div className="min-h-dvh lg:pl-63">
      <a
        href="#main"
        className="fixed top-2 left-2 z-20 -translate-y-20 rounded-full bg-text px-4 py-3 text-background focus:translate-y-0"
      >
        Skip to content
      </a>
      <Sidebar />
      <TopBar className={inSplit ? "hidden lg:block" : ""} />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-32 lg:px-8 lg:pb-12">
        {children}
      </main>
      {!inSplit && <TabBar />}
    </div>
  );
}

function Sidebar() {
  return (
    <div className="fixed inset-y-0 left-0 hidden w-63 flex-col overflow-y-auto border-r border-line px-3 py-2.5 lg:flex">
      <Link href="/" aria-label="PaiSay home" className="self-start rounded-full px-2">
        <Logo />
      </Link>
      <div className="mt-5 flex h-12 shrink-0 rounded-full bg-text font-medium text-background">
        <Link href="/add" className="flex flex-1 items-center gap-3 rounded-l-full pl-4 hover:opacity-80">
          <Plus className="size-5" aria-hidden="true" />
          Add entry
        </Link>
        <Link
          href="/speak"
          aria-label="Add by voice"
          className="flex w-14 items-center justify-center rounded-r-full border-l border-background/20 hover:opacity-80"
        >
          <Mic className="size-5" aria-hidden="true" />
        </Link>
      </div>
      <nav aria-label="Main" className="mt-5 space-y-5">
        {sections.map((section) => (
          <div key={section.name} role="group" aria-label={section.name}>
            <p className="mb-1 px-4 text-sm text-muted" aria-hidden="true">
              {section.name}
            </p>
            {section.places.map((place) => (
              <SidebarLink key={place.to} {...place} />
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto pt-5">
        <SidebarLink to="/settings" name="Settings" icon={Settings} />
      </div>
    </div>
  );
}

function SidebarLink({ to, name, icon: Icon }: Place) {
  const [active] = useRoute(to);
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className="flex h-11 items-center gap-4 rounded-full px-4 font-medium text-muted transition-colors hover:text-text aria-[current]:bg-raised aria-[current]:text-text"
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
      {name}
    </Link>
  );
}

function TopBar({ className }: { className: string }) {
  const [theme, toggleTheme] = useTheme();
  const [, navigate] = useLocation();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]");
      if (event.key !== "/" || typing || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      navigate("/entries");
    }
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [navigate]);

  return (
    <header className={`sticky top-0 z-10 bg-background ${className}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-4 lg:px-8">
        <Link href="/" aria-label="PaiSay home" className="mr-auto rounded-full lg:hidden">
          <Logo />
        </Link>
        <Link
          href="/entries"
          aria-label="Search entries"
          aria-keyshortcuts="/"
          className="flex size-11 items-center justify-center gap-3 rounded-full text-muted hover:text-text lg:mr-auto lg:w-75 lg:justify-start lg:bg-raised lg:px-4"
        >
          <Search className="size-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden lg:inline">Search entries</span>
          <kbd className="ml-auto hidden font-sans lg:inline">/</kbd>
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
          className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-raised hover:text-text"
        >
          {theme === "dark" ? <Sun className="size-5" strokeWidth={1.75} /> : <Moon className="size-5" strokeWidth={1.75} />}
        </button>
        <Link
          href="/settings"
          aria-label="Settings"
          className="flex size-11 items-center justify-center rounded-full text-muted hover:text-text lg:hidden"
        >
          <Settings className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}

function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto flex h-18 max-w-md items-center px-2">
        <Tab {...home} />
        <Tab {...entries} />
        <Link
          href="/add"
          aria-label="Add entry"
          className="mx-2 flex size-14 shrink-0 items-center justify-center rounded-full bg-text text-background active:opacity-80"
        >
          <Plus className="size-6" aria-hidden="true" />
        </Link>
        <Tab {...groups} />
        <Tab {...analytics} />
      </div>
    </nav>
  );
}

function Tab({ to, name, icon: Icon }: Place) {
  const [active] = useRoute(to);
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className="flex h-full flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium text-muted aria-[current]:text-text"
    >
      <Icon className="size-6" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
      {name}
    </Link>
  );
}
