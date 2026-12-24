import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  Activity,
  Container,
  Flame,
  GitBranch,
  LayoutDashboard,
  Menu,
  Server,
  X,
} from "lucide-react";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/servers", label: "Servers", icon: Server },
  { to: "/pipelines", label: "Pipelines", icon: GitBranch },
  { to: "/containers", label: "Containers", icon: Container },
  { to: "/firewall", label: "Firewall", icon: Flame },
  { to: "/monitoring", label: "Monitoring", icon: Activity },
];

export default function Layout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 md:flex">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3 md:hidden">
        <div className="text-lg font-semibold">DocBridge</div>
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
          className="rounded-lg border border-slate-700 p-2 hover:bg-slate-900"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {menuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/70 md:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-60 border-r border-slate-800 bg-slate-950 p-4 transition-transform duration-200 ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        } md:static md:translate-x-0 md:shrink-0`}
      >
        <div className="flex items-center justify-between px-3 py-2">
          <div className="text-lg font-semibold">DocBridge</div>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
            className="rounded-lg border border-slate-700 p-1.5 hover:bg-slate-900 md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="space-y-2" aria-label="Main">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
                  isActive ? "bg-sky-600 text-white" : "text-slate-300 hover:bg-slate-900"
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
}
