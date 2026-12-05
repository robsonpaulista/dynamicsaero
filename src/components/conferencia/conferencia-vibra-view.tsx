"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FileX2,
  Plus,
  Undo2,
  Waypoints,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ModalNovoAbastecimento } from "@/components/conferencia/modal-novo-abastecimento";
import { AcoesRelatorio } from "@/components/relatorios/acoes-relatorio";
import { FiltrosOperacao } from "@/components/shell/filtros-operacao";
import {
  PageStack,
  TableWrap,
  tableClass,
  tdClass,
  thClass,
  theadClass,
  trClass,
} from "@/components/ui/tse";
import { useOperacao } from "@/context/operacao-context";
import { useDados } from "@/hooks/use-dados";
import { baixarPdfConferenciaVibra } from "@/lib/baixar-pdf-conferencia";
import { cn, formatBRL, formatDate, formatHours } from "@/lib/format";
import { corDoSocio } from "@/lib/labels";
import {
  alocarTrechosVibra,
  definirLitrosPropriosAbastVibra,
  definirPartnerOverrideVibra,
  definirRateioTrechoVibra,
  definirSocioAbastecimentoVibra,
  desfazerAlocacaoNotaVibra,
  desfazerAlocacaoTrechoVibra,
  limparAlocacoesVibraTrechos,
  removerAbastecimentoManual,
} from "@/services/alocacoes-vibra";
import {
  conferenciaVibraManual,
  legIdsSaidaContinua,
  notasProximasVibra,
  type ConferenciaVibraLinha,
  type ConferenciaVibraPernaAnterior,
  type NotaVibraProxima,
} from "@/services/conferencia";
import { getAircraft, listPartners, monthsLabel, partnerShort } from "@/services/operacao";
import { relatorioConferenciaVibra } from "@/services/relatorios-conferencia";

type Coluna =
  | "data"
  | "trecho"
  | "tempo"
  | "litros"
  | "socio"
  | "abastecido"
  | "abast"
  | "litrosAbast"
  | "valor"
  | "status";

type Ordem = "asc" | "desc";
type Ordenacao = { coluna: Coluna; ordem: Ordem };

function formatLitros(value: number): string {
  return `${new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: 1,
  }).format(value)} L`;
}

/** Trecho/voo: abre a NF associada quando houver anexo; senão, vai ao itinerário. */
function LinkRegistroVoo({
  linha,
  className,
}: {
  linha: ConferenciaVibraLinha;
  className?: string;
}) {
  if (linha.anexoUrl) {
    return (
      <a
        href={linha.anexoUrl}
        target="_blank"
        rel="noreferrer"
        title={
          linha.referencia
            ? `Abrir NF Ref. ${linha.referencia}`
            : "Abrir nota fiscal associada"
        }
        className={className}
      >
        {linha.route}
      </a>
    );
  }
  return (
    <Link href={`/itinerarios/${linha.itineraryId}`} className={className}>
      {linha.route}
    </Link>
  );
}

function formatPrecoLitro(value: number | null): string {
  if (value == null || !(value > 0)) return "—";
  return `${new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2,
  }).format(value)}/L`;
}

function compararTexto(left: string | null | undefined, right: string | null | undefined, ordem: Ordem): number {
  const cmp = (left ?? "").localeCompare(right ?? "", "pt-BR", {
    sensitivity: "base",
    numeric: true,
  });
  return ordem === "asc" ? cmp : -cmp;
}

function compararNumero(
  left: number | null | undefined,
  right: number | null | undefined,
  ordem: Ordem,
): number {
  const a = typeof left === "number" && Number.isFinite(left) ? left : 0;
  const b = typeof right === "number" && Number.isFinite(right) ? right : 0;
  return ordem === "asc" ? a - b : b - a;
}

function rotuloSocio(linha: ConferenciaVibraLinha): string {
  return linha.rateioParticipacao ? "Participação" : partnerShort(linha.partnerId);
}

function SelectSocioVibra({ linha }: { linha: ConferenciaVibraLinha }) {
  const socios = listPartners();
  const valor = linha.rateioParticipacao && !linha.partnerEditado ? "" : linha.partnerId;
  const cor = !linha.rateioParticipacao ? corDoSocio(linha.partnerId) : undefined;

  return (
    <select
      aria-label={`Responsável do voo ${linha.route}`}
      title={
        linha.partnerEditado
          ? "Responsável corrigido nesta conferência (não altera o itinerário)"
          : "Alterar o responsável do voo nesta conferência Vibra"
      }
      value={valor}
      onChange={(evento) => {
        const escolhido = evento.target.value.trim();
        definirPartnerOverrideVibra(linha.legId, escolhido || null);
      }}
      className={cn(
        "h-7 max-w-[8.5rem] cursor-pointer rounded-full border bg-white px-2 text-[12px] font-bold outline-none transition focus:border-[#C4A77D]",
        linha.partnerEditado
          ? "border-[#C4A77D] text-[#101820] shadow-[inset_0_0_0_1px_rgba(196,167,125,0.35)]"
          : "border-[#E5E7EB] text-[#101820]",
      )}
      style={cor ? { color: cor } : undefined}
    >
      <option value="">
        {linha.partnerEditado
          ? "Voltar ao itinerário"
          : linha.rateioParticipacao
            ? "Participação"
            : "Sócio do itinerário"}
      </option>
      {socios.map((socio) => (
        <option key={socio.id} value={socio.id}>
          {partnerShort(socio.id)}
        </option>
      ))}
    </select>
  );
}

function SelectSocioAbast({ linha }: { linha: ConferenciaVibraLinha }) {
  const socios = listPartners();
  if (!linha.abastecimentoId) {
    return <span className="text-tse-muted">—</span>;
  }
  const valor = linha.abastPartnerId ?? "";
  const cor = valor ? corDoSocio(valor) : undefined;
  const maxLitros = linha.litrosAbast ?? undefined;
  const litrosProprios =
    linha.abastLitrosProprios != null ? String(linha.abastLitrosProprios) : "";

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <select
        aria-label={`Sócio do abastecimento ${linha.referencia ?? linha.abastecimentoId}`}
        title="Sócio do comprovante/NF (Sóc.Abast.)"
        value={valor}
        onChange={(evento) => {
          const escolhido = evento.target.value.trim();
          definirSocioAbastecimentoVibra(linha.abastecimentoId!, escolhido || null);
        }}
        className={cn(
          "h-7 max-w-[8.5rem] cursor-pointer rounded-full border bg-white px-2 text-[12px] font-bold outline-none transition focus:border-[#C4A77D]",
          valor
            ? "border-[#C4A77D] text-[#101820] shadow-[inset_0_0_0_1px_rgba(196,167,125,0.35)]"
            : "border-[#E5E7EB] text-[#101820]",
        )}
        style={cor ? { color: cor } : undefined}
      >
        <option value="">Sem sócio</option>
        {socios.map((socio) => (
          <option key={socio.id} value={socio.id}>
            {partnerShort(socio.id)}
          </option>
        ))}
      </select>
      {valor && linha.primeiroDoGrupo ? (
        <label className="flex items-center gap-1 text-[10px] text-tse-muted">
          <span className="shrink-0">meus L</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={maxLitros}
            step="0.1"
            placeholder={maxLitros != null ? String(maxLitros) : "NF"}
            title="Litros desta NF que ficam com o Sóc.Abast. (o restante vai no rateio)"
            defaultValue={litrosProprios}
            key={`${linha.abastecimentoId}-${linha.abastLitrosProprios ?? "x"}`}
            onBlur={(evento) => {
              const bruto = evento.target.value.trim().replace(",", ".");
              if (!bruto) {
                definirLitrosPropriosAbastVibra(linha.abastecimentoId!, null);
                return;
              }
              const n = Number(bruto);
              if (!Number.isFinite(n) || n < 0) return;
              const teto = maxLitros != null ? Math.min(n, maxLitros) : n;
              definirLitrosPropriosAbastVibra(linha.abastecimentoId!, teto);
            }}
            className="h-6 w-14 rounded-md border border-[#E5E7EB] bg-white px-1 text-center text-[11px] font-semibold tabular-nums text-tse-text outline-none focus:border-[#C4A77D]"
          />
        </label>
      ) : null}
    </div>
  );
}

const botaoIconeClass =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-transparent text-tse-muted transition hover:border-[#E5E7EB] hover:bg-[#F5F6F8] hover:text-[#101820]";

function CardPernaAnterior({ anterior }: { anterior: ConferenciaVibraPernaAnterior }) {
  return (
    <article className="rounded-3xl border border-[#E8D7B8] bg-[#FBF8F3] px-4 py-3 shadow-[0_2px_12px_rgba(196,167,125,0.12)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-[0.12em] text-[#8A6E45] uppercase">
            Perna anterior
          </p>
          <Link
            href={`/itinerarios/${anterior.itineraryId}`}
            className="mt-0.5 block text-[14px] leading-snug font-bold text-[#101820] hover:underline"
          >
            {anterior.route}
          </Link>
          <p className="mt-0.5 text-[12px] text-tse-muted tabular-nums">
            {formatDate(anterior.date)}
            {anterior.blockHours > 0 ? ` · ${formatHours(anterior.blockHours)}` : ""}
            {anterior.litrosCalc > 0 ? ` · prev. ${formatLitros(anterior.litrosCalc)}` : ""}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#8A6E45] ring-1 ring-[#E8D7B8]">
          {anterior.rateioParticipacao ? "Participação" : partnerShort(anterior.partnerId)}
        </span>
      </div>
    </article>
  );
}

function LinhaPernaAnterior({ anterior }: { anterior: ConferenciaVibraPernaAnterior }) {
  return (
    <tr className="border-y border-[#E8D7B8] bg-[#FBF8F3]">
      <td className={tdClass} />
      <td className={`${tdClass} whitespace-nowrap`}>
        <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-[#8A6E45] uppercase ring-1 ring-[#E8D7B8]">
          Perna anterior
        </span>
      </td>
      <td className={`${tdClass} text-right text-tse-muted`}>—</td>
      <td className={`${tdClass} text-right text-tse-muted`}>—</td>
      <td className={`${tdClass} text-center text-tse-muted`}>—</td>
      <td className={`${tdClass} text-center text-tse-muted`}>—</td>
      <td className={`${tdClass} whitespace-nowrap tabular-nums font-semibold text-[#101820]`}>
        {formatDate(anterior.date)}
      </td>
      <td className={`${tdClass} max-w-[240px] truncate`}>
        <Link
          href={`/itinerarios/${anterior.itineraryId}`}
          className="font-semibold text-[#8A6E45] hover:underline"
          title="Abrir itinerário da perna anterior"
        >
          {anterior.route}
        </Link>
      </td>
      <td className={`${tdClass} text-right tabular-nums font-semibold text-[#101820]`}>
        {anterior.blockHours > 0 ? formatHours(anterior.blockHours) : "—"}
      </td>
      <td className={`${tdClass} text-center tabular-nums text-[#8A6E45]`}>
        {anterior.litrosCalc > 0 ? formatLitros(anterior.litrosCalc) : "—"}
      </td>
      <td className={`${tdClass} text-center`}>
        <span
          className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold"
          style={{
            color: anterior.rateioParticipacao ? "#8A6E45" : corDoSocio(anterior.partnerId),
          }}
        >
          {anterior.rateioParticipacao ? "Participação" : partnerShort(anterior.partnerId)}
        </span>
      </td>
    </tr>
  );
}

function ordenarLinhas(itens: ConferenciaVibraLinha[], ordenacao: Ordenacao): ConferenciaVibraLinha[] {
  const { coluna, ordem } = ordenacao;
  return [...itens].sort((left, right) => {
    switch (coluna) {
      case "data":
        return (
          compararTexto(left.date, right.date, ordem) ||
          compararNumero(left.ordem, right.ordem, "asc") ||
          compararTexto(left.legId, right.legId, "asc")
        );
      case "trecho":
        return compararTexto(left.route, right.route, ordem);
      case "tempo":
        return compararNumero(left.blockHours, right.blockHours, ordem);
      case "litros":
        return compararNumero(left.litrosCalc, right.litrosCalc, ordem);
      case "socio":
        return compararTexto(rotuloSocio(left), rotuloSocio(right), ordem);
      case "abastecido": {
        const a = left.abastecimentoId != null ? 1 : 0;
        const b = right.abastecimentoId != null ? 1 : 0;
        return ordem === "asc" ? a - b : b - a;
      }
      case "abast":
        return (
          compararTexto(left.abastDate ?? "", right.abastDate ?? "", ordem) ||
          compararTexto(left.referencia ?? "", right.referencia ?? "", ordem) ||
          compararTexto(left.date, right.date, "asc") ||
          compararNumero(left.ordem, right.ordem, "asc")
        );
      case "litrosAbast":
        return compararNumero(left.litrosAbast, right.litrosAbast, ordem);
      case "valor":
        return compararNumero(left.amount, right.amount, ordem);
      case "status":
        return compararTexto(left.status, right.status, ordem);
      default:
        return 0;
    }
  });
}

function CabecalhoOrdenavel({
  coluna,
  atual,
  onOrdenar,
  children,
  className,
}: {
  coluna: Coluna;
  atual: Ordenacao;
  onOrdenar: (coluna: Coluna) => void;
  children: ReactNode;
  className?: string;
}) {
  const ativo = atual.coluna === coluna;
  const Icone = !ativo ? ArrowUpDown : atual.ordem === "asc" ? ArrowUp : ArrowDown;
  const alinharDireita = className?.includes("text-right");
  return (
    <th className={cn(thClass, className)}>
      <button
        type="button"
        onClick={() => onOrdenar(coluna)}
        className={cn(
          "inline-flex items-center gap-1 font-bold tracking-wide uppercase",
          alinharDireita && "w-full justify-end",
        )}
        aria-sort={ativo ? (atual.ordem === "asc" ? "ascending" : "descending") : "none"}
      >
        {children}
        <Icone className={cn("size-3.5", ativo ? "text-tse-olive" : "text-tse-muted")} aria-hidden />
      </button>
    </th>
  );
}

function rotuloStatusLinha(status: ConferenciaVibraLinha["status"]): string {
  if (status === "sem_abast") return "Sem abast.";
  if (status === "atencao") return "Atenção";
  if (status === "vizinho") return "Outro dia";
  return "Alocado";
}

function hintValorNf(linha: ConferenciaVibraLinha): string | undefined {
  if (linha.amount == null) return undefined;
  const partes: string[] = [];
  const preco = formatPrecoLitro(linha.precoLitro);
  if (preco !== "—") partes.push(preco);
  if (linha.notaNumero) partes.push(`NF ${linha.notaNumero}`);
  return partes.length > 0 ? partes.join(" · ") : undefined;
}

function hintChecagem(linha: ConferenciaVibraLinha): string | undefined {
  const partes: string[] = [rotuloStatusLinha(linha.status)];
  if (linha.detalhe) partes.push(linha.detalhe);
  return partes.filter(Boolean).join(" · ") || undefined;
}

/** Sócio que recebe a fatia da NF neste trecho (rateio → Resp.Vôo). */
function socioCreditadoLinha(linha: ConferenciaVibraLinha): string | null {
  if (linha.abastecimentoId && linha.abastPartnerId) {
    if (!linha.rateioParticipacao && linha.rateioTrecho) return linha.partnerId;
    if (
      !linha.rateioParticipacao &&
      linha.abastLitrosProprios != null &&
      linha.partnerId !== linha.abastPartnerId
    ) {
      return linha.partnerId;
    }
    if (!linha.rateioParticipacao) return linha.abastPartnerId;
  }
  if (linha.rateioParticipacao) return null;
  return linha.partnerId;
}

function linhaTemSocio(linha: ConferenciaVibraLinha, socioId: string): boolean {
  return socioCreditadoLinha(linha) === socioId;
}

function linhaTemRateio(linha: ConferenciaVibraLinha): boolean {
  if (linha.rateioTrecho) return true;
  return Boolean(
    linha.abastecimentoId &&
      linha.abastPartnerId &&
      linha.abastLitrosProprios != null &&
      !linha.rateioParticipacao &&
      linha.partnerId !== linha.abastPartnerId,
  );
}

function SeloRateio({ linha }: { linha: ConferenciaVibraLinha }) {
  if (!linhaTemRateio(linha)) return null;
  return (
    <span className="inline-flex rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-bold tracking-wide text-tse-muted uppercase">
      rateio
    </span>
  );
}

/** Clique no consumo previsto marca/desmarca rateio só nesta perna. */
function ConsumoComRateio({
  linha,
  className,
}: {
  linha: ConferenciaVibraLinha;
  className?: string;
}) {
  const podeMarcar = Boolean(linha.abastecimentoId);
  const rotulo = linha.litrosCalc > 0 ? formatLitros(linha.litrosCalc) : "—";
  if (!podeMarcar) {
    return <span className={cn("text-tse-muted", className)}>{rotulo}</span>;
  }
  return (
    <button
      type="button"
      aria-pressed={linha.rateioTrecho}
      title={
        linha.rateioTrecho
          ? "Remover rateio desta perna"
          : "Marcar esta perna como rateio"
      }
      onClick={() => definirRateioTrechoVibra(linha.legId, !linha.rateioTrecho)}
      className={cn(
        "inline-flex flex-col items-center gap-1 rounded-md px-1 py-0.5 text-tse-muted transition hover:bg-[#F7F8F9] hover:text-tse-text",
        className,
      )}
    >
      <span className="tabular-nums">{rotulo}</span>
      <SeloRateio linha={linha} />
    </button>
  );
}

function rotuloLitrosSocio(item: {
  litros: number;
  handoffLitros: number;
}): string {
  const rateio = item.handoffLitros;
  const abastecimento = Math.max(0, item.litros - rateio);
  if (rateio > 0 && abastecimento > 0) {
    return `${formatLitros(abastecimento)} de abastecimento + ${formatLitros(rateio)} de rateio`;
  }
  if (rateio > 0) return `${formatLitros(rateio)} de rateio`;
  return formatLitros(item.litros);
}

type FiltroAbastecimento = "todos" | "com" | "sem";

const FILTROS_ABAST: { id: FiltroAbastecimento; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" },
  { id: "com", rotulo: "Com abastecimento" },
  { id: "sem", rotulo: "Sem abastecimento" },
];

function linhaTemAbastecimento(linha: ConferenciaVibraLinha): boolean {
  return linha.abastecimentoId != null;
}

export function ConferenciaVibraView() {
  const base = useDados();
  const { aircraftId, months, partnerId } = useOperacao();
  const [filtroSocio, setFiltroSocio] = useState<string | null>(null);
  const [filtroAbast, setFiltroAbast] = useState<FiltroAbastecimento>("todos");
  /**
   * Oculta trechos anteriores ao 1º abastecimento.
   * A perna anterior permanece só como destaque de contexto.
   */
  const [ocultarAntesPernaAnterior, setOcultarAntesPernaAnterior] = useState<boolean>(true);
  const [ordenacao, setOrdenacao] = useState<Ordenacao>({ coluna: "abast", ordem: "asc" });
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [modalAlocar, setModalAlocar] = useState<boolean>(false);
  const [modalNovoAbast, setModalNovoAbast] = useState<boolean>(false);
  const [avisoAlocacao, setAvisoAlocacao] = useState<string | null>(null);
  const tituloModalId = useId();

  useEffect(() => {
    setFiltroSocio(null);
    setFiltroAbast("todos");
    setOcultarAntesPernaAnterior(true);
    setSelecionados(new Set());
    setModalAlocar(false);
  }, [aircraftId, months, partnerId]);

  useEffect(() => {
    if (selecionados.size === 0) setModalAlocar(false);
  }, [selecionados.size]);

  useEffect(() => {
    if (!modalAlocar) return;
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setModalAlocar(false);
    };
    document.addEventListener("keydown", tecla);
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = anterior;
    };
  }, [modalAlocar]);

  const dados = useMemo(
    () => conferenciaVibraManual(months, aircraftId),
    [
      months,
      aircraftId,
      base.alocacoesVibra,
      base.abastecimentosManuais,
      base.partnerOverridesVibra,
      base.sociosAbastecimentoVibra,
      base.rateiosTrechoVibra,
    ],
  );

  /** 1º trecho do 1º abastecimento — início da conferência (leva o destaque da perna anterior). */
  const corteInicioConferencia = useMemo(() => {
    for (const linha of dados.linhas) {
      if (linha.pernaAnterior) {
        return { date: linha.date, ordem: linha.ordem, legId: linha.legId };
      }
    }
    return null;
  }, [dados.linhas]);

  const linhasFiltradas = useMemo(() => {
    return dados.linhas.filter((linha) => {
      if (filtroSocio && !linhaTemSocio(linha, filtroSocio)) return false;
      if (filtroAbast === "com" && !linhaTemAbastecimento(linha)) return false;
      if (filtroAbast === "sem" && linhaTemAbastecimento(linha)) return false;
      // Corta no 1º abast.: some Fortaleza→Teresina e demais voos anteriores;
      // a perna anterior só aparece no destaque acima da 1ª NF.
      if (
        ocultarAntesPernaAnterior &&
        corteInicioConferencia &&
        (linha.date < corteInicioConferencia.date ||
          (linha.date === corteInicioConferencia.date &&
            linha.ordem < corteInicioConferencia.ordem))
      ) {
        return false;
      }
      return true;
    });
  }, [
    dados.linhas,
    filtroSocio,
    filtroAbast,
    ocultarAntesPernaAnterior,
    corteInicioConferencia,
  ]);

  const linhas = useMemo(
    () => ordenarLinhas(linhasFiltradas, ordenacao),
    [linhasFiltradas, ordenacao],
  );

  /**
   * Totais do rodapé/lista alinhados ao filtro atual.
   * Com sócio selecionado (e não no filtro "sem NF"), usa o rateio do card do sócio.
   * Caso contrário, soma cada NF só uma vez entre as linhas filtradas.
   */
  const totaisFiltrados = useMemo(() => {
    if (filtroSocio && filtroAbast !== "sem") {
      const item = dados.porSolicitante.find((socio) => socio.partnerId === filtroSocio);
      if (item) {
        return { litros: item.litros, valor: item.combustivel };
      }
    }

    const vistos = new Set<string>();
    let litros = 0;
    let valor = 0;
    for (const linha of linhasFiltradas) {
      if (!linha.abastecimentoId) continue;
      if (vistos.has(linha.abastecimentoId)) continue;
      vistos.add(linha.abastecimentoId);
      litros += linha.litrosAbast ?? 0;
      valor += linha.amount ?? 0;
    }
    return { litros, valor: Math.round(valor * 100) / 100 };
  }, [dados.porSolicitante, filtroAbast, filtroSocio, linhasFiltradas]);

  const legIdsSelecionados = useMemo(() => [...selecionados], [selecionados]);

  const notasProximas = useMemo(
    () =>
      legIdsSelecionados.length > 0
        ? notasProximasVibra(months, aircraftId, legIdsSelecionados)
        : [],
    [
      months,
      aircraftId,
      legIdsSelecionados,
      base.alocacoesVibra,
      base.abastecimentosManuais,
      base.partnerOverridesVibra,
      base.sociosAbastecimentoVibra,
      base.rateiosTrechoVibra,
    ],
  );

  const litrosSelecionados = useMemo(
    () =>
      linhas
        .filter((linha) => selecionados.has(linha.legId))
        .reduce((soma, linha) => soma + linha.litrosCalc, 0),
    [linhas, selecionados],
  );

  function alternarOrdenacao(coluna: Coluna): void {
    setOrdenacao((atual) =>
      atual.coluna === coluna
        ? { coluna, ordem: atual.ordem === "asc" ? "desc" : "asc" }
        : {
            coluna,
            ordem:
              coluna === "data" ||
              coluna === "trecho" ||
              coluna === "socio" ||
              coluna === "abast" ||
              coluna === "status"
                ? "asc"
                : "desc",
          },
    );
  }

  function alternarSelecao(legId: string): void {
    setSelecionados((atual) => {
      const next = new Set(atual);
      if (next.has(legId)) next.delete(legId);
      else next.add(legId);
      return next;
    });
  }

  function selecionarSaida(legId: string): void {
    const ids = legIdsSaidaContinua(dados.linhas, legId);
    setSelecionados((atual) => {
      const next = new Set(atual);
      const todosMarcados = ids.every((id) => next.has(id));
      if (todosMarcados) {
        for (const id of ids) next.delete(id);
      } else {
        for (const id of ids) next.add(id);
      }
      return next;
    });
  }

  function selecionarTodosVisiveis(): void {
    if (linhas.length === 0) return;
    const ids = linhas.map((linha) => linha.legId);
    const todos = ids.every((id) => selecionados.has(id));
    setSelecionados(todos ? new Set() : new Set(ids));
  }

  function alocarNota(abastecimentoId: string): void {
    if (legIdsSelecionados.length === 0) return;
    const resultado = alocarTrechosVibra(legIdsSelecionados, abastecimentoId);
    if (!resultado.ok) {
      setAvisoAlocacao(resultado.motivo);
      return;
    }
    setAvisoAlocacao(null);
    setModalAlocar(false);
    setSelecionados(new Set());
  }

  function limparSelecaoAlocada(): void {
    if (legIdsSelecionados.length === 0) return;
    limparAlocacoesVibraTrechos(legIdsSelecionados);
    setModalAlocar(false);
    setSelecionados(new Set());
  }

  function cancelarSelecao(): void {
    setModalAlocar(false);
    setSelecionados(new Set());
  }

  function desfazerTrecho(legId: string): void {
    desfazerAlocacaoTrechoVibra(legId);
    setSelecionados((atual) => {
      if (!atual.has(legId)) return atual;
      const next = new Set(atual);
      next.delete(legId);
      return next;
    });
  }

  function desfazerNotaInteira(abastecimentoId: string): void {
    const idsGrupo = dados.linhas
      .filter((linha) => linha.abastecimentoId === abastecimentoId)
      .map((linha) => linha.legId);
    desfazerAlocacaoNotaVibra(abastecimentoId);
    setSelecionados((atual) => {
      if (idsGrupo.every((id) => !atual.has(id))) return atual;
      const next = new Set(atual);
      for (const id of idsGrupo) next.delete(id);
      return next;
    });
  }

  const selecaoTemAlocacao = useMemo(
    () =>
      linhas.some(
        (linha) => selecionados.has(linha.legId) && linha.abastecimentoId != null,
      ),
    [linhas, selecionados],
  );

  const contexto = [
    aircraftId === "todas"
      ? "Toda a operação"
      : (getAircraft(aircraftId)?.registration ?? aircraftId),
    monthsLabel(months),
  ].join(" · ");
  const socioFiltro = filtroSocio ? partnerShort(filtroSocio) : null;
  const alocados = dados.linhas.length - dados.semAbast;
  const todosVisiveisSelecionados =
    linhas.length > 0 && linhas.every((linha) => selecionados.has(linha.legId));

  return (
    <PageStack>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-tight">Vibra · abastecimentos</h1>
          <p className="mt-0.5 text-[13px] text-tse-muted">
            Selecione trechos na tabela e use Escolher NF no rodapé · {contexto}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalNovoAbast(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-tse-olive px-4 py-2 text-[13px] font-semibold text-[#101820] shadow-sm transition hover:brightness-95 sm:rounded-xl"
        >
          <Plus className="size-4" />
          Incluir abastecimento
        </button>
      </div>

      <FiltrosOperacao legenda="Selecione um ou vários trechos; o painel lista as NFs próximas do período para alocar." />

      <section className="rounded-2xl border border-[#EEF0F3] bg-white p-4 shadow-sm sm:p-5">
        <p className="text-[11px] font-bold tracking-wide text-tse-muted uppercase">
          Checagem · alocação manual
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-[#F7F8F9] px-3 py-3">
            <p className="text-[11px] text-tse-muted">Trechos</p>
            <p className="mt-1 text-[22px] leading-none font-bold tabular-nums">
              {dados.linhas.length}
            </p>
            <p className="mt-1 text-[12px] text-tse-muted">
              {dados.semAbast > 0 ? `${dados.semAbast} sem abast.` : "todos alocados"}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F8F9] px-3 py-3">
            <p className="text-[11px] text-tse-muted">Alocados</p>
            <p className="mt-1 text-[22px] leading-none font-bold tabular-nums">{alocados}</p>
            <p className="mt-1 text-[12px] text-tse-muted">
              {dados.comVoo} NF(s) com trecho
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F8F9] px-3 py-3">
            <p className="text-[11px] text-tse-muted">Comprovantes</p>
            <p className="mt-1 text-[22px] leading-none font-bold tabular-nums">
              {formatBRL(dados.totalValor)}
            </p>
            <p className="mt-1 text-[12px] text-tse-muted">
              {dados.totalAbastecimentos} abast. · {formatLitros(dados.totalLitros)}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F8F9] px-3 py-3">
            <p className="text-[11px] text-tse-muted">NFs sem trecho</p>
            <p className="mt-1 text-[22px] leading-none font-bold tabular-nums">
              {dados.semVoo}
            </p>
            <p className="mt-1 text-[12px] text-tse-muted">
              {dados.atencao > 0 ? `${dados.atencao} em atenção` : "aguardando alocação"}
            </p>
          </div>
        </div>

        {dados.porSolicitante.length > 0 ? (
          <ul className="mt-4 grid gap-3 border-t border-[#EEEEEE] pt-4 sm:grid-cols-3">
            {dados.porSolicitante.map((item) => {
              const ativo = filtroSocio === item.partnerId;
              const cor = corDoSocio(item.partnerId);
              return (
                <li key={item.partnerId}>
                  <button
                    type="button"
                    aria-pressed={ativo}
                    onClick={() =>
                      setFiltroSocio((atual) =>
                        atual === item.partnerId ? null : item.partnerId,
                      )
                    }
                    className={`w-full rounded-xl border px-3 py-3 text-left text-[13px] transition ${
                      ativo
                        ? "border-transparent bg-white shadow-[inset_0_0_0_2px_var(--cor-socio)]"
                        : "border-[#EEF0F3] bg-white hover:border-[#D7DCE3]"
                    }`}
                    style={
                      ativo
                        ? ({ ["--cor-socio"]: cor } as CSSProperties)
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ background: cor }}
                        aria-hidden
                      />
                      <p className="font-semibold">{partnerShort(item.partnerId)}</p>
                      <p className="ml-auto text-[11px] text-tse-muted">
                        {item.trechos} trecho(s)
                        {ativo ? " · filtrando" : ""}
                      </p>
                    </div>
                    <dl className="mt-2 space-y-1 tabular-nums">
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="shrink-0 text-tse-muted">Litros NF</dt>
                        <dd className="text-right text-[12px] leading-snug">
                          {rotuloLitrosSocio(item)}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="text-tse-muted">R$/L médio</dt>
                        <dd>{formatPrecoLitro(item.precoLitroMedio)}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-2 border-t border-[#F0F1F3] pt-1 font-semibold">
                        <dt>Total</dt>
                        <dd>{formatBRL(item.combustivel)}</dd>
                      </div>
                    </dl>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EEEEEE] pt-4">
          <p className="mr-1 text-[11px] font-bold tracking-wide text-tse-muted uppercase">
            Abastecimento
          </p>
          {FILTROS_ABAST.map((item) => {
            const ativo = filtroAbast === item.id;
            const qtd =
              item.id === "com"
                ? alocados
                : item.id === "sem"
                  ? dados.semAbast
                  : dados.linhas.length;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => setFiltroAbast(item.id)}
                className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${
                  ativo
                    ? "bg-tse-olive text-tse-text"
                    : "bg-[#F2F2F2] text-tse-muted hover:text-tse-text"
                }`}
              >
                {item.rotulo}
                <span className="ml-1.5 tabular-nums opacity-70">{qtd}</span>
              </button>
            );
          })}
          {corteInicioConferencia ? (
            <button
              type="button"
              aria-pressed={ocultarAntesPernaAnterior}
              onClick={() => setOcultarAntesPernaAnterior((atual) => !atual)}
              title="Oculta os voos anteriores ao 1º abastecimento; a perna anterior fica só no destaque"
              className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${
                ocultarAntesPernaAnterior
                  ? "bg-[#8A6E45] text-white"
                  : "bg-[#F2F2F2] text-tse-muted hover:text-tse-text"
              }`}
            >
              {ocultarAntesPernaAnterior
                ? "Voos anteriores ocultos"
                : "Ocultar voos anteriores"}
            </button>
          ) : null}
        </div>
      </section>

      {linhas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-tse-border bg-white px-4 py-8 text-center text-[13px] text-tse-muted">
          {filtroSocio && filtroAbast !== "todos"
            ? `Nenhum trecho ${filtroAbast === "com" ? "com" : "sem"} abastecimento de ${partnerShort(filtroSocio)} neste recorte.`
            : filtroSocio
              ? `Nenhum trecho de ${partnerShort(filtroSocio)} neste recorte.`
              : filtroAbast === "com"
                ? "Nenhum trecho com abastecimento neste recorte."
                : filtroAbast === "sem"
                  ? "Nenhum trecho sem abastecimento neste recorte."
                  : "Nenhum trecho neste recorte."}
        </p>
      ) : (
        <>
          {/* Mobile: cards nativos sem scroll horizontal */}
          <div className="space-y-3 md:hidden">
            <div className="flex items-center justify-between px-1">
              <label className="flex items-center gap-2 text-[12px] font-semibold text-tse-muted">
                <input
                  type="checkbox"
                  checked={todosVisiveisSelecionados}
                  onChange={selecionarTodosVisiveis}
                  className="size-4 accent-[#C4A77D]"
                />
                Selecionar todos ({linhas.length})
              </label>
              <span className="text-[12px] font-semibold tabular-nums text-tse-text">
                {formatLitros(totaisFiltrados.litros)} · {formatBRL(totaisFiltrados.valor)}
              </span>
            </div>

            {linhas.map((linha) => {
              const marcada = selecionados.has(linha.legId);
              return (
                <Fragment key={linha.key}>
                  {linha.pernaAnterior ? (
                    <CardPernaAnterior anterior={linha.pernaAnterior} />
                  ) : null}
                <article
                  className={cn(
                    "rounded-3xl border bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition",
                    marcada ? "border-tse-yellow bg-[#FBF8F3]" : "border-[#ECEEF2]",
                  )}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={marcada}
                        onChange={() => alternarSelecao(linha.legId)}
                        aria-label={`Selecionar ${linha.route}`}
                        className="mt-1 size-4 accent-[#C4A77D]"
                      />
                      <div className="min-w-0">
                        <LinkRegistroVoo
                          linha={linha}
                          className="block text-[14px] leading-snug font-bold text-[#101820] hover:underline"
                        />
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-tse-muted tabular-nums">
                          <span>
                            {formatDate(linha.date)}
                            {linha.blockHours > 0 ? ` · ${formatHours(linha.blockHours)}` : ""}
                            {linha.litrosCalc > 0
                              ? ` · prev. ${formatLitros(linha.litrosCalc)}`
                              : ""}
                          </span>
                          <SeloRateio linha={linha} />
                          {linha.abastecimentoId ? (
                            <button
                              type="button"
                              className="text-[10px] font-semibold tracking-wide text-[#B0B6BF] uppercase hover:text-tse-muted"
                              onClick={() =>
                                definirRateioTrechoVibra(linha.legId, !linha.rateioTrecho)
                              }
                            >
                              {linha.rateioTrecho ? "tirar rateio" : "marcar rateio"}
                            </button>
                          ) : null}
                        </p>
                      </div>
                    </div>
                    {linha.abastecimentoId != null ? (
                      <span className="shrink-0 rounded-full bg-[#279B78]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#279B78]">
                        Abastecido
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-bold text-tse-muted">
                        Sem NF
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F2F5] pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <SelectSocioAbast linha={linha} />
                      <SelectSocioVibra linha={linha} />
                      {linha.referencia ? (
                        linha.anexoUrl ? (
                          <a
                            href={linha.anexoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-tse-soft px-2.5 py-0.5 text-[12px] font-bold text-[#8A6E45]"
                          >
                            Ref. {linha.referencia}
                          </a>
                        ) : (
                          <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[12px] font-bold text-tse-text">
                            Ref. {linha.referencia}
                          </span>
                        )
                      ) : null}
                    </div>

                    {linha.litrosAbast != null || linha.amount != null ? (
                      <div className="text-right tabular-nums">
                        <p className="text-[14px] font-bold text-[#101820]">
                          {linha.amount != null ? formatBRL(linha.amount) : "—"}
                        </p>
                        <p className="text-[11px] text-tse-muted">
                          {linha.litrosAbast != null ? formatLitros(linha.litrosAbast) : "—"}
                          {linha.icao ? ` · ${linha.icao}` : ""}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-2.5 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => selecionarSaida(linha.legId)}
                      className={botaoIconeClass}
                      title="Selecionar saída contínua do dia"
                      aria-label="Selecionar saída contínua do dia"
                    >
                      <Waypoints className="size-3.5" aria-hidden />
                    </button>
                    {linha.referencia ? (
                      <button
                        type="button"
                        onClick={() => desfazerTrecho(linha.legId)}
                        className={botaoIconeClass}
                        title="Desfazer trecho"
                        aria-label="Desfazer trecho"
                      >
                        <Undo2 className="size-3.5" aria-hidden />
                      </button>
                    ) : null}
                    {linha.abastecimentoId && linha.primeiroDoGrupo ? (
                      <button
                        type="button"
                        onClick={() => desfazerNotaInteira(linha.abastecimentoId!)}
                        className={botaoIconeClass}
                        title="Desfazer NF inteira"
                        aria-label="Desfazer NF inteira"
                      >
                        <FileX2 className="size-3.5" aria-hidden />
                      </button>
                    ) : null}
                  </div>
                </article>
                </Fragment>
              );
            })}
          </div>

          {/* Desktop: tabela completa */}
          <div className="hidden md:block">
            <TableWrap>
              <table className={`${tableClass} min-w-[1100px]`}>
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>
                  <input
                    type="checkbox"
                    checked={todosVisiveisSelecionados}
                    onChange={selecionarTodosVisiveis}
                    aria-label="Selecionar todos os trechos visíveis"
                  />
                </th>
                <CabecalhoOrdenavel
                  coluna="abast"
                  atual={ordenacao}
                  onOrdenar={alternarOrdenacao}
                >
                  NF alocada
                </CabecalhoOrdenavel>
                <CabecalhoOrdenavel
                  coluna="litrosAbast"
                  atual={ordenacao}
                  onOrdenar={alternarOrdenacao}
                  className="text-right"
                >
                  Litros NF
                </CabecalhoOrdenavel>
                <CabecalhoOrdenavel
                  coluna="valor"
                  atual={ordenacao}
                  onOrdenar={alternarOrdenacao}
                  className="text-right"
                >
                  Valor NF
                </CabecalhoOrdenavel>
                <CabecalhoOrdenavel
                  coluna="abastecido"
                  atual={ordenacao}
                  onOrdenar={alternarOrdenacao}
                  className="text-center"
                >
                  Abastecido?
                </CabecalhoOrdenavel>
                <th className={`${thClass} text-center`}>Sóc.Abast.</th>
                <CabecalhoOrdenavel coluna="data" atual={ordenacao} onOrdenar={alternarOrdenacao}>
                  Data voo
                </CabecalhoOrdenavel>
                <CabecalhoOrdenavel coluna="trecho" atual={ordenacao} onOrdenar={alternarOrdenacao}>
                  Trecho
                </CabecalhoOrdenavel>
                <CabecalhoOrdenavel
                  coluna="tempo"
                  atual={ordenacao}
                  onOrdenar={alternarOrdenacao}
                  className="text-right"
                >
                  Tempo de Voo
                </CabecalhoOrdenavel>
                <CabecalhoOrdenavel
                  coluna="litros"
                  atual={ordenacao}
                  onOrdenar={alternarOrdenacao}
                  className="text-center"
                >
                  Consumo Previsto (LT)
                </CabecalhoOrdenavel>
                <CabecalhoOrdenavel
                  coluna="socio"
                  atual={ordenacao}
                  onOrdenar={alternarOrdenacao}
                  className="text-center"
                >
                  Resp.Vôo
                </CabecalhoOrdenavel>
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha) => {
                const marcada = selecionados.has(linha.legId);
                return (
                  <Fragment key={linha.key}>
                    {linha.pernaAnterior ? (
                      <LinhaPernaAnterior anterior={linha.pernaAnterior} />
                    ) : null}
                  <tr
                    className={cn(trClass, marcada && "bg-[#F7FAFF]")}
                    title={hintChecagem(linha)}
                  >
                    <td className={`${tdClass} whitespace-nowrap`}>
                      <div className="flex items-center gap-0.5">
                        <input
                          type="checkbox"
                          checked={marcada}
                          onChange={() => alternarSelecao(linha.legId)}
                          aria-label={`Selecionar ${linha.route}`}
                        />
                        <button
                          type="button"
                          onClick={() => selecionarSaida(linha.legId)}
                          className={botaoIconeClass}
                          title="Selecionar saída contínua do dia"
                          aria-label="Selecionar saída contínua do dia"
                        >
                          <Waypoints className="size-3.5 text-[#1D4ED8]" aria-hidden />
                        </button>
                      </div>
                    </td>
                    <td className={`${tdClass} whitespace-nowrap`}>
                      {linha.referencia ? (
                        <div className="flex items-center gap-1.5">
                          {linha.anexoUrl ? (
                            <a
                              href={linha.anexoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 font-semibold text-tse-olive hover:underline"
                            >
                              Ref. {linha.referencia}
                            </a>
                          ) : (
                            <span className="shrink-0 font-semibold">Ref. {linha.referencia}</span>
                          )}
                          <span className="text-[11px] text-tse-muted">
                            {linha.icao}
                            {linha.abastDate ? ` · ${formatDate(linha.abastDate)}` : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() => desfazerTrecho(linha.legId)}
                            className={botaoIconeClass}
                            title="Desfazer trecho"
                            aria-label="Desfazer trecho"
                          >
                            <Undo2 className="size-3.5" aria-hidden />
                          </button>
                          {linha.abastecimentoId && linha.primeiroDoGrupo ? (
                            <button
                              type="button"
                              onClick={() => desfazerNotaInteira(linha.abastecimentoId!)}
                              className={botaoIconeClass}
                              title="Desfazer NF inteira"
                              aria-label="Desfazer NF inteira"
                            >
                              <FileX2 className="size-3.5" aria-hidden />
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-tse-muted">—</span>
                      )}
                    </td>
                    <td className={`${tdClass} text-right tabular-nums font-semibold`}>
                      {linha.litrosAbast != null ? formatLitros(linha.litrosAbast) : "—"}
                    </td>
                    <td
                      className={`${tdClass} text-right tabular-nums font-semibold`}
                      title={hintValorNf(linha)}
                    >
                      {linha.amount != null ? formatBRL(linha.amount) : "—"}
                    </td>
                    <td className={`${tdClass} text-center`}>
                      {linha.abastecimentoId != null ? (
                        <span className="inline-flex rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
                          Sim
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-[#F7F8F9] px-2 py-0.5 text-[11px] font-bold text-tse-muted">
                          Não
                        </span>
                      )}
                    </td>
                    <td className={`${tdClass} text-center`}>
                      <SelectSocioAbast linha={linha} />
                    </td>
                    <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                      {formatDate(linha.date)}
                    </td>
                    <td className={`${tdClass} max-w-[240px] truncate`}>
                      <LinkRegistroVoo
                        linha={linha}
                        className="font-semibold text-tse-text hover:underline"
                      />
                    </td>
                    <td className={`${tdClass} text-right tabular-nums`}>
                      {linha.blockHours > 0 ? formatHours(linha.blockHours) : "—"}
                    </td>
                    <td className={`${tdClass} text-center`}>
                      <ConsumoComRateio linha={linha} />
                    </td>
                    <td className={`${tdClass} text-center`}>
                      <SelectSocioVibra linha={linha} />
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-tse-border bg-tse-bg">
                <td className={`${tdClass} font-bold`} colSpan={2}>
                  Total · {linhas.length} trecho(s)
                  {socioFiltro ? ` · ${socioFiltro}` : ""}
                </td>
                <td className={`${tdClass} text-right font-bold tabular-nums`}>
                  {formatLitros(totaisFiltrados.litros)}
                </td>
                <td className={`${tdClass} text-right font-bold tabular-nums`}>
                  {formatBRL(totaisFiltrados.valor)}
                </td>
                <td className={tdClass} colSpan={7} />
              </tr>
            </tfoot>
          </table>
        </TableWrap>
          </div>
        </>
      )}

      {dados.orfaos.length > 0 ? (
        <section className="rounded-3xl border border-[#F5E6D3] bg-[#FFFBF5] p-4 sm:rounded-2xl sm:p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[11px] font-bold tracking-wide text-[#8B5E3C] uppercase">
              Comprovantes sem trecho alocado ({dados.orfaos.length})
            </p>
            <p className="text-[12px] text-[#8B5E3C]/80">
              Selecione trechos acima e clique em Escolher NF para vincular.
            </p>
          </div>

          {/* Mobile: cards */}
          <ul className="space-y-2.5 md:hidden">
            {dados.orfaos.map((item) => {
              const ehManual = item.abastecimentoId.startsWith("abast-manual-");
              return (
                <li
                  key={item.key}
                  className="rounded-2xl border border-[#F0DFC8] bg-white p-3.5 shadow-[0_1px_6px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-bold tabular-nums text-[#101820]">
                        {formatDate(item.date)} · {item.icao}
                      </p>
                      {item.cidade ? (
                        <p className="text-[11px] text-tse-muted">{item.cidade}</p>
                      ) : null}
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-[14px] font-bold text-[#101820]">
                        {item.amount != null ? formatBRL(item.amount) : "—"}
                      </p>
                      <p className="text-[11px] text-tse-muted">
                        {formatLitros(item.litros)}
                        {item.precoLitro ? ` · ${formatPrecoLitro(item.precoLitro)}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-[#F5EFE6] pt-2 text-[12px]">
                    {item.anexoUrl ? (
                      <a
                        href={item.anexoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[#8A6E45] hover:underline"
                      >
                        Ref. {item.referencia}
                      </a>
                    ) : (
                      <span className="font-semibold text-tse-text">Ref. {item.referencia}</span>
                    )}
                    {ehManual ? (
                      <button
                        type="button"
                        onClick={() => {
                          removerAbastecimentoManual(item.abastecimentoId);
                          setAvisoAlocacao(`Abastecimento Ref. ${item.referencia} removido.`);
                        }}
                        className="font-semibold text-[#B91C1C] hover:underline"
                      >
                        Remover
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Desktop: tabela */}
          <div className="hidden md:block">
            <TableWrap>
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>Data</th>
                  <th className={thClass}>Local</th>
                  <th className={thClass}>Ref. / Comprovante</th>
                  <th className={`${thClass} text-right`}>Litros</th>
                  <th className={`${thClass} text-right`}>Valor</th>
                  <th className={`${thClass} text-right`}>R$/L</th>
                  <th className={`${thClass} text-right`}>Ação</th>
                </tr>
              </thead>
              <tbody>
                {dados.orfaos.map((item) => {
                  const ehManual = item.abastecimentoId.startsWith("abast-manual-");
                  return (
                    <tr key={item.key} className={trClass}>
                      <td className={`${tdClass} whitespace-nowrap font-semibold tabular-nums`}>
                        {formatDate(item.date)}
                      </td>
                      <td className={tdClass}>
                        <span className="font-semibold">{item.icao}</span>
                        {item.cidade ? (
                          <span className="text-tse-muted"> · {item.cidade}</span>
                        ) : null}
                      </td>
                      <td className={tdClass}>
                        {item.anexoUrl ? (
                          <a
                            href={item.anexoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-tse-olive hover:underline"
                          >
                            Ref. {item.referencia}
                          </a>
                        ) : (
                          <span className="font-semibold">Ref. {item.referencia}</span>
                        )}
                      </td>
                      <td className={`${tdClass} text-right tabular-nums`}>
                        {formatLitros(item.litros)}
                      </td>
                      <td className={`${tdClass} text-right font-semibold tabular-nums`}>
                        {item.amount != null ? formatBRL(item.amount) : "—"}
                      </td>
                      <td className={`${tdClass} text-right tabular-nums text-tse-muted`}>
                        {formatPrecoLitro(item.precoLitro)}
                      </td>
                      <td className={`${tdClass} text-right`}>
                        {ehManual ? (
                          <button
                            type="button"
                            onClick={() => {
                              removerAbastecimentoManual(item.abastecimentoId);
                              setAvisoAlocacao(`Abastecimento Ref. ${item.referencia} removido.`);
                            }}
                            className="text-[12px] font-semibold text-[#B91C1C] hover:underline"
                          >
                            Remover
                          </button>
                        ) : (
                          <span className="text-[12px] text-tse-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-tse-border bg-tse-bg">
                  <td className={`${tdClass} font-bold`} colSpan={3}>
                    Total · {dados.orfaos.length} comprovante(s)
                  </td>
                  <td className={`${tdClass} text-right font-bold tabular-nums`}>
                    {formatLitros(dados.orfaos.reduce((soma, item) => soma + item.litros, 0))}
                  </td>
                  <td className={`${tdClass} text-right font-bold tabular-nums`}>
                    {formatBRL(dados.orfaos.reduce((soma, item) => soma + (item.amount ?? 0), 0))}
                  </td>
                  <td className={tdClass} colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </TableWrap>
          </div>
        </section>
      ) : null}

      <AcoesRelatorio
        titulo="Relatório desta tela"
        texto="PDF e Excel com trechos e alocações manuais Vibra."
        gerar={() => relatorioConferenciaVibra(months, aircraftId, dados, linhas)}
        gerarPdf={() =>
          baixarPdfConferenciaVibra({ months, aircraftId, dados, linhas })
        }
      />

      {selecionados.size > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[4.75rem] z-40 flex justify-center p-3 sm:p-5 lg:bottom-0">
          <div className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-3 rounded-3xl border border-tse-border bg-white px-4 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.16)] sm:rounded-2xl">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold tracking-wide text-tse-muted uppercase">
                Seleção
              </p>
              <p className="text-[13px]">
                <span className="font-semibold tabular-nums">{selecionados.size}</span>{" "}
                trecho(s) ·{" "}
                <span className="font-semibold tabular-nums">
                  {formatLitros(litrosSelecionados)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={cancelarSelecao}
              className="rounded-lg px-3 py-1.5 text-[12px] font-semibold text-tse-muted hover:text-tse-text"
            >
              Cancelar
            </button>
            {selecaoTemAlocacao ? (
              <button
                type="button"
                onClick={limparSelecaoAlocada}
                className="rounded-lg border border-[#E8D5C4] bg-[#FFFBF5] px-3 py-1.5 text-[12px] font-semibold text-[#8B5E3C] hover:border-[#C9A227]"
              >
                Desfazer alocação
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setAvisoAlocacao(null);
                setModalAlocar(true);
              }}
              className="rounded-full bg-tse-olive px-4 py-2 text-[13px] font-bold text-tse-text hover:bg-tse-yellow-strong"
            >
              Escolher NF
            </button>
          </div>
        </div>
      ) : null}

      {modalAlocar && selecionados.size > 0 ? (
        <ModalAlocarNf
          tituloId={tituloModalId}
          qtd={selecionados.size}
          litros={litrosSelecionados}
          notas={notasProximas}
          aviso={avisoAlocacao}
          onClose={() => {
            setAvisoAlocacao(null);
            setModalAlocar(false);
          }}
          onAlocar={alocarNota}
        />
      ) : null}
      {modalNovoAbast ? (
        <ModalNovoAbastecimento
          aerodromosExtras={base.aerodromos}
          socios={base.partners}
          linhasPeriodo={dados.linhas}
          onFechar={() => setModalNovoAbast(false)}
          onSalvo={(mensagem) => {
            setModalNovoAbast(false);
            setAvisoAlocacao(mensagem);
          }}
        />
      ) : null}
    </PageStack>
  );
}

function ModalAlocarNf({
  tituloId,
  qtd,
  litros,
  notas,
  aviso,
  onClose,
  onAlocar,
}: {
  tituloId: string;
  qtd: number;
  litros: number;
  notas: NotaVibraProxima[];
  aviso: string | null;
  onClose: () => void;
  onAlocar: (abastecimentoId: string) => void;
}) {
  const compativeis = notas.filter((nota) => nota.origemCompativel);
  const bloqueadas = notas.filter((nota) => !nota.origemCompativel);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Fechar"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal
        aria-labelledby={tituloId}
        className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-tse-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wide text-tse-muted uppercase">
              Alocar comprovante
            </p>
            <h2 id={tituloId} className="mt-1 text-[18px] font-bold tracking-tight">
              Escolher NF Vibra
            </h2>
            <p className="mt-1 text-[13px] text-tse-muted">
              <span className="font-semibold tabular-nums text-tse-text">{qtd}</span> trecho(s)
              {" · consumo est. "}
              <span className="font-semibold tabular-nums text-tse-text">
                {formatLitros(litros)}
              </span>
            </p>
            <p className="mt-1 text-[12px] text-tse-muted">
              O 1º trecho precisa partir do aeroporto do abastecimento; os seguintes usam o saldo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-tse-muted hover:bg-tse-bg"
            aria-label="Fechar"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {aviso ? (
            <p className="mb-3 rounded-xl border border-[#F5E6D3] bg-[#FFFBF5] px-3 py-2 text-[13px] text-[#8B5E3C]">
              {aviso}
            </p>
          ) : null}

          {notas.length === 0 ? (
            <p className="rounded-xl border border-dashed border-tse-border px-4 py-8 text-center text-[13px] text-tse-muted">
              Nenhuma NF Vibra a ±7 dias dos trechos selecionados neste recorte.
            </p>
          ) : (
            <div className="space-y-4">
              {compativeis.length === 0 ? (
                <p className="rounded-xl border border-[#F5E6D3] bg-[#FFFBF5] px-3 py-3 text-[13px] text-[#8B5E3C]">
                  Nenhuma NF compatível com a origem do 1º trecho. Inclua o trecho que parte do
                  aeroporto do abastecimento, ou use saldo de uma NF já iniciada nesse aeroporto.
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {compativeis.map((nota) => (
                    <li key={nota.abastecimentoId}>
                      <button
                        type="button"
                        onClick={() => onAlocar(nota.abastecimentoId)}
                        className={cn(
                          "w-full rounded-xl border bg-white px-3 py-3 text-left transition hover:border-tse-gold hover:bg-tse-soft/50",
                          nota.mesmoIcao ? "border-tse-yellow" : "border-tse-border",
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="font-semibold">
                            Ref. {nota.referencia}
                            <span className="ml-2 text-[11px] font-bold text-tse-gold">
                              origem ok
                            </span>
                          </p>
                          <p className="text-[11px] text-tse-muted tabular-nums">
                            {nota.deltaDiasMin === 0
                              ? "mesmo dia"
                              : `Δ ${nota.deltaDiasMin}d`}
                          </p>
                        </div>
                        <p className="mt-1 text-[12px] text-tse-muted">
                          {formatDate(nota.date)} · {nota.icao}
                          {nota.cidade ? ` · ${nota.cidade}` : ""}
                        </p>
                        <p className="mt-1 text-[13px] tabular-nums">
                          <span className="font-semibold">{formatLitros(nota.litros)}</span>
                          {nota.amount != null ? (
                            <>
                              {" · "}
                              <span className="font-semibold">{formatBRL(nota.amount)}</span>
                              <span className="text-tse-muted">
                                {" "}
                                ({formatPrecoLitro(nota.precoLitro)})
                              </span>
                            </>
                          ) : null}
                        </p>
                        {nota.trechosJaAlocados > 0 ? (
                          <p className="mt-1 text-[11px] text-tse-muted">
                            Já em {nota.trechosJaAlocados} trecho(s) · consumo{" "}
                            {formatLitros(nota.litrosConsumoAlocados)}
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] font-semibold text-tse-gold">
                            Clique para alocar
                          </p>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {bloqueadas.length > 0 ? (
                <div>
                  <p className="mb-2 text-[11px] font-bold tracking-wide text-tse-muted uppercase">
                    Bloqueadas · origem diferente do abast.
                  </p>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {bloqueadas.map((nota) => (
                      <li
                        key={nota.abastecimentoId}
                        className="rounded-xl border border-tse-border bg-[#F7F8F9] px-3 py-3 opacity-80"
                      >
                        <p className="font-semibold text-tse-muted">
                          Ref. {nota.referencia}
                          <span className="ml-2 text-[11px] font-bold">origem ≠ NF</span>
                        </p>
                        <p className="mt-1 text-[12px] text-tse-muted">
                          {formatDate(nota.date)} · {nota.icao}
                          {nota.cidade ? ` · ${nota.cidade}` : ""}
                          {" · "}
                          {formatLitros(nota.litros)}
                        </p>
                        {nota.motivoIncompativel ? (
                          <p className="mt-1 text-[11px] text-[#8B5E3C]">{nota.motivoIncompativel}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
