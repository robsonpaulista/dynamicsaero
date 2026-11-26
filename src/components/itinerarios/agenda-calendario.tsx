"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronRight as Seta, Pencil, Plane, Plus, Trash2 } from "lucide-react";
import { EmptyState, StatusBadge } from "@/components/ui/tse";
import { useOperacao } from "@/context/operacao-context";
import { useDados } from "@/hooks/use-dados";
import { cn, formatBRL, formatHours, formatPercent } from "@/lib/format";
import { corDoSocio, PURPOSE_LABEL } from "@/lib/labels";
import { criarId, excluirFaixaEscala, salvarFaixaEscala } from "@/services/acoes";
import {
  escalasIn,
  expensesOfItinerary,
  getAircraft,
  itinerariesIn,
  itineraryRoute,
  itinerarySpan,
  listAircraft,
  listMonths,
  mesDeReferencia,
  MONTHS,
  partnerShort,
  tripHours,
  type MonthFilter,
} from "@/services/operacao";
import type { FaixaEscala, Itinerary } from "@/types/operacao";

const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

type DiaAgenda = {
  iso: string;
  dia: number;
  foraDoMes: boolean;
  /** Posse do dia na escala (independente de quem voou). */
  partnerId: string | null;
  voos: Itinerary[];
};

type ResumoSocio = {
  partnerId: string;
  dias: number;
  pct: number;
};

type FaixaSocio = {
  partnerId: string;
  inicio: number;
  fim: number;
  dias: number;
};

export function AgendaCalendario({
  compacto = false,
}: {
  /** No painel: calendário + resumo, sem o bloco longo do dia. */
  compacto?: boolean;
}) {
  const base = useDados();
  const { aircraftId, months, setMonths, partnerId } = useOperacao();
  const mesAtivo = mesDeReferencia(months);
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);
  const [editandoEscala, setEditandoEscala] = useState<boolean>(false);

  const voosMes = useMemo(
    () =>
      itinerariesIn([mesAtivo], aircraftId)
        .filter((trip) => trip.status !== "cancelado")
        .sort((left, right) => (left.legs[0]?.date ?? "").localeCompare(right.legs[0]?.date ?? "")),
    [aircraftId, mesAtivo, base.itineraries],
  );

  const escalasMes = useMemo(
    () => escalasIn(mesAtivo, aircraftId),
    [aircraftId, mesAtivo, base.escalas],
  );

  const grade = useMemo(
    () => montarGrade(mesAtivo, voosMes, escalasMes),
    [mesAtivo, voosMes, escalasMes],
  );
  const resumo = useMemo(() => resumoSocios(grade), [grade]);
  const faixas = useMemo(() => faixasDoMes(grade), [grade]);
  const diasNoMes = grade.filter((item) => !item.foraDoMes).length;

  // Só destaca o dia depois do toque — não pré-seleciona o primeiro com voo.
  const diaAtivo =
    diaSelecionado && diaSelecionado.startsWith(mesAtivo) ? diaSelecionado : null;

  const celulaAtiva = diaAtivo
    ? (grade.find((item) => item.iso === diaAtivo) ?? null)
    : null;
  const posseDia = celulaAtiva?.partnerId ?? null;
  const voosDoDia = celulaAtiva?.voos ?? [];

  const mesLabel =
    MONTHS.find((item) => item.id === mesAtivo)?.label ??
    listMonths().find((item) => item.id === mesAtivo)?.label ??
    mesAtivo;

  const aeronaveEscala =
    aircraftId !== "todas"
      ? aircraftId
      : (listAircraft()[0]?.id ?? "");

  function irMes(delta: number) {
    const [anoTexto, mesTexto] = mesAtivo.split("-");
    const ano = Number(anoTexto);
    const mes = Number(mesTexto);
    if (!ano || !mes) return;
    const data = new Date(ano, mes - 1 + delta, 1);
    const id = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
    setMonths([id] as MonthFilter);
    setDiaSelecionado(null);
  }

  const [anoRef, mesNumRef] = mesAtivo.split("-");
  const mesNomeApenas = mesLabel.replace(/\s*\d{4}$/, "").trim() || mesLabel;
  const hojeIso = new Date().toISOString().slice(0, 10);
  const voosPreview = diaAtivo ? voosDoDia : voosMes.slice(0, 4);

  return (
    <>
      <section className="overflow-hidden rounded-[28px] shadow-[0_18px_40px_rgba(24,24,23,0.16)] sm:rounded-3xl">
        {/* Camada superior: Hero gradiente Midnight → Deep Blue com brilho Champagne */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#101820] via-[#1B2B39] to-[#233746] px-4 pt-5 pb-7 text-white sm:px-6 sm:pt-6 sm:pb-8">
          <span
            className="pointer-events-none absolute -top-12 -right-12 size-48 rounded-full bg-[#C4A77D]/25 blur-2xl"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute -bottom-10 -left-10 size-36 rounded-full bg-white/5 blur-xl"
            aria-hidden
          />
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-semibold tracking-[0.14em] text-[#C4A77D]">
                {anoRef || mesNumRef}
              </p>
              <h2 className="mt-0.5 text-[28px] leading-tight font-light tracking-tight text-white sm:text-[32px]">
                {mesNomeApenas}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => irMes(-1)}
                className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/90 shadow-[0_4px_12px_rgba(0,0,0,0.22)] transition hover:bg-white/20 active:scale-95"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => irMes(1)}
                className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/90 shadow-[0_4px_12px_rgba(0,0,0,0.22)] transition hover:bg-white/20 active:scale-95"
                aria-label="Próximo mês"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
              {aeronaveEscala ? (
                <button
                  type="button"
                  onClick={() => setEditandoEscala((atual) => !atual)}
                  title={editandoEscala ? "Fechar escala" : "Editar escala"}
                  aria-label={editandoEscala ? "Fechar escala" : "Editar escala"}
                  className={cn(
                    "inline-flex size-9 items-center justify-center rounded-full transition active:scale-95",
                    editandoEscala
                      ? "bg-gradient-to-br from-[#DEC5A0] via-[#C4A77D] to-[#A88B61] text-[#101820] shadow-[0_6px_16px_rgba(196,167,125,0.45)]"
                      : "border border-[#C4A77D]/30 bg-white/10 text-[#C4A77D] shadow-[0_4px_12px_rgba(0,0,0,0.22)] hover:bg-white/20",
                  )}
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
              ) : null}
            </div>
          </div>

          <div className="relative z-10 mt-5 grid grid-cols-7 text-center text-[10px] font-bold tracking-[0.12em] text-white/55 uppercase sm:text-[11px]">
            {DIAS_SEMANA.map((dia) => (
              <div key={dia} className="py-1">
                {dia}
              </div>
            ))}
          </div>

          <div className="relative z-10 mt-1 grid grid-cols-7 gap-y-1.5 sm:gap-y-2">
            {grade.map((celula) => {
              if (celula.foraDoMes) {
                return <div key={`vazio-${celula.iso}`} className="h-11 sm:h-12" />;
              }
              const selecionado = celula.iso === diaAtivo;
              const ehHoje = celula.iso === hojeIso;
              const temPosse = Boolean(celula.partnerId);
              const temVoo = celula.voos.length > 0;
              const voosOutro = celula.partnerId
                ? celula.voos.filter((trip) => trip.requestedBy !== celula.partnerId)
                : celula.voos;
              const marcadorCor = voosOutro[0]?.requestedBy
                ? corDoSocio(voosOutro[0].requestedBy)
                : temVoo
                  ? "#C4A77D"
                  : null;
              return (
                <div key={celula.iso} className="flex flex-col items-center justify-center">
                  <button
                    type="button"
                    onClick={() =>
                      setDiaSelecionado((atual) => (atual === celula.iso ? null : celula.iso))
                    }
                    className={cn(
                      "relative flex size-10 flex-col items-center justify-center rounded-full transition-all duration-200 active:scale-90 sm:size-11",
                      selecionado
                        ? "scale-105 bg-gradient-to-br from-[#DEC5A0] via-[#C4A77D] to-[#A88B61] text-[#101820] shadow-[0_8px_18px_rgba(196,167,125,0.5),inset_0_2px_3px_rgba(255,255,255,0.55)]"
                        : ehHoje
                          ? "bg-gradient-to-br from-white to-[#EEF1F5] text-[#101820] shadow-[0_8px_18px_rgba(0,0,0,0.34),inset_0_2px_3px_rgba(255,255,255,0.95)]"
                          : "text-white/90 hover:bg-white/10",
                    )}
                    style={
                      !selecionado && !ehHoje && temPosse && celula.partnerId
                        ? {
                            boxShadow: `inset 0 0 0 1.5px ${corDoSocio(celula.partnerId)}99`,
                            background: `${corDoSocio(celula.partnerId)}22`,
                          }
                        : undefined
                    }
                    title={
                      temPosse && celula.partnerId
                        ? `Dia ${celula.dia} · ${partnerShort(celula.partnerId)}`
                        : `Dia ${celula.dia}`
                    }
                  >
                    <span
                      className={cn(
                        "text-[13px] leading-none tabular-nums sm:text-[14px]",
                        selecionado || ehHoje ? "font-extrabold" : "font-medium",
                      )}
                    >
                      {celula.dia}
                    </span>
                    {marcadorCor ? (
                      <span
                        className="mt-1 size-1.5 rounded-full"
                        style={{
                          background: selecionado ? "#101820" : marcadorCor,
                        }}
                      />
                    ) : (
                      <span className="mt-1 size-1.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Camada inferior: Sheet branco arredondado subindo sobre o hero */}
        <div className="relative -mt-4 rounded-t-[26px] bg-white px-4 pt-3 pb-4 sm:px-6 sm:pb-5">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E2E5EA]" aria-hidden />

          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-bold text-[#101820]">
              {diaAtivo
                ? `Dia ${diaAtivo.slice(8, 10)}/${diaAtivo.slice(5, 7)}${
                    posseDia ? ` · posse ${partnerShort(posseDia)}` : ""
                  }`
                : voosMes.length > 0
                  ? `Voos em ${mesNomeApenas}`
                  : `Sem voos em ${mesNomeApenas}`}
            </p>
            {diaAtivo ? (
              <button
                type="button"
                onClick={() => setDiaSelecionado(null)}
                className="text-[11px] font-bold text-[#8A6E45] hover:underline"
              >
                Ver mês
              </button>
            ) : (
              <span className="rounded-full bg-tse-soft px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#8A6E45] uppercase">
                {voosMes.length} voo(s)
              </span>
            )}
          </div>

          {/* Linha do tempo compacta estilo app nativo */}
          {voosPreview.length > 0 ? (
            <ul className="mt-2.5 divide-y divide-[#F1F2F5]">
              {voosPreview.map((trip) => {
                const primeiraData = trip.legs[0]?.date ?? "";
                const horasDoVoo = tripHours(trip);
                const horas = horasDoVoo.voadas + horasDoVoo.previstas;
                return (
                  <li key={trip.id}>
                    <Link
                      href={`/itinerarios/${trip.id}`}
                      className="flex items-center gap-3 py-2.5 transition hover:opacity-80"
                    >
                      <span className="w-12 shrink-0 text-[11px] font-semibold tabular-nums text-tse-muted">
                        {primeiraData ? `${primeiraData.slice(8, 10)}/${primeiraData.slice(5, 7)}` : "—"}
                        {horas > 0 ? (
                          <span className="block text-[10px] font-normal">
                            {formatHours(horas)}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: corDoSocio(trip.requestedBy) }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold text-[#101820]">
                          {itineraryRoute(trip)}
                        </span>
                        <span className="block truncate text-[11px] text-tse-muted">
                          {partnerShort(trip.requestedBy)} · {PURPOSE_LABEL[trip.purpose]}
                        </span>
                      </span>
                      <Seta className="size-4 shrink-0 text-[#C4C8D0]" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2.5 rounded-2xl bg-[#F7F8FA] px-3.5 py-3 text-[12px] text-tse-muted">
              {diaAtivo
                ? "Nenhum voo marcado neste dia. Toque em outro dia para consultar."
                : "Toque em um dia no calendário para ver posse na escala ou voos."}
            </p>
          )}

          {faixas.length > 0 ? (
            <div className="mt-3 space-y-1.5 border-t border-[#F1F2F5] pt-3">
              <div className="flex h-2 overflow-hidden rounded-full bg-[#F1F2F5]">
                {faixas.map((faixa) => (
                  <span
                    key={`${faixa.partnerId}-${faixa.inicio}`}
                    title={`${String(faixa.inicio).padStart(2, "0")}–${String(faixa.fim).padStart(2, "0")} ${partnerShort(faixa.partnerId)}`}
                    style={{
                      width: `${(faixa.dias / Math.max(diasNoMes, 1)) * 100}%`,
                      background: corDoSocio(faixa.partnerId),
                    }}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-tse-muted">
                {faixas.map((faixa) => (
                  <span
                    key={`legenda-${faixa.partnerId}-${faixa.inicio}`}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ background: corDoSocio(faixa.partnerId) }}
                    />
                    {String(faixa.inicio).padStart(2, "0")}–{String(faixa.fim).padStart(2, "0")}{" "}
                    {partnerShort(faixa.partnerId)}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F2F5] pt-2.5">
            <p className="text-[11px] text-tse-muted">
              Anel = escala · Ponto = voo{partnerId ? "" : " · Toque no dia"}.
            </p>
            {aeronaveEscala ? (
              <button
                type="button"
                onClick={() => setEditandoEscala((atual) => !atual)}
                className="inline-flex items-center gap-1 rounded-full bg-tse-soft px-3 py-1 text-[11px] font-bold text-[#8A6E45]"
              >
                <Pencil className="size-3" aria-hidden />
                {editandoEscala ? "Fechar escala" : "Editar escala"}
              </button>
            ) : null}
          </div>

          {editandoEscala && aeronaveEscala ? (
            <EditorEscala
              month={mesAtivo}
              aircraftId={aeronaveEscala}
              faixas={escalasIn(mesAtivo, aeronaveEscala)}
            />
          ) : null}
        </div>
      </section>

      {resumo.length > 0 ? (
        <section className="hidden rounded-2xl border border-[#EEF0F3] bg-white p-4 shadow-sm sm:block sm:p-5">
          <p className="text-[13px] font-bold">Dias com a aeronave × escala</p>
          <ul className="mt-3 space-y-4">
            {resumo.map((item) => (
              <li key={item.partnerId}>
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="inline-flex min-w-0 items-center gap-2 font-bold">
                    <span
                      className="size-3 shrink-0 rounded-sm"
                      style={{ background: corDoSocio(item.partnerId) }}
                    />
                    <span className="truncate">{partnerShort(item.partnerId)}</span>
                    <span className="font-semibold text-tse-muted">{formatPercent(item.pct)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-bold tabular-nums">
                      {item.dias} / {item.dias} dias
                    </span>
                    <span className="block text-[11px] text-tse-muted">na escala</span>
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-tse-bg">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.max(4, item.pct * 100)}%`,
                      background: corDoSocio(item.partnerId),
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[12px] text-tse-muted">
            A linha vertical da cota fica no painel. Aqui a cor marca a posse do dia.
          </p>
          {compacto ? (
            <div className="mt-3">
              <Link
                href="/itinerarios"
                className="inline-flex items-center gap-1 text-[13px] font-bold text-tse-olive"
              >
                Ver lista de voos
                <Seta className="size-4" aria-hidden />
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}

      {compacto ? (
        <div className="sm:hidden">
          <Link
            href="/itinerarios"
            className="inline-flex items-center gap-1 text-[13px] font-bold text-tse-olive"
          >
            Ver lista de voos
            <Seta className="size-4" aria-hidden />
          </Link>
        </div>
      ) : null}

      {!compacto ? (
        <section className="rounded-2xl border border-[#EEF0F3] bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-bold">
                {diaAtivo ? `Voos em ${formatDiaMes(diaAtivo)}` : "Voos do dia"}
              </p>
              <p className="mt-0.5 text-[12px] text-tse-muted">
                {!diaAtivo
                  ? "Toque em um dia no calendário."
                  : posseDia
                    ? `Período de ${partnerShort(posseDia)}${
                        voosDoDia.length === 0
                          ? " · nenhum voo"
                          : ` · ${voosDoDia.length} voo${voosDoDia.length === 1 ? "" : "s"}`
                      }`
                    : voosDoDia.length === 0
                      ? "Dia sem posse na escala."
                      : `${voosDoDia.length} voo${voosDoDia.length === 1 ? "" : "s"} · sem posse cadastrada`}
              </p>
            </div>
            <Link
              href="/itinerarios/novo"
              className="inline-flex items-center gap-1 text-[13px] font-bold text-tse-olive"
            >
              <Plus className="size-4" aria-hidden />
              Marcar
            </Link>
          </div>

          {!diaAtivo ? (
            <div className="mt-3">
              <EmptyState>Escolha um dia para ver os voos.</EmptyState>
            </div>
          ) : voosDoDia.length === 0 ? (
            <div className="mt-3">
              <EmptyState>Toque em outro dia ou marque um voo.</EmptyState>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-[#EEEEEE]">
              {voosDoDia.map((trip) => (
                <li key={trip.id}>
                  <CartaoVoo
                    trip={trip}
                    mostrarSocio
                    possePartnerId={posseDia}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : diaAtivo && voosDoDia.length > 0 ? (
        <section className="rounded-2xl border border-[#EEF0F3] bg-white p-4 shadow-sm sm:p-5">
          <p className="text-[13px] font-bold">
            Voos em {formatDiaMes(diaAtivo)}
            {posseDia ? (
              <span className="font-normal text-tse-muted">
                {" "}
                · período de {partnerShort(posseDia)}
              </span>
            ) : null}
          </p>
          <ul className="mt-2 divide-y divide-[#EEEEEE]">
            {voosDoDia.slice(0, 3).map((trip) => (
              <li key={trip.id}>
                <CartaoVoo trip={trip} mostrarSocio possePartnerId={posseDia} />
              </li>
            ))}
          </ul>
          {voosDoDia.length > 3 ? (
            <Link
              href="/itinerarios"
              className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-tse-olive"
            >
              Ver todos os voos do dia
              <Seta className="size-4" aria-hidden />
            </Link>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

function EditorEscala({
  month,
  aircraftId,
  faixas,
}: {
  month: string;
  aircraftId: string;
  faixas: FaixaEscala[];
}) {
  const base = useDados();
  const craft = getAircraft(aircraftId);
  const ultimo = new Date(
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)),
    0,
  ).getDate();
  const [partnerId, setPartnerId] = useState<string>(base.partners[0]?.id ?? "");
  const [inicio, setInicio] = useState<string>("1");
  const [fim, setFim] = useState<string>(String(Math.min(10, ultimo)));
  const [erro, setErro] = useState<string>("");

  function adicionar() {
    const startDay = Number(inicio);
    const endDay = Number(fim);
    const item: FaixaEscala = {
      id: criarId("esc"),
      aircraftId,
      month,
      partnerId,
      startDay,
      endDay,
    };
    const falha = salvarFaixaEscala(item);
    if (falha) {
      setErro(falha);
      return;
    }
    setErro("");
  }

  return (
    <div className="mt-3 rounded-xl border border-[#FFF8E0] bg-[#F7F5FB] p-3">
      <p className="text-[12px] font-bold text-[#8A6E45]">
        Escala · {craft?.registration ?? aircraftId} · {month}
      </p>
      <p className="mt-0.5 text-[11px] text-tse-muted">
        Cadastre quem fica com a aeronave em cada faixa de dias. O custo do voo continua com quem
        pediu.
      </p>

      {faixas.length > 0 ? (
        <ul className="mt-2 divide-y divide-[#FFF8E0]">
          {faixas.map((faixa) => (
            <li key={faixa.id} className="flex items-center justify-between gap-2 py-2">
              <span className="inline-flex min-w-0 items-center gap-2 text-[13px]">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: corDoSocio(faixa.partnerId) }}
                />
                <span className="truncate font-semibold">
                  {partnerShort(faixa.partnerId)}
                </span>
                <span className="tabular-nums text-tse-muted">
                  {String(faixa.startDay).padStart(2, "0")}–{String(faixa.endDay).padStart(2, "0")}
                </span>
              </span>
              <button
                type="button"
                onClick={() => excluirFaixaEscala(faixa.id)}
                className="inline-flex size-8 items-center justify-center rounded-full text-tse-muted hover:bg-white hover:text-[#8B5E3C]"
                aria-label={`Remover faixa de ${partnerShort(faixa.partnerId)}`}
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[12px] text-tse-muted">Nenhuma faixa neste mês.</p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="col-span-2 block text-[11px] font-semibold text-tse-muted sm:col-span-1">
          Sócio
          <select
            value={partnerId}
            onChange={(event) => setPartnerId(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[#FFF8E0] bg-white px-2 py-1.5 text-[13px] text-tse-text"
          >
            {base.partners.map((item) => (
              <option key={item.id} value={item.id}>
                {item.shortName}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] font-semibold text-tse-muted">
          De
          <input
            type="number"
            min={1}
            max={ultimo}
            value={inicio}
            onChange={(event) => setInicio(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[#FFF8E0] bg-white px-2 py-1.5 text-[13px] tabular-nums text-tse-text"
          />
        </label>
        <label className="block text-[11px] font-semibold text-tse-muted">
          Até
          <input
            type="number"
            min={1}
            max={ultimo}
            value={fim}
            onChange={(event) => setFim(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[#FFF8E0] bg-white px-2 py-1.5 text-[13px] tabular-nums text-tse-text"
          />
        </label>
        <div className="col-span-2 flex items-end sm:col-span-1">
          <button
            type="button"
            onClick={adicionar}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-tse-olive px-3 py-1.5 text-[12px] font-bold text-tse-text"
          >
            <Plus className="size-3.5" aria-hidden />
            Incluir
          </button>
        </div>
      </div>
      {erro ? <p className="mt-2 text-[12px] font-semibold text-[#8B5E3C]">{erro}</p> : null}
    </div>
  );
}

function montarGrade(
  mesId: string,
  voos: Itinerary[],
  escalas: FaixaEscala[],
): DiaAgenda[] {
  const [anoTexto, mesTexto] = mesId.split("-");
  const ano = Number(anoTexto);
  const mes = Number(mesTexto);
  if (!ano || !mes) return [];

  const primeiro = new Date(ano, mes - 1, 1);
  const totalDias = new Date(ano, mes, 0).getDate();
  const offset = primeiro.getDay();
  const porDia = new Map<string, Itinerary[]>();

  for (const trip of voos) {
    const datas = new Set(trip.legs.map((leg) => leg.date.slice(0, 10)));
    for (const data of datas) {
      if (!data.startsWith(mesId)) continue;
      const lista = porDia.get(data) ?? [];
      lista.push(trip);
      porDia.set(data, lista);
    }
  }

  function posseNoDia(dia: number): string | null {
    const faixa = escalas.find((item) => dia >= item.startDay && dia <= item.endDay);
    return faixa?.partnerId ?? null;
  }

  const celulas: DiaAgenda[] = [];
  for (let i = 0; i < offset; i += 1) {
    celulas.push({
      iso: `${mesId}-pad-${i}`,
      dia: 0,
      foraDoMes: true,
      partnerId: null,
      voos: [],
    });
  }

  for (let dia = 1; dia <= totalDias; dia += 1) {
    const iso = `${mesId}-${String(dia).padStart(2, "0")}`;
    celulas.push({
      iso,
      dia,
      foraDoMes: false,
      partnerId: posseNoDia(dia),
      voos: porDia.get(iso) ?? [],
    });
  }

  return celulas;
}

function resumoSocios(grade: DiaAgenda[]): ResumoSocio[] {
  const diasMes = grade.filter((item) => !item.foraDoMes).length;
  const contagem = new Map<string, number>();
  for (const dia of grade) {
    if (dia.foraDoMes || !dia.partnerId) continue;
    contagem.set(dia.partnerId, (contagem.get(dia.partnerId) ?? 0) + 1);
  }
  return [...contagem.entries()]
    .map(([partnerId, dias]) => ({
      partnerId,
      dias,
      pct: diasMes > 0 ? dias / diasMes : 0,
    }))
    .sort((a, b) => b.dias - a.dias);
}

function faixasDoMes(grade: DiaAgenda[]): FaixaSocio[] {
  const dias = grade.filter((item) => !item.foraDoMes);
  const faixas: FaixaSocio[] = [];
  let atual: FaixaSocio | null = null;

  for (const dia of dias) {
    if (!dia.partnerId) {
      atual = null;
      continue;
    }
    if (atual && atual.partnerId === dia.partnerId && dia.dia === atual.fim + 1) {
      atual.fim = dia.dia;
      atual.dias += 1;
      continue;
    }
    atual = {
      partnerId: dia.partnerId,
      inicio: dia.dia,
      fim: dia.dia,
      dias: 1,
    };
    faixas.push(atual);
  }

  return faixas;
}

function formatDiaMes(iso: string): string {
  const [, , dia] = iso.split("-");
  const mes = Number(iso.slice(5, 7));
  const nomes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${Number(dia)} ${nomes[mes - 1] ?? ""}`;
}

function cidadesCurtas(trip: Itinerary): string {
  const first = trip.legs[0];
  if (!first) return trip.title;
  const nomes = [
    first.fromCity.trim() || first.fromIcao,
    ...trip.legs.map((leg) => leg.toCity.trim() || leg.toIcao),
  ];
  const compact: string[] = [];
  for (const nome of nomes) {
    if (compact[compact.length - 1] !== nome) compact.push(nome);
  }
  return compact.join(" → ");
}

function CartaoVoo({
  trip,
  mostrarSocio,
  possePartnerId,
}: {
  trip: Itinerary;
  mostrarSocio: boolean;
  possePartnerId?: string | null;
}) {
  const hours = tripHours(trip);
  const cost = expensesOfItinerary(trip.id).reduce((sum, item) => sum + item.amount, 0);
  const span = itinerarySpan(trip);
  const vooDeOutro =
    possePartnerId && trip.requestedBy !== possePartnerId
      ? `Voo de ${partnerShort(trip.requestedBy)} no período de ${partnerShort(possePartnerId)}`
      : null;

  return (
    <Link href={`/itinerarios/${trip.id}`} className="flex items-start gap-3 py-3.5">
      <span
        className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-white"
        style={{ background: corDoSocio(trip.requestedBy) }}
      >
        <Plane className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-[15px] font-bold">{cidadesCurtas(trip)}</span>
          <span className="shrink-0 text-[15px] font-bold tabular-nums">
            {formatHours(hours.voadas + hours.previstas)}
          </span>
        </span>
        <span className="mt-0.5 block text-[12px] text-tse-muted">
          {mostrarSocio && !vooDeOutro ? `${partnerShort(trip.requestedBy)} · ` : ""}
          {PURPOSE_LABEL[trip.purpose]}
          {span && span.first !== span.last ? ` · até ${formatDiaMes(span.last)}` : ""}
        </span>
        {vooDeOutro ? (
          <span className="mt-1 block text-[12px] font-semibold text-[#8B5E3C]">
            {vooDeOutro}
          </span>
        ) : null}
        <span className="mt-1 flex flex-wrap items-center gap-2">
          <StatusBadge value={trip.status} />
          <span className="text-[12px] text-tse-muted">{itineraryRoute(trip)}</span>
          {trip.status !== "cancelado" ? (
            <span className="text-[12px] font-semibold tabular-nums text-tse-muted">
              {formatBRL(cost)}
            </span>
          ) : null}
        </span>
      </span>
      <Seta className="mt-1 size-4 shrink-0 text-tse-muted" aria-hidden />
    </Link>
  );
}
