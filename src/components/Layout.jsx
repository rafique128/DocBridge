import { NavLink } from "react-router-dom";
import { Activity, Container, Flame, GitBranch, LayoutDashboard, Server } from "lucide-react";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/servers", label: "Servers", icon: Server },
  { to: "/pipelines", label: "Pipelines", icon: GitBranch },
  { to: "/containers", label: "Containers", icon: Container },
  { to: "/firewall", label: "Firewall", icon: Flame },
  { to: "/monitoring", label: "Monitoring", icon: Activity },
];

export default function Layout({ children }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      <aside className="w-60 border-r border-slate-800 p-4 space-y-2">
        <div className="text-lg font-semibold px-3 py-2">DocBridge</div>
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm ${
                isActive ? "bg-sky-600 text-white" : "text-slate-300 hover:bg-slate-900"
              }`
            }
          >
            <Icon className="w-4 h-4" />
            {label}
          </NavLink>
        ))}
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}

