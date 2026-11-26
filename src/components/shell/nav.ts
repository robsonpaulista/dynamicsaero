import {
  ClipboardCheck,
  LayoutDashboard,
  MessageCircle,
  PieChart,
  Plane,
  Receipt,
  Route,
  Signpost,
  UserRoundCog,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  title: string;
  icon: LucideIcon;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/painel", title: "Painel", icon: LayoutDashboard },
  { href: "/frota", title: "Frota", icon: Plane },
  { href: "/itinerarios", title: "Voos", icon: Route },
  { href: "/rotas", title: "Rotas", icon: Signpost },
  { href: "/despesas", title: "Despesas", icon: Receipt },
  { href: "/conferencia", title: "Abastecimentos", icon: ClipboardCheck },
  { href: "/pessoal", title: "Sócios", icon: Users },
  { href: "/manutencao", title: "Manutenção", icon: Wrench },
  { href: "/rateio", title: "Rateio", icon: PieChart },
  { href: "/agente", title: "Agente", icon: MessageCircle },
  { href: "/usuarios", title: "Usuários", icon: UserRoundCog },
];

export function titleForPath(pathname: string): string {
  const match = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  return match?.title ?? "Dynamics Aero";
}
