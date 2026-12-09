import { pages } from "../../constants/navigation.ts";
import type { PageId } from "../../constants/navigation.ts";
import { Icon } from "../Icon.tsx";

interface SidebarProps {
  currentPage: PageId;
  activeCount: number;
}

export function Sidebar({ currentPage, activeCount }: SidebarProps) {
  return (
    <aside className="sidebar">
      <a
        href="#equipment"
        className="brand"
        aria-label="Nuoma · įrangos katalogas"
      >
        <span className="brand-mark">
          <Icon name="equipment" />
        </span>
        nuoma<span className="brand-dot">.</span>
      </a>
      <p className="sidebar-label">DARBO ERDVĖ</p>
      <nav aria-label="Pagrindinė navigacija">
        {pages.map((page) => (
          <a
            key={page.id}
            href={`#${page.id}`}
            className={
              currentPage === page.id ? "nav-link active" : "nav-link"
            }
            aria-current={currentPage === page.id ? "page" : undefined}
          >
            <Icon name={page.icon} />
            <span>{page.label}</span>
            {page.id === "rentals" && activeCount > 0 && (
              <span className="nav-count">{activeCount}</span>
            )}
          </a>
        ))}
      </nav>
      <div className="sidebar-note">
        <Icon name="shield" />
        <p>
          Aiškios sąlygos.
          <br />
          Saugomas užstatas.
        </p>
        <span>Nuomos mokėjimus ir užstatą valdo išmanioji sutartis.</span>
      </div>
      <div className="sidebar-footer">
        <span className="network-dot" /> Vietinis Ethereum tinklas
        <span className="network-id">Hardhat · 31337</span>
      </div>
    </aside>
  );
}
