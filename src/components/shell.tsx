"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Icon, Mark } from "@/components/icons";
import { formatBRL } from "@/lib/money";
import { signOut } from "@/server/actions";

type Prefs = {
  hidden: boolean;
  toggleHidden: () => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  openMenu: () => void;
};

const Ctx = createContext<Prefs | null>(null);

export function usePrefs(): Prefs {
  const ctx = useContext(Ctx);
  if (!ctx) {
    return {
      hidden: false,
      toggleHidden: () => {},
      theme: "dark",
      toggleTheme: () => {},
      openMenu: () => {},
    };
  }
  return ctx;
}

export function Money({ cents, className = "" }: { cents: number; className?: string }) {
  const { hidden } = usePrefs();
  return <span className={`num ${className}`.trim()}>{formatBRL(cents, hidden)}</span>;
}

export function Shell({
  name,
  children,
  showNav = true,
}: {
  name: string;
  children: ReactNode;
  showNav?: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const savedTheme = localStorage.getItem("casa-clara-theme");
    const savedHide = localStorage.getItem("casa-clara-hide");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.dataset.theme = savedTheme;
    }
    setHidden(savedHide === "1");
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  const prefs: Prefs = {
    hidden,
    theme,
    toggleHidden: () => {
      setHidden((value) => {
        localStorage.setItem("casa-clara-hide", value ? "0" : "1");
        return !value;
      });
    },
    toggleTheme: () => {
      setTheme((value) => {
        const next = value === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        localStorage.setItem("casa-clara-theme", next);
        return next;
      });
    },
    openMenu: () => setMenu(true),
  };

  return (
    <Ctx.Provider value={prefs}>
      <div className="app">
        {children}
      </div>
      {showNav ? (
        <nav className="nav" aria-label="Principal">
          <NavLink href="/inicio" active={pathname.startsWith("/inicio")} icon="home" label="Início" />
          <NavLink href="/plano" active={pathname.startsWith("/plano")} icon="pie" label="Plano" />
          <NavLink href="/alertas" active={pathname.startsWith("/alertas")} icon="bell" label="Alertas" />
        </nav>
      ) : null}
      {menu ? (
        <div className="menu" role="presentation" onClick={() => setMenu(false)}>
          <div className="sheet" role="dialog" aria-label="Menu" onClick={(event) => event.stopPropagation()}>
            <div className="brand" style={{ marginBottom: 8 }}>
              <span className="mark"><Mark /></span>
              <strong>{name}</strong>
            </div>
            <Link href="/contas" onClick={() => setMenu(false)}>Contas e importação</Link>
            <Link href="/configuracoes" onClick={() => setMenu(false)}>Casa e membros</Link>
            <Link href="/configuracoes/categorias" onClick={() => setMenu(false)}>Categorias</Link>
            <Link href="/configuracoes/regras" onClick={() => setMenu(false)}>Regras</Link>
            <Link href="/configuracoes/exportar" onClick={() => setMenu(false)}>Exportar dados</Link>
            <Link href="/privacidade" onClick={() => setMenu(false)}>Privacidade</Link>
            <button className="linkish" type="button" onClick={prefs.toggleTheme}>
              Tema {theme === "dark" ? "claro" : "escuro"}
            </button>
            <form action={signOut}>
              <button className="linkish" type="submit">Sair</button>
            </form>
            <button className="btn full" type="button" onClick={() => setMenu(false)} style={{ marginTop: 12 }}>
              Fechar
            </button>
          </div>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}

function NavLink({ href, active, icon, label }: { href: string; active: boolean; icon: string; label: string }) {
  return (
    <Link href={href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
      <Icon name={icon} />
      {label}
    </Link>
  );
}

export function EyeButton() {
  const { hidden, toggleHidden } = usePrefs();
  return (
    <button className="icon-btn" type="button" aria-pressed={hidden} aria-label={hidden ? "Mostrar valores" : "Ocultar valores"} onClick={toggleHidden}>
      <Icon name={hidden ? "eyeOff" : "eye"} />
    </button>
  );
}

export function MenuButton() {
  const { openMenu } = usePrefs();
  return (
    <button className="icon-btn" type="button" aria-label="Abrir menu" onClick={openMenu}>
      <Icon name="person" />
    </button>
  );
}

export function Top({
  title,
  eyebrow,
  action,
}: {
  title: string;
  eyebrow?: string;
  action?: ReactNode;
}) {
  const { openMenu } = usePrefs();
  return (
    <header className="row" style={{ marginBottom: 16, alignItems: "flex-start" }}>
      <div>
        {eyebrow ? <div className="label">{eyebrow}</div> : null}
        <h1>{title}</h1>
      </div>
      <div className="row" style={{ gap: 8 }}>
        {action}
        <button className="icon-btn" type="button" aria-label="Abrir menu" onClick={openMenu}>
          <Icon name="person" />
        </button>
      </div>
    </header>
  );
}
