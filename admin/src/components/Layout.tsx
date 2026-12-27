import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui";
import { PwaControls } from "@/components/PwaControls";

const nav = [
  { to: "/products", label: "Products" },
  { to: "/orders", label: "Orders" },
  { to: "/discounts", label: "Discounts" },
  { to: "/collaborators", label: "Collaborators" },
  {
    to: "/sales",
    label: "Sales",
    children: [{ to: "/facturation", label: "Facturation" }],
  },
  { to: "/pre-orders", label: "Pre-Orders" },
  { to: "/messages", label: "Messages" },
  { to: "/settings", label: "Settings" },
];

export function Layout() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col bg-sidebar text-sidebar-fg md:w-56">
        <div className="border-b border-white/10 px-4 py-5">
          <p className="text-[10px] uppercase tracking-[0.3em] text-sidebar-fg/50">Admin</p>
          <p className="mt-1 text-sm font-semibold">HOUSE OF FLAGS</p>
        </div>

        <nav className="grid flex-none grid-cols-2 gap-1 p-3 md:block md:flex-1 md:space-y-1">
          {nav.map((item) => (
            <div key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  `block whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors ${
                    isActive
                      ? "bg-white/10 text-sidebar-fg"
                      : "text-sidebar-fg/75 hover:bg-white/5 hover:text-sidebar-fg"
                  }`
                }
              >
                {item.label}
              </NavLink>
              {item.children?.map((child) => (
                <NavLink
                  key={child.to}
                  to={child.to}
                  className={({ isActive }) =>
                    `ml-3 block rounded-md px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-white/10 text-sidebar-fg"
                        : "text-sidebar-fg/65 hover:bg-white/5 hover:text-sidebar-fg"
                    }`
                  }
                >
                  {child.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <PwaControls />

        <div className="border-t border-white/10 p-3 md:mt-auto">
          <Button variant="sidebar" onClick={onLogout}>
            Log out
          </Button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-auto p-4 sm:p-6 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
