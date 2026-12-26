"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Clock,
  CloudRain,
  FileWarning,
  FlaskConical,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  Route,
  Search,
  Settings,
  Shield,
  TrendingUp,
  User,
} from "lucide-react";
import type { ApiResponseEnvelope, LocalitySummary } from "@/lib/api-types";
import { formatIstDateTime, riskLabel } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutGrid;
}

const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/map", label: "Flood Risk Map", icon: MapIcon },
  { href: "/weather", label: "Weather Monitoring", icon: CloudRain },
  { href: "/prediction", label: "Flood Prediction", icon: TrendingUp },
  { href: "/reports", label: "Citizen Reports", icon: FileWarning },
  { href: "/alerts", label: "Emergency Alerts", icon: Bell },
  { href: "/response", label: "Response & Routes", icon: Route },
];

export interface AppShellProps {
  children: ReactNode;
  simulated: boolean;
  initialTimestampIso: string | null;
}

export function AppShell({ children, simulated, initialTimestampIso }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocalitySummary[]>([]);
  const [resultsQuery, setResultsQuery] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "/") return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!searchOpen && trimmed.length === 0) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/localities?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setResults([]);
          setResultsQuery(null);
          return;
        }
        const json = (await res.json()) as ApiResponseEnvelope<LocalitySummary[]>;
        setResults(json.data.slice(0, 8));
        setResultsQuery(trimmed);
        setActiveIndex(-1);
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setResultsQuery(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchOpen]);

  function selectLocality(locality: LocalitySummary) {
    setQuery("");
    setResults([]);
    setResultsQuery(null);
    setSearchOpen(false);
    setActiveIndex(-1);
    router.push(`/map?locality=${encodeURIComponent(locality.id)}`);
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!searchOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setSearchOpen(true);
      return;
    }
    if (event.key === "Escape") {
      setSearchOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (results.length === 0 ? -1 : (prev + 1) % results.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0 ? -1 : prev <= 0 ? results.length - 1 : prev - 1,
      );
    } else if (
      event.key === "Enter" &&
      !searchLoading &&
      resultsQuery === query.trim() &&
      activeIndex >= 0 &&
      results[activeIndex]
    ) {
      event.preventDefault();
      selectLocality(results[activeIndex]);
    }
  }

  const activeOptionId =
    searchOpen && activeIndex >= 0 && results[activeIndex]
      ? `locality-option-${results[activeIndex].id}`
      : undefined;

  const timestampText = formatIstDateTime(initialTimestampIso);

  return (
    <div className="flex min-h-screen bg-[#0c1420] text-[#eaf1f8]">
      {/* Sidebar */}
      <aside className="sticky top-0 flex h-screen w-[228px] shrink-0 flex-col border-r border-[#1e2d42] bg-[#111a29]">
        <div className="flex items-center gap-3 px-5 pt-5 pb-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#52dfcc]/30 bg-[#52dfcc]/12 text-[#52dfcc]">
            <Shield className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold tracking-tight text-[#eaf1f8]">
              FloodShield
            </p>
            <p className="truncate text-[10px] font-medium tracking-[0.12em] text-[#8fa1b8] uppercase">
              Mumbai Operations
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3" aria-label="Primary navigation">
          <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.14em] text-[#647892] uppercase">
            Operations
          </p>
          <ul className="space-y-1">
            {PRIMARY_NAV.map((item) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-[13px] font-medium transition ${
                      isActive
                        ? "border-[#52dfcc]/35 bg-[#52dfcc]/12 text-[#52dfcc]"
                        : "border-transparent text-[#8fa1b8] hover:bg-[#162336] hover:text-[#eaf1f8]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="my-4 border-t border-[#1e2d42]" />

          <Link
            href="/settings"
            className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-[13px] font-medium transition ${
              pathname.startsWith("/settings")
                ? "border-[#52dfcc]/35 bg-[#52dfcc]/12 text-[#52dfcc]"
                : "border-transparent text-[#8fa1b8] hover:bg-[#162336] hover:text-[#eaf1f8]"
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Settings</span>
          </Link>
        </nav>

        {simulated ? (
          <div className="p-3">
            <div className="rounded-xl border border-[#1e2d42] bg-[#0e1726] p-3">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 rounded-lg bg-[#52dfcc]/12 p-1.5 text-[#52dfcc]">
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#eaf1f8]">Simulation mode</p>
                  <p className="text-[11px] text-[#8fa1b8]">Sample data only</p>
                </div>
              </div>
              <p className="mt-2.5 border-t border-[#1e2d42] pt-2 text-[9px] font-semibold tracking-[0.12em] text-[#647892] uppercase">
                Mumbai Incident Exercise
              </p>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#1e2d42] bg-[#0c1420]/95 px-5 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2 text-sm text-[#eaf1f8]">
            <MapPin className="h-4 w-4 shrink-0 text-[#52dfcc]" aria-hidden="true" />
            <span className="truncate font-medium">Mumbai, Maharashtra</span>
          </div>

          <div ref={searchBoxRef} className="relative w-full max-w-[300px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#647892]"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setResults([]);
                setResultsQuery(null);
                setActiveIndex(-1);
                setSearchOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search locality..."
              aria-label="Search locality"
              aria-expanded={searchOpen}
              aria-controls="locality-search-listbox"
              aria-activedescendant={activeOptionId}
              aria-autocomplete="list"
              role="combobox"
              className="w-full rounded-lg border border-[#1e2d42] bg-[#121d2d] py-1.5 pr-8 pl-9 text-xs text-[#eaf1f8] placeholder-[#647892] transition outline-none focus:border-[#52dfcc]/60"
            />
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-[#2a3e58] bg-[#162336] px-1.5 py-0.5 text-[10px] text-[#8fa1b8]">
              /
            </kbd>

            {searchOpen ? (
              <div
                id="locality-search-listbox"
                role="listbox"
                className="absolute top-full right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-[#2a3e58] bg-[#121d2d] shadow-2xl"
              >
                {searchLoading ? (
                  <p className="px-3 py-2.5 text-xs text-[#8fa1b8]">Searching localities…</p>
                ) : results.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-[#8fa1b8]">No matching localities</p>
                ) : (
                  <ul>
                    {results.map((loc, idx) => (
                      <li key={loc.id}>
                        <button
                          id={`locality-option-${loc.id}`}
                          type="button"
                          role="option"
                          aria-selected={idx === activeIndex}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => selectLocality(loc)}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition ${
                            idx === activeIndex
                              ? "bg-[#52dfcc]/15 text-[#eaf1f8]"
                              : "text-[#c6d4e5] hover:bg-[#162336]"
                          }`}
                        >
                          <span className="truncate font-medium">
                            {loc.name}
                            <span className="ml-1.5 text-[10px] text-[#647892]">
                              {loc.wardCode}
                            </span>
                          </span>
                          <span
                            className={`ml-2 shrink-0 text-[10px] font-medium ${
                              loc.riskLevel === "high"
                                ? "text-[#ff7d89]"
                                : loc.riskLevel === "moderate"
                                  ? "text-[#ffbe66]"
                                  : "text-[#6fe0a5]"
                            }`}
                          >
                            {riskLabel(loc.riskLevel)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <div className="flex items-center gap-1.5 text-xs text-[#8fa1b8] whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 text-[#647892]" aria-hidden="true" />
              <span>{timestampText}</span>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6fe0a5]/30 bg-[#6fe0a5]/10 px-2.5 py-1 text-[11px] font-medium text-[#6fe0a5] whitespace-nowrap">
              <Activity className="h-3 w-3" aria-hidden="true" />
              Demo operational
            </span>

            <Link
              href="/alerts"
              aria-label="Open alerts"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1e2d42] bg-[#121d2d] text-[#8fa1b8] transition hover:border-[#2a3e58] hover:text-[#eaf1f8]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </Link>

            <div className="flex items-center gap-2.5 border-l border-[#1e2d42] pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2a3e58] bg-[#162336] text-[#c6d4e5]">
                <User className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="hidden leading-tight xl:block">
                <p className="text-xs font-medium text-[#eaf1f8]">A. Rao</p>
                <p className="text-[10px] text-[#8fa1b8]">Duty officer</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-6">{children}</main>

        {/* Footer */}
        <footer className="flex flex-col gap-1 border-t border-[#1e2d42] px-5 py-3 text-[10px] font-medium tracking-[0.12em] text-[#647892] uppercase sm:flex-row sm:items-center sm:justify-between">
          <span>FloodShield / Mumbai Municipal Response Exercise</span>
          {simulated ? <span>Simulated data · Not for public safety decisions</span> : null}
        </footer>
      </div>
    </div>
  );
}
