"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ClipboardCheck,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Receipt,
  Route,
  X,
} from "lucide-react";
import type { SessaoUsuario } from "@/types/usuario";
import { PAPEL_USUARIO } from "@/types/usuario";
import { OperacaoProvider } from "@/context/operacao-context";
import { OPERACAO } from "@/data/calendario";
import { cn } from "@/lib/format";
import { NAV_ITEMS, titleForPath } from "@/components/shell/nav";
import { Wordmark } from "@/components/shell/wordmark";
import { useErroBanco } from "@/hooks/use-dados";
import { CHAVE_BIO_PENDENTE, CHAVE_BIOMETRIA } from "@/lib/lembrar-cookie";
import { hidratarBanco, restaurarDemonstracao } from "@/services/dados";
import { clienteNavegador } from "@/services/supabase-navegador";

function NavLinks({
  onNavigate,
  compact = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const pathname = usePathname();

  return (
    <nav
      className={cn("flex flex-1 flex-col gap-0.5 py-3", compact ? "px-2" : "px-3")}
      aria-label="Principal"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            onClick={onNavigate}
            title={compact ? item.title : undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center rounded-md border-l-[3px] text-[14px] transition-colors",
              compact ? "justify-center px-0" : "gap-3 px-3",
              active
                ? "border-tse-yellow bg-tse-soft font-bold text-tse-text"
                : "border-transparent font-medium text-tse-text hover:bg-[#F2F2F2]",
            )}
          >
            <Icon
              className={cn("size-4 shrink-0", active ? "text-tse-gold" : "text-tse-muted")}
              aria-hidden
            />
            <span className={compact ? "sr-only" : undefined}>{item.title}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter((parte) => parte.length > 0);
  const letras = partes.slice(0, 2).map((parte) => parte[0]?.toUpperCase() ?? "");
  const texto = letras.join("");
  return texto.length > 0 ? texto : "•";
}

function Viewer({ sessao, compact = false }: { sessao: SessaoUsuario; compact?: boolean }) {
  const iniciais = iniciaisDe(sessao.nome);
  return (
    <div
      className={cn(
        "flex border-t border-tse-line py-4",
        compact ? "flex-col items-center gap-2 px-2" : "items-center gap-3 px-4",
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tse-text text-[12px] font-bold text-white">
        {iniciais}
      </span>
      {compact ? (
        <form action="/sair" method="post">
          <button
            type="submit"
            title="Sair"
            aria-label="Sair"
            className="flex size-9 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-tse-muted hover:bg-tse-soft"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </form>
      ) : (
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-bold text-tse-text">{sessao.nome}</span>
          <span className="block truncate text-[12px] text-tse-muted">{PAPEL_USUARIO[sessao.papel]}</span>
          <form action="/sair" method="post">
            <button
              type="submit"
              className="mt-1 inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[12px] font-bold text-tse-olive"
            >
              <LogOut className="size-3.5" aria-hidden />
              Sair
            </button>
          </form>
        </span>
      )}
    </div>
  );
}

const MOBILE_TABS = [
  { href: "/painel", label: "Painel", icon: LayoutDashboard },
  { href: "/itinerarios", label: "Voos", icon: Route },
  { href: "/conferencia", label: "Abast.", icon: ClipboardCheck },
  { href: "/despesas", label: "Despesas", icon: Receipt },
] as const;

function MobileBottomNav({
  pathname,
  onOpenMenu,
  menuOpen,
}: {
  pathname: string;
  onOpenMenu: () => void;
  menuOpen: boolean;
}) {
  const emAbaPrincipal = MOBILE_TABS.some(
    (tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`),
  );

  return (
    <nav
      aria-label="Navegação rápida"
      className="fixed inset-x-0 bottom-0 z-40 rounded-t-[24px] border-t border-white/10 bg-[#101820]/96 px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-[0_-10px_30px_rgba(16,24,32,0.32)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-center gap-1">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-2xl py-1 transition",
                  active ? "text-[#C4A77D]" : "text-white/60 hover:text-white/90",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-11 items-center justify-center rounded-full transition-all duration-200",
                    active
                      ? "bg-[#C4A77D]/18 text-[#C4A77D] shadow-[0_0_16px_rgba(196,167,125,0.28)]"
                      : "bg-transparent",
                  )}
                >
                  <Icon className="size-[19px]" strokeWidth={active ? 2.2 : 1.75} aria-hidden />
                </span>
                <span
                  className={cn(
                    "text-[10px] leading-none tracking-tight",
                    active ? "font-bold text-[#C4A77D]" : "font-medium",
                  )}
                >
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onOpenMenu}
            aria-expanded={menuOpen}
            className={cn(
              "flex w-full flex-col items-center justify-center gap-1 rounded-2xl py-1 transition",
              menuOpen || !emAbaPrincipal
                ? "text-[#C4A77D]"
                : "text-white/60 hover:text-white/90",
            )}
          >
            <span
              className={cn(
                "flex h-8 w-11 items-center justify-center rounded-full transition-all duration-200",
                menuOpen || !emAbaPrincipal
                  ? "bg-[#C4A77D]/18 text-[#C4A77D] shadow-[0_0_16px_rgba(196,167,125,0.28)]"
                  : "bg-transparent",
              )}
            >
              <LayoutGrid
                className="size-[19px]"
                strokeWidth={menuOpen || !emAbaPrincipal ? 2.2 : 1.75}
                aria-hidden
              />
            </span>
            <span
              className={cn(
                "text-[10px] leading-none tracking-tight",
                menuOpen || !emAbaPrincipal ? "font-bold text-[#C4A77D]" : "font-medium",
              )}
            >
              Mais
            </span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

function ShellFrame({ children, sessao }: { children: React.ReactNode; sessao: SessaoUsuario }) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [recolhida, setRecolhida] = useState<boolean>(false);
  const mobileOpen = openPath === pathname;
  const title = titleForPath(pathname);
  const closeMenu = () => setOpenPath(null);
  const alternarMenu = () => setRecolhida((atual) => !atual);

  return (
    <div className="flex h-dvh overflow-hidden bg-tse-bg text-tse-text">
      <aside
        id="cockpit-sidebar"
        className={cn(
          "hidden h-full shrink-0 flex-col overflow-hidden border-r border-tse-line bg-white shadow-[4px_0_18px_rgba(0,0,0,0.04)] transition-[width] duration-200 ease-out lg:flex",
          recolhida ? "w-[4.5rem]" : "w-60",
        )}
      >
        <button
          type="button"
          onClick={alternarMenu}
          aria-expanded={!recolhida}
          aria-controls="cockpit-sidebar"
          aria-label={recolhida ? "Expandir menu" : "Recolher menu"}
          title={recolhida ? "Expandir menu" : "Recolher menu"}
          className={cn(
            "flex h-16 w-full shrink-0 items-center border-b border-tse-yellow bg-tse-text text-white hover:bg-[#233746]",
            recolhida ? "justify-center px-0" : "px-4",
          )}
        >
          <Wordmark compact={recolhida} />
        </button>
        {recolhida ? null : (
          <>
            <p className="px-4 pt-4 text-[10px] font-bold tracking-[0.16em] text-tse-muted uppercase">
              Operação
            </p>
            <p className="px-4 pb-1 text-[13px] font-semibold">{OPERACAO.name}</p>
          </>
        )}
        <NavLinks compact={recolhida} />
        <Viewer sessao={sessao} compact={recolhida} />
        {recolhida ? null : <RodapeCadastro />}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/35 backdrop-blur-[1px]"
            aria-label="Fechar menu"
            onClick={closeMenu}
          />
          <aside className="relative flex h-full w-[82vw] max-w-xs flex-col overflow-y-auto rounded-r-3xl bg-white shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-tse-yellow bg-tse-text px-5">
              <Wordmark />
              <button
                type="button"
                className="flex size-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                onClick={closeMenu}
                aria-label="Fechar menu"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="px-5 pt-4 text-[10px] font-bold tracking-[0.16em] text-tse-muted uppercase">
              Operação
            </p>
            <p className="px-5 pb-1 text-[13px] font-semibold">{OPERACAO.name}</p>
            <NavLinks onNavigate={closeMenu} />
            <Viewer sessao={sessao} />
            <RodapeCadastro />
          </aside>
        </div>
      ) : null}

      <div className="relative flex min-w-0 flex-1 flex-col bg-[#F5F6F8] lg:bg-tse-bg">
        {/* Header Mobile unificado: transparente sobre o hero no Painel; faixa Midnight compacta nas demais telas */}
        <header
          className={cn(
            "z-30 flex items-center justify-between gap-3 px-4 pt-4 pb-3 text-white lg:hidden",
            pathname === "/painel"
              ? "pointer-events-none absolute inset-x-0 top-0"
              : "shrink-0 bg-[#101820] border-b border-white/10",
          )}
        >
          <Link href="/painel" className="pointer-events-auto flex min-w-0 items-center gap-2.5">
              <Wordmark />
            {pathname !== "/painel" ? (
              <span className="truncate border-l border-white/15 pl-2.5 text-[13px] font-semibold text-white/80">
                {title}
              </span>
            ) : null}
          </Link>
          <div className="pointer-events-auto flex shrink-0 items-center gap-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/12 text-[12px] font-bold text-white backdrop-blur-md">
              {iniciaisDe(sessao.nome)}
            </span>
            <button
              type="button"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/12 text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95"
              onClick={() => setOpenPath(pathname)}
              aria-label="Abrir menu"
            >
              <Menu className="size-4" />
            </button>
          </div>
        </header>

        {/* Header Desktop (preserva barra carvão Evolux) */}
        <header
          id="cockpit-topbar"
          className="hidden h-16 shrink-0 items-center gap-3 border-b border-tse-yellow bg-tse-text px-5 lg:flex"
        >
          <h1 className="truncate font-display text-[15px] tracking-[0.08em] text-white uppercase">
            {title}
          </h1>
          <div className="ml-auto flex items-center gap-2 text-white">
            <span className="text-[13px] font-semibold">{sessao.nome}</span>
            <span className="flex size-8 items-center justify-center rounded-full bg-white text-[12px] font-bold text-[#333333]">
              {iniciaisDe(sessao.nome)}
            </span>
          </div>
        </header>

        <AvisoBanco />
        <main className="relative z-10 min-h-0 flex-1 overflow-y-auto bg-[#F5F6F8] pb-24 lg:bg-tse-bg lg:pb-0">
          {children}
        </main>
        <MobileBottomNav
          pathname={pathname}
          onOpenMenu={() => setOpenPath(pathname)}
          menuOpen={mobileOpen}
        />
      </div>
    </div>
  );
}

function HidratarDados() {
  useEffect(() => {
    void hidratarBanco();
  }, []);
  return null;
}

function ManterSessao() {
  useEffect(() => {
    const supabase = clienteNavegador();
    void supabase.auth.startAutoRefresh();
    return () => {
      void supabase.auth.stopAutoRefresh();
    };
  }, []);
  return null;
}

function AtivarBiometria() {
  useEffect(() => {
    if (window.localStorage.getItem(CHAVE_BIO_PENDENTE) !== "1") return;
    window.localStorage.removeItem(CHAVE_BIO_PENDENTE);
    const supabase = clienteNavegador();
    void supabase.auth.getSession().then(async (sessao: Awaited<ReturnType<typeof supabase.auth.getSession>>) => {
      if (!sessao.data.session) return;
      const registro = await supabase.auth.registerPasskey();
      if (!registro.error) window.localStorage.setItem(CHAVE_BIOMETRIA, "1");
    });
  }, []);
  return null;
}

function AvisoBanco() {
  const erro = useErroBanco();
  if (!erro) return null;
  return (
    <p className="bg-[#FEF2F2] px-4 py-2 text-[13px] font-semibold text-[#EF4444]">{erro}</p>
  );
}

function RodapeCadastro() {
  const [confirmar, setConfirmar] = useState<boolean>(false);

  return (
    <div className="px-4 pb-4">
      <p className="text-[11px] leading-4 text-tse-muted">
        Os lançamentos ficam no banco da operação.
      </p>
      {confirmar ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              restaurarDemonstracao();
              setConfirmar(false);
            }}
            className="text-[12px] font-bold text-[#EF4444]"
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={() => setConfirmar(false)}
            className="text-[12px] font-semibold text-tse-muted"
          >
            Cancelar
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmar(true)}
          className="mt-2 text-left text-[12px] font-bold text-tse-olive"
        >
          Recarregar dados importados
        </button>
      )}
    </div>
  );
}

export function AppShell({
  children,
  sessao,
}: {
  children: React.ReactNode;
  sessao: SessaoUsuario;
}) {
  return (
    <OperacaoProvider sessao={sessao}>
      <HidratarDados />
      <ManterSessao />
      <AtivarBiometria />
      <ShellFrame sessao={sessao}>{children}</ShellFrame>
    </OperacaoProvider>
  );
}
