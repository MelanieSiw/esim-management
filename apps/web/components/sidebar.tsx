"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Sidebar() {
  const pathname = usePathname();

  const isActive = (path: string) => {
    if (path === "/") {
      return pathname === "/";
    }

    return pathname.startsWith(path);
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">e</div>

        <div>
          <div className="brand-name">eSIM Commerce</div>
          <div className="brand-subtitle">Back Office</div>
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-label">Workspace</div>

        <nav className="navigation">
          <Link
            href="/"
            className={`nav-item ${
              isActive("/") ? "active" : ""
            }`}
          >
            <span className="nav-icon">⌂</span>
            <span>Overview</span>
          </Link>

          <Link
            href="/catalogue"
            className={`nav-item ${
              isActive("/catalogue") ? "active" : ""
            }`}
          >
            <span className="nav-icon">◇</span>
            <span>Catalogue</span>
          </Link>

          <Link
            href="/orders"
            className={`nav-item ${
              isActive("/orders") ? "active" : ""
            }`}
          >
            <span className="nav-icon">▣</span>
            <span>Orders</span>
          </Link>

          <Link
            href="/reports"
            className={`nav-item ${
              isActive("/reports") ? "active" : ""
            }`}
          >
            <span className="nav-icon">◫</span>
            <span>Reports</span>
          </Link>
        </nav>
      </div>

      <div className="sidebar-section sidebar-config">
        <div className="sidebar-label">Configuration</div>

        <nav className="navigation">
          <Link
            href="/settings"
            className={`nav-item ${
              isActive("/settings") ? "active" : ""
            }`}
          >
            <span className="nav-icon">⚙</span>
            <span>Settings</span>
          </Link>
        </nav>
      </div>

      <div className="sidebar-bottom">
        <div className="system-status">
          <span className="status-dot" />

          <div>
            <div className="status-title">
              System operational
            </div>

            <div className="status-subtitle">
              All services healthy
            </div>
          </div>
        </div>

        <div className="user-card">
          <div className="avatar">A</div>

          <div>
            <div className="user-name">Admin</div>
            <div className="user-role">Administrator</div>
          </div>
        </div>
      </div>
    </aside>
  );
}