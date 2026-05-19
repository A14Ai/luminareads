import React from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { BookOpen, Library, Sparkles, Search, LogOut, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const NavItem = ({ to, icon: Icon, label, testid }) => (
  <NavLink
    to={to}
    data-testid={testid}
    className={({ isActive }) =>
      `flex items-center gap-3 px-4 py-2.5 rounded-full font-sans text-sm transition-colors ${
        isActive
          ? "bg-forest text-sand-100"
          : "text-espresso hover:bg-sand-200"
      }`
    }
  >
    <Icon className="h-4 w-4" />
    <span>{label}</span>
  </NavLink>
);

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  const handleLogout = () => {
    logout();
    nav("/login");
  };

  return (
    <div className="min-h-screen bg-sand-100">
      <header className="sticky top-0 z-40 backdrop-blur bg-sand-100/85 border-b border-sand-300">
        <div className="max-w-7xl mx-auto px-6 md:px-10 py-4 flex items-center justify-between gap-6">
          <Link to="/dashboard" className="flex items-center gap-2.5" data-testid="brand-link">
            <div className="h-9 w-9 rounded-xl bg-forest text-sand-100 flex items-center justify-center font-serif text-xl font-bold">L</div>
            <div>
              <div className="font-serif text-xl tracking-tight leading-none">Lumina Reads</div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#8C837C] mt-0.5">a quiet reading companion</div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5">
            <NavItem to="/dashboard" icon={Sparkles} label="Recommendations" testid="nav-dashboard" />
            <NavItem to="/library" icon={Library} label="My Library" testid="nav-library" />
            <NavItem to="/series" icon={Users} label="Series" testid="nav-series" />
            <NavItem to="/search" icon={Search} label="Discover" testid="nav-search" />
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <div className="text-sm font-medium text-espresso leading-tight">{user?.name}</div>
              <div className="text-xs text-[#736B66]">{user?.email}</div>
            </div>
            <button
              onClick={handleLogout}
              data-testid="logout-btn"
              className="rounded-full p-2.5 hover:bg-sand-200 transition-colors text-espresso"
              aria-label="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        {/* mobile nav */}
        <div className="md:hidden border-t border-sand-300 px-4 py-2 flex gap-1 overflow-x-auto scrollbar-thin">
          <NavItem to="/dashboard" icon={Sparkles} label="For You" testid="mnav-dashboard" />
          <NavItem to="/library" icon={Library} label="Library" testid="mnav-library" />
          <NavItem to="/series" icon={Users} label="Series" testid="mnav-series" />
          <NavItem to="/search" icon={Search} label="Discover" testid="mnav-search" />
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 md:px-10 py-10 fade-in">{children}</main>

      <footer className="max-w-7xl mx-auto px-6 md:px-10 py-10 text-xs text-[#8C837C] flex items-center gap-2">
        <BookOpen className="h-3.5 w-3.5" />
        <span>Lumina Reads · book discovery, kept gentle</span>
      </footer>
    </div>
  );
}
