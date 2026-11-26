"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  ChevronRight,
  Layers,
  Megaphone,
  Plane,
  User,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { AcoesRelatorio } from "@/components/relatorios/acoes-relatorio";
import { FiltrosOperacao } from "@/components/shell/filtros-operacao";
import { PageStack } from "@/components/ui/tse";
import { useOperacao } from "@/context/operacao-context";
import { useDados } from "@/hooks/use-dados";
import {
  cn,
  formatBRL,
  formatDateShort,
  formatHours,
  formatPercent,
} from "@/lib/format";
import {
  getAircraft,
  getAlertas,
  getRateio,
  HOJE,
  itinerariesIn,
  itineraryCities,
  itineraryRoute,
  itinerarySpan,
  listAircraft,
  partnerShort,
  sortAgenda,
  type MonthFilter,
} from "@/services/operacao";
import { relatorioPainel } from "@/services/relatorios-operacao";
import type { Aircraft, Itinerary, RateioPartner } from "@/types/operacao";

const DIAS_SEMANA_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const MESES_EXTENSO = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function formatarCompetencia(ym: string): string {
  const [ano, mes] = ym.split("-");
  const idx = Number(mes) - 1;
  if (!ano || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${MESES_EXTENSO[idx]}/${ano}`;
}

function gerarSemana(baseIso: string): Array<{
  iso: string;
  diaSemana: string;
  diaMes: string;
}> {
  const [ano, mes, dia] = baseIso.split("-").map(Number);
  const dataBase = new Date(ano, (mes ?? 1) - 1, dia ?? 1);
  // Começa na segunda-feira da semana de dataBase
  const diaDaSemana = dataBase.getDay();
  const deslocamentoSegunda = diaDaSemana === 0 ? -6 : 1 - diaDaSemana;
  const segunda = new Date(dataBase);
  segunda.setDate(dataBase.getDate() + deslocamentoSegunda);

  return Array.from({ length: 7 }, (_, indice) => {
    const atual = new Date(segunda);
    atual.setDate(segunda.getDate() + indice);
    const y = atual.getFullYear();
    const m = String(atual.getMonth() + 1).padStart(2, "0");
    const d = String(atual.getDate()).padStart(2, "0");
    return {
      iso: `${y}-${m}-${d}`,
      diaSemana: DIAS_SEMANA_CURTOS[atual.getDay()] ?? "",
      diaMes: d,
    };
  });
}

function horarioDoVoo(trip: Itinerary): string {
  const primeiraPerna = trip.legs[0];
  const ultimaPerna = trip.legs[trip.legs.length - 1];
  if (primeiraPerna?.depart && ultimaPerna?.arrive) {
    return `${primeiraPerna.depart} – ${ultimaPerna.arrive}`;
  }
  if (primeiraPerna?.depart) return primeiraPerna.depart;
  const span = itinerarySpan(trip);
  return span ? formatDateShort(span.first) : "Horário a definir";
}

function statusDisponibilidade(craft: Aircraft | undefined): {
  rotulo: string;
  positivo: boolean;
} {
  if (!craft || craft.status === "disponivel") {
    return { rotulo: "Disponível", positivo: true };
  }
  if (craft.status === "em_voo") {
    return { rotulo: "Em voo", positivo: false };
  }
  return { rotulo: "Em manutenção", positivo: false };
}

export function PainelView() {
  useDados();
  const { aircraftId, months, month, partnerId, sessao, setMonths } = useOperacao();
  const [diaSelecionado, setDiaSelecionado] = useState<string>(HOJE);

  // Painel sempre abre no mês atual da operação.
  useEffect(() => {
    const mesAtual = HOJE.slice(0, 7);
    setMonths([mesAtual] as MonthFilter);
  }, [setMonths]);

  const rateio = getRateio(months, aircraftId);
  const eu = partnerId
    ? rateio.partners.find((item) => item.partnerId === partnerId)
    : undefined;
  const ehAdmin = !eu;

  const frota = listAircraft();
  const craft =
    aircraftId !== "todas" ? getAircraft(aircraftId) : frota[0];

  const voosMes = useMemo(
    () => sortAgenda(itinerariesIn(months, aircraftId)),
    [months, aircraftId],
  );

  const semana = useMemo(() => gerarSemana(HOJE), []);

  const voosDoDia = useMemo(() => {
    const filtrados = voosMes.filter((trip) => {
      const span = itinerarySpan(trip);
      if (!span) return false;
      return diaSelecionado >= span.first && diaSelecionado <= span.last;
    });
    return filtrados;
  }, [voosMes, diaSelecionado]);

  const voosExibidos = voosDoDia.length > 0 ? voosDoDia : voosMes.slice(0, 3);
  const mostrandoProximos = voosDoDia.length === 0 && voosMes.length > 0;

  const proximoVoo = useMemo(() => {
    const futuros = voosMes.filter((trip) => {
      const span = itinerarySpan(trip);
      return span ? span.last >= HOJE : false;
    });
    return futuros[0] ?? voosMes[0];
  }, [voosMes]);

  const alertas = getAlertas(months, aircraftId);

  // Cálculos KPIs (Sócio vs Admin)
  const primeiroNome = sessao.nome.trim().split(/\s+/)[0] || "Piloto";
  const cotaSocio =
    eu && craft
      ? craft.ownership.find((owner) => owner.partnerId === eu.partnerId)?.share ?? 0
      : 0;
  const totalCotas = craft?.ownership.length ?? rateio.partners.length;

  const horasMes = eu
    ? eu.hours
    : rateio.partners.reduce((soma, item) => soma + item.hours, 0);
  const aportesMes = eu ? eu.pago : rateio.pago;
  const despesasMes = eu ? eu.total : rateio.total;
  const saldoMes = aportesMes - despesasMes;

  const disp = statusDisponibilidade(craft);
  const competenciaLabel = formatarCompetencia(month);

  return (
    <PageStack>
      {/* Hero Banner Executivo + 3 KPIs flutuantes */}
      <section className="-mx-4 -mt-5 sm:mx-0 sm:mt-0">
        <div className="relative overflow-hidden bg-[#101820] px-5 pt-20 pb-16 text-white sm:rounded-[28px] sm:px-7 sm:pt-8 sm:pb-20">
          <img
            src="/images/fundo-inicio.jpg"
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full object-cover object-[75%_65%] opacity-85 select-none"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#101820]/95 via-[#101820]/75 to-[#101820]/20"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101820]/80 via-transparent to-[#101820]/30"
            aria-hidden
          />

          <div className="relative z-10 max-w-[440px]">
            <p className="text-[13px] font-medium text-[#C4A77D]">
              Olá, {primeiroNome}
            </p>
            <h1 className="mt-1 text-[26px] leading-[1.15] font-bold tracking-tight text-white sm:text-[32px]">
              Sua operação,
              <br />
              em um só lugar.
            </h1>
            <p className="mt-2 text-[13px] leading-5 text-white/75 sm:text-[14px]">
              {ehAdmin
                ? "Visão consolidada da agenda, despesas, aportes e disponibilidade da frota."
                : "Agenda, despesas, aportes e a disponibilidade da aeronave."}
            </p>
          </div>
        </div>

        {/* 3 Cards KPI sobrepostos à base do Hero */}
        <div className="relative z-20 -mt-10 grid grid-cols-3 gap-2.5 px-4 sm:gap-4 sm:px-5">
          {/* Card 1: Participação (Sócio) ou Frota/Sócios (Admin) */}
          <div className="rounded-2xl border border-[#ECEEF2] bg-white p-3 shadow-[0_8px_24px_rgba(16,24,32,0.08)] sm:p-4">
            <div className="flex items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F7F1E7] text-[#8A6E45] sm:size-8">
                {ehAdmin ? (
                  <Users className="size-4" aria-hidden />
                ) : (
                  <User className="size-4" aria-hidden />
                )}
              </span>
              <span className="truncate text-[11px] font-medium text-tse-muted sm:text-[12px]">
                {ehAdmin ? "Cotistas" : "Minha participação"}
              </span>
            </div>
            <p className="mt-2.5 text-[18px] font-bold tracking-tight tabular-nums text-[#101820] sm:text-[22px]">
              {ehAdmin ? `${rateio.partners.length} sócios` : formatPercent(cotaSocio)}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-tse-muted">
              {ehAdmin
                ? `${frota.length} aeronave(s)`
                : totalCotas > 0
                  ? `1 de ${totalCotas} cotas`
                  : "Cota ativa"}
            </p>
          </div>

          {/* Card 2: Horas no mês */}
          <div className="rounded-2xl border border-[#ECEEF2] bg-white p-3 shadow-[0_8px_24px_rgba(16,24,32,0.08)] sm:p-4">
            <div className="flex items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F7F1E7] text-[#8A6E45] sm:size-8">
                <Plane className="size-4" aria-hidden />
              </span>
              <span className="truncate text-[11px] font-medium text-tse-muted sm:text-[12px]">
                {ehAdmin ? "Horas (mês)" : "Minhas horas"}
              </span>
            </div>
            <p className="mt-2.5 text-[18px] font-bold tracking-tight tabular-nums text-[#101820] sm:text-[22px]">
              {formatHours(horasMes)}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-[#279B78]">
              {voosMes.length} voo(s) no mês
            </p>
          </div>

          {/* Card 3: Saldo */}
          <Link
            href="/rateio"
            className="group rounded-2xl border border-[#ECEEF2] bg-white p-3 shadow-[0_8px_24px_rgba(16,24,32,0.08)] transition hover:border-[#C4A77D] sm:p-4"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F7F1E7] text-[#8A6E45] sm:size-8">
                  <Wallet className="size-4" aria-hidden />
                </span>
                <span className="truncate text-[11px] font-medium text-tse-muted sm:text-[12px]">
                  {ehAdmin ? "Saldo geral" : "Meu saldo"}
                </span>
              </div>
              <ChevronRight
                className="hidden size-4 shrink-0 text-tse-muted transition group-hover:translate-x-0.5 group-hover:text-[#101820] sm:block"
                aria-hidden
              />
            </div>
            <p
              className={cn(
                "mt-2.5 truncate text-[16px] font-bold tracking-tight tabular-nums sm:text-[22px]",
                saldoMes >= 0 ? "text-[#101820]" : "text-[#B91C1C]",
              )}
            >
              {formatBRL(saldoMes)}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-tse-muted">
              {competenciaLabel}
            </p>
          </Link>
        </div>
      </section>

      {/* Filtros discretos de período / aeronave */}
      <FiltrosOperacao legenda="O período altera o resumo da operação e o rateio." />

      {/* Card Agenda Semanal */}
      <section className="rounded-[24px] border border-[#ECEEF2] bg-white p-4 shadow-[0_4px_20px_rgba(16,24,32,0.04)] sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-xl bg-[#F7F1E7] text-[#8A6E45]">
              <Calendar className="size-4" aria-hidden />
            </span>
            <h2 className="text-[16px] font-bold tracking-tight text-[#101820]">
              Agenda
            </h2>
          </div>
          <Link
            href="/itinerarios"
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#101820] transition hover:text-[#8A6E45]"
          >
            Ver agenda completa
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>

        {/* Strip de 7 dias da semana */}
        <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
          {semana.map((dia) => {
            const ativo = dia.iso === diaSelecionado;
            const temVooNoDia = voosMes.some((trip) => {
              const span = itinerarySpan(trip);
              return span ? dia.iso >= span.first && dia.iso <= span.last : false;
            });
            return (
              <button
                key={dia.iso}
                type="button"
                onClick={() => setDiaSelecionado(dia.iso)}
                className={cn(
                  "flex flex-col items-center justify-center rounded-2xl py-2.5 transition active:scale-95",
                  ativo
                    ? "bg-[#101820] text-[#C4A77D] shadow-[0_6px_16px_rgba(16,24,32,0.22)]"
                    : "bg-[#F5F6F8] text-[#101820] hover:bg-[#ECEEF2]",
                )}
              >
                <span
                  className={cn(
                    "text-[11px] font-medium",
                    ativo ? "text-white/75" : "text-tse-muted",
                  )}
                >
                  {dia.diaSemana}
                </span>
                <span className="mt-0.5 text-[15px] font-bold tabular-nums">
                  {dia.diaMes}
                </span>
                <span
                  className={cn(
                    "mt-1 size-1.5 rounded-full",
                    temVooNoDia
                      ? ativo
                        ? "bg-[#C4A77D]"
                        : "bg-[#279B78]"
                      : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>

        {/* Lista de voos do dia selecionado (ou próximos do mês) */}
        <div className="mt-4">
          {mostrandoProximos ? (
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-tse-muted uppercase">
              Sem voos neste dia · Próximos voos do período
            </p>
          ) : null}

          {voosExibidos.length === 0 ? (
            <div className="rounded-2xl bg-[#F5F6F8] px-4 py-5 text-center text-[13px] text-tse-muted">
              Nenhum voo agendado para este período.
            </div>
          ) : (
            <ul className="divide-y divide-[#ECEEF2]">
              {voosExibidos.map((trip) => {
                const confirmado =
                  trip.status === "concluido" ||
                  trip.status === "confirmado" ||
                  trip.status === "em_voo";
                return (
                  <li key={trip.id}>
                    <Link
                      href={`/itinerarios/${trip.id}`}
                      className="flex items-center gap-3 py-3 transition hover:bg-[#F5F6F8]/60"
                    >
                      <span
                        className={cn(
                          "size-2.5 shrink-0 rounded-full",
                          confirmado ? "bg-[#279B78]" : "bg-[#64748B]",
                        )}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold tabular-nums text-[#101820]">
                          {horarioDoVoo(trip)}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] font-semibold text-[#101820]">
                          {itineraryRoute(trip)}
                        </p>
                        <p className="truncate text-[12px] text-tse-muted">
                          {itineraryCities(trip)}
                          {trip.requestedBy
                            ? ` · ${partnerShort(trip.requestedBy)}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                            confirmado
                              ? "bg-[#E6F6F1] text-[#279B78]"
                              : "bg-[#F7F1E7] text-[#8A6E45]",
                          )}
                        >
                          {confirmado ? "Confirmado" : "Previsto"}
                        </span>
                        <span className="text-[11px] text-tse-muted">
                          {trip.legs.length} trecho(s)
                        </span>
                      </div>
                      <ChevronRight
                        className="size-4 shrink-0 text-tse-muted"
                        aria-hidden
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Grade 2 colunas: Financeiro + Disponibilidade da aeronave */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Card Financeiro */}
        <section className="flex flex-col justify-between rounded-[24px] border border-[#ECEEF2] bg-white p-4 shadow-[0_4px_20px_rgba(16,24,32,0.04)] sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-xl bg-[#F7F1E7] text-[#8A6E45]">
                  <Layers className="size-4" aria-hidden />
                </span>
                <h2 className="text-[15px] font-bold tracking-tight text-[#101820]">
                  {ehAdmin ? "Financeiro da operação" : "Financeiro do sócio"}
                </h2>
              </div>
              <span className="text-[12px] font-medium text-tse-muted">
                {competenciaLabel}
              </span>
            </div>

            <div className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-tse-muted">
                  <ArrowUp className="size-3.5 text-[#279B78]" aria-hidden />
                  Aportes realizados
                </span>
                <span className="font-bold tabular-nums text-[#101820]">
                  {formatBRL(aportesMes)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-tse-muted">
                  <ArrowDown className="size-3.5 text-[#B91C1C]" aria-hidden />
                  {ehAdmin ? "Despesas totais" : "Despesas rateadas"}
                </span>
                <span className="font-bold tabular-nums text-[#101820]">
                  {formatBRL(despesasMes)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#ECEEF2] pt-3.5">
              <span className="text-[14px] font-bold text-[#101820]">
                Saldo do mês
              </span>
              <span
                className={cn(
                  "text-[18px] font-bold tabular-nums",
                  saldoMes >= 0 ? "text-[#279B78]" : "text-[#B91C1C]",
                )}
              >
                {formatBRL(saldoMes)}
              </span>
            </div>
          </div>

          <Link
            href="/rateio"
            className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#101820] text-[13px] font-bold text-[#C4A77D] shadow-[0_6px_16px_rgba(16,24,32,0.18)] transition hover:bg-[#233746]"
          >
            Ver extrato completo
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>

        {/* Card Disponibilidade da aeronave */}
        <section className="flex flex-col justify-between rounded-[24px] border border-[#ECEEF2] bg-white p-4 shadow-[0_4px_20px_rgba(16,24,32,0.04)] sm:p-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-[#F7F1E7] text-[#8A6E45]">
                <Plane className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="text-[15px] font-bold tracking-tight text-[#101820]">
                  Disponibilidade da aeronave
                </h2>
                {craft ? (
                  <p className="text-[11px] font-medium text-tse-muted">
                    {craft.registration} · {craft.manufacturer} {craft.model}
                  </p>
                ) : null}
              </div>
            </div>

            <div
              className={cn(
                "mt-4 flex items-center gap-2.5 rounded-2xl px-4 py-3",
                disp.positivo ? "bg-[#E6F6F1]" : "bg-[#F7F1E7]",
              )}
            >
              <span
                className={cn(
                  "size-2.5 rounded-full",
                  disp.positivo ? "bg-[#279B78]" : "bg-[#C4A77D]",
                )}
                aria-hidden
              />
              <span
                className={cn(
                  "text-[15px] font-bold",
                  disp.positivo ? "text-[#279B78]" : "text-[#8A6E45]",
                )}
              >
                {disp.rotulo}
              </span>
            </div>

            <div className="mt-4 flex items-start gap-2.5 text-[13px]">
              <Calendar
                className="mt-0.5 size-4 shrink-0 text-tse-muted"
                aria-hidden
              />
              <div className="min-w-0">
                <p className="text-[12px] text-tse-muted">Próximo compromisso:</p>
                <p className="mt-0.5 truncate font-bold text-[#101820]">
                  {proximoVoo
                    ? `${horarioDoVoo(proximoVoo)} (${itineraryRoute(proximoVoo)})`
                    : "Sem compromissos futuros"}
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/itinerarios"
            className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#F7F1E7] text-[13px] font-bold text-[#101820] transition hover:bg-[#EFE5D4]"
          >
            <Calendar className="size-4 text-[#8A6E45]" aria-hidden />
            Reservar aeronave
          </Link>
        </section>
      </div>

      {/* Situação resumida dos sócios (apenas para Admin) */}
      {ehAdmin && rateio.partners.length > 0 ? (
        <ResumoSociosAdmin partners={rateio.partners} />
      ) : null}

      {/* Card Alertas & Informes */}
      <section className="rounded-[24px] border border-[#ECEEF2] bg-white p-4 shadow-[0_4px_20px_rgba(16,24,32,0.04)] sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-[#F7F1E7] text-[#8A6E45]">
            <Megaphone className="size-4" aria-hidden />
          </span>
          <h2 className="text-[15px] font-bold tracking-tight text-[#101820]">
            Alertas &amp; Informes
          </h2>
        </div>

        {alertas.length === 0 ? (
          <div className="mt-3 rounded-2xl bg-[#F5F6F8] px-4 py-3.5 text-[13px] text-tse-muted">
            Tudo em dia com a manutenção, documentos e finanças da operação.
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {alertas.slice(0, 4).map((alerta) => (
              <li key={alerta.id}>
                <Link
                  href={alerta.href}
                  className="flex items-center gap-3 rounded-2xl border border-[#ECEEF2] bg-[#F5F6F8]/60 px-3.5 py-3 transition hover:border-[#C4A77D] hover:bg-white"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#F7F1E7] text-[#8A6E45]">
                    <Wrench className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-[#101820]">
                      {alerta.title}
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-tse-muted">
                      {alerta.detail}
                    </p>
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-tse-muted"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AcoesRelatorio
        titulo="Relatório do painel"
        texto={
          eu
            ? "Baixa faturado / previsto / provisionado e a sua conta neste período em PDF ou Excel."
            : "Baixa faturado / previsto / provisionado e a situação de cada sócio em PDF ou Excel."
        }
        gerar={() => relatorioPainel(months, aircraftId, partnerId)}
      />
    </PageStack>
  );
}

function ResumoSociosAdmin({ partners }: { partners: RateioPartner[] }) {
  return (
    <section className="rounded-[24px] border border-[#ECEEF2] bg-white p-4 shadow-[0_4px_20px_rgba(16,24,32,0.04)] sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-[#F7F1E7] text-[#8A6E45]">
            <Users className="size-4" aria-hidden />
          </span>
          <h2 className="text-[15px] font-bold tracking-tight text-[#101820]">
            Situação dos sócios
          </h2>
        </div>
        <Link
          href="/rateio"
          className="text-[12px] font-semibold text-[#8A6E45] hover:underline"
        >
          Ver rateio
        </Link>
      </div>
      <ul className="mt-3 divide-y divide-[#ECEEF2]">
        {partners.map((item) => {
          const saldo = item.pago - item.total;
          return (
            <li
              key={item.partnerId}
              className="flex items-center justify-between gap-3 py-2.5 text-[13px]"
            >
              <div className="min-w-0">
                <p className="truncate font-bold text-[#101820]">
                  {partnerShort(item.partnerId)}
                </p>
                <p className="text-[11px] text-tse-muted">
                  {formatHours(item.hours)} · Aportado {formatBRL(item.pago)}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-bold tabular-nums",
                  saldo >= 0
                    ? "bg-[#E6F6F1] text-[#279B78]"
                    : "bg-[#FEE2E2] text-[#B91C1C]",
                )}
              >
                {formatBRL(saldo)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
