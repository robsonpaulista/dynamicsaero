import { ABASTECIMENTOS_VIBRA, type AbastecimentoVibra } from "@/data/caso-real";
import { cidadeDoIcao } from "@/data/aerodromos";
import { getBase, novoId, updateBase } from "@/services/dados";
import { litrosConsumidosTrecho, matchesAircraft } from "@/services/operacao";
import type { AbastecimentoManual } from "@/types/operacao";

export type ResultadoAlocacaoVibra =
  | { ok: true }
  | { ok: false; motivo: string };

/** Todos os abastecimentos Vibra: importados dos PDFs + incluídos manualmente. */
export function listarAbastecimentosVibra(): AbastecimentoVibra[] {
  const socios = new Map(
    (getBase().sociosAbastecimentoVibra ?? []).map((item) => [item.abastecimentoId, item]),
  );
  const manuais: AbastecimentoVibra[] = (getBase().abastecimentosManuais ?? []).map((item) => {
    const socio = socios.get(item.id);
    return {
      id: item.id,
      referencia: item.referencia,
      numeroEntrega: null,
      date: item.date,
      icao: item.icao,
      cidade: item.cidade,
      destinoIcao: null,
      litros: item.litros,
      densidade: null,
      arquivo: item.arquivo ?? "",
      anexoUrl: item.anexoUrl ?? "",
      notaNumero: item.notaNumero,
      notaDate: item.date,
      notaAmount: item.notaAmount,
      notaAtribuicao: null,
      partnerId: socio?.partnerId ?? item.partnerId ?? null,
      litrosProprios: socio?.litrosProprios ?? null,
    };
  });
  const importados: AbastecimentoVibra[] = ABASTECIMENTOS_VIBRA.map((item) => {
    const socio = socios.get(item.id);
    return {
      ...item,
      partnerId: socio?.partnerId ?? item.partnerId ?? null,
      litrosProprios: socio?.litrosProprios ?? null,
    };
  });
  return [...importados, ...manuais].sort(
    (left, right) =>
      left.date.localeCompare(right.date) || left.referencia.localeCompare(right.referencia),
  );
}

export type NovoAbastecimentoInput = {
  date: string;
  icao: string;
  cidade?: string | null;
  referencia?: string | null;
  notaNumero?: string | null;
  litros: number;
  notaAmount: number | null;
  partnerId?: string | null;
  observacao?: string | null;
  arquivo?: string | null;
  anexoUrl?: string | null;
  legIds?: string[];
};

export type ResultadoInclusaoAbastecimento =
  | { ok: true; abastecimento: AbastecimentoManual }
  | { ok: false; motivo: string };

/** Inclui um abastecimento manual e, se informado, já aloca aos trechos escolhidos. */
export function incluirAbastecimentoManual(
  input: NovoAbastecimentoInput,
): ResultadoInclusaoAbastecimento {
  const date = input.date.trim();
  const icao = input.icao.trim().toUpperCase();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, motivo: "Informe uma data válida." };
  }
  if (!/^[A-Z0-9]{4}$/.test(icao)) {
    return { ok: false, motivo: "Informe um código ICAO válido com 4 caracteres (ex.: SBTE)." };
  }
  if (!(input.litros > 0)) {
    return { ok: false, motivo: "Informe a quantidade de litros maior que zero." };
  }
  if (input.notaAmount != null && input.notaAmount < 0) {
    return { ok: false, motivo: "O valor da nota não pode ser negativo." };
  }

  const id = novoId("abast-manual");
  const notaNumero = input.notaNumero?.trim() || null;
  const referencia =
    input.referencia?.trim() ||
    notaNumero ||
    `M-${date.replace(/-/g, "").slice(2)}`;
  const cidade =
    input.cidade?.trim() ||
    cidadeDoIcao(icao, "", getBase().aerodromos) ||
    null;

  const novo: AbastecimentoManual = {
    id,
    referencia,
    date,
    icao,
    cidade,
    litros: Math.round(input.litros * 100) / 100,
    notaAmount:
      input.notaAmount != null && Number.isFinite(input.notaAmount)
        ? Math.round(input.notaAmount * 100) / 100
        : null,
    notaNumero,
    partnerId: input.partnerId?.trim() || null,
    observacao: input.observacao?.trim() || null,
    arquivo: input.arquivo?.trim() || null,
    anexoUrl: input.anexoUrl?.trim() || null,
  };

  const legIds = [...new Set((input.legIds ?? []).filter(Boolean))];

  updateBase((base) => {
    const ocupados = new Set(legIds);
    const alocacoesRestantes = (base.alocacoesVibra ?? []).filter(
      (item) => !ocupados.has(item.legId),
    );
    return {
      ...base,
      abastecimentosManuais: [...(base.abastecimentosManuais ?? []), novo],
      alocacoesVibra:
        legIds.length > 0
          ? [...alocacoesRestantes, ...legIds.map((legId) => ({ legId, abastecimentoId: id }))]
          : base.alocacoesVibra ?? [],
    };
  });

  return { ok: true, abastecimento: novo };
}

/** Remove um abastecimento incluído manualmente e suas alocações. */
export function removerAbastecimentoManual(abastecimentoId: string): void {
  if (!abastecimentoId) return;
  updateBase((base) => ({
    ...base,
    abastecimentosManuais: (base.abastecimentosManuais ?? []).filter(
      (item) => item.id !== abastecimentoId,
    ),
    alocacoesVibra: (base.alocacoesVibra ?? []).filter(
      (item) => item.abastecimentoId !== abastecimentoId,
    ),
  }));
}

type TrechoOrigem = {
  legId: string;
  date: string;
  fromIcao: string;
  ordem: number;
};

function listarTrechosOrigem(aircraftFilter = "psjsa"): TrechoOrigem[] {
  const trechos: TrechoOrigem[] = [];
  for (const trip of getBase().itineraries) {
    if (trip.status === "cancelado") continue;
    if (!matchesAircraft(trip.aircraftId, aircraftFilter)) continue;
    for (const leg of trip.legs) {
      const litros = litrosConsumidosTrecho(trip.aircraftId, leg.blockHours);
      if (!(leg.blockHours > 0) && !(litros > 0)) continue;
      trechos.push({
        legId: leg.id,
        date: leg.date,
        fromIcao: leg.fromIcao,
        ordem: leg.ordem ?? (Number.parseInt(leg.id.replace(/\D+/g, ""), 10) || 0),
      });
    }
  }
  return trechos.sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.ordem - right.ordem ||
      left.legId.localeCompare(right.legId, undefined, { numeric: true }),
  );
}

/**
 * O 1º trecho da NF (ordem operacional) precisa partir do ICAO do abastecimento.
 * Trechos seguintes podem usar o saldo sem tocar o aeroporto.
 */
export function validarOrigemAbastecimentoVibra(
  legIdsNovos: string[],
  abastecimentoId: string,
  aircraftFilter = "psjsa",
): ResultadoAlocacaoVibra {
  const idsNovos = [...new Set(legIdsNovos.filter(Boolean))];
  if (idsNovos.length === 0) {
    return { ok: false, motivo: "Nenhum trecho selecionado." };
  }
  const abast = listarAbastecimentosVibra().find((item) => item.id === abastecimentoId);
  if (!abast) {
    return { ok: false, motivo: "Comprovante Vibra não encontrado." };
  }

  const ocupados = new Set(idsNovos);
  const legIdsExistentes = (getBase().alocacoesVibra ?? [])
    .filter((item) => item.abastecimentoId === abastecimentoId && !ocupados.has(item.legId))
    .map((item) => item.legId);
  const todosIds = new Set([...legIdsExistentes, ...idsNovos]);
  const trechos = listarTrechosOrigem(aircraftFilter).filter((item) => todosIds.has(item.legId));
  const primeiro = trechos[0];
  if (!primeiro) {
    return { ok: false, motivo: "Trechos selecionados não encontrados na operação." };
  }
  if (primeiro.fromIcao !== abast.icao) {
    return {
      ok: false,
      motivo: `NF abastecida em ${abast.icao}${abast.cidade ? ` (${abast.cidade})` : ""}, mas o 1º trecho parte de ${primeiro.fromIcao}. Só o saldo de trechos já alocados pode seguir fora do aeroporto.`,
    };
  }
  return { ok: true };
}

/** Liga trechos a um comprovante Vibra (substitui alocação anterior desses trechos). */
export function alocarTrechosVibra(
  legIds: string[],
  abastecimentoId: string,
): ResultadoAlocacaoVibra {
  const ids = [...new Set(legIds.filter(Boolean))];
  if (ids.length === 0 || !abastecimentoId) {
    return { ok: false, motivo: "Seleção ou comprovante inválido." };
  }
  const validacao = validarOrigemAbastecimentoVibra(ids, abastecimentoId);
  if (!validacao.ok) return validacao;

  updateBase((base) => {
    const ocupados = new Set(ids);
    const restantes = (base.alocacoesVibra ?? []).filter((item) => !ocupados.has(item.legId));
    return {
      ...base,
      alocacoesVibra: [
        ...restantes,
        ...ids.map((legId) => ({ legId, abastecimentoId })),
      ],
    };
  });
  return { ok: true };
}

/** Remove a alocação Vibra dos trechos informados. */
export function limparAlocacoesVibraTrechos(legIds: string[]): void {
  const ocupados = new Set(legIds.filter(Boolean));
  if (ocupados.size === 0) return;
  updateBase((base) => ({
    ...base,
    alocacoesVibra: (base.alocacoesVibra ?? []).filter((item) => !ocupados.has(item.legId)),
  }));
}

/** Desfaz a alocação de um único trecho. */
export function desfazerAlocacaoTrechoVibra(legId: string): void {
  if (!legId) return;
  limparAlocacoesVibraTrechos([legId]);
}

/**
 * Move a NF de um trecho para outro (ex.: SBTE→SD7E → SD7E→SBBR).
 * Mantém o mesmo comprovante; não revalida origem do 1º trecho.
 */
export function moverAlocacaoVibra(
  legIdOrigem: string,
  legIdDestino: string,
): ResultadoAlocacaoVibra {
  const de = legIdOrigem.trim();
  const para = legIdDestino.trim();
  if (!de || !para || de === para) {
    return { ok: false, motivo: "Trechos inválidos para mover a alocação." };
  }
  const atual = (getBase().alocacoesVibra ?? []).find((item) => item.legId === de);
  if (!atual) {
    return { ok: false, motivo: "O trecho de origem não tem NF alocada." };
  }
  if ((getBase().alocacoesVibra ?? []).some((item) => item.legId === para)) {
    return { ok: false, motivo: "O trecho de destino já tem NF alocada." };
  }
  updateBase((base) => ({
    ...base,
    alocacoesVibra: [
      ...(base.alocacoesVibra ?? []).filter((item) => item.legId !== de),
      { legId: para, abastecimentoId: atual.abastecimentoId },
    ],
  }));
  return { ok: true };
}

/** Desfaz todos os trechos ligados a um comprovante. */
export function desfazerAlocacaoNotaVibra(abastecimentoId: string): void {
  if (!abastecimentoId) return;
  updateBase((base) => ({
    ...base,
    alocacoesVibra: (base.alocacoesVibra ?? []).filter(
      (item) => item.abastecimentoId !== abastecimentoId,
    ),
  }));
}

/**
 * Define o sócio efetivo do trecho na conferência Vibra.
 * Passar `null` remove a correção e volta ao solicitante do itinerário.
 */
export function definirPartnerOverrideVibra(
  legId: string,
  partnerId: string | null,
): void {
  const id = legId.trim();
  if (!id) return;
  const socio = partnerId?.trim() || null;
  updateBase((base) => {
    const restantes = (base.partnerOverridesVibra ?? []).filter((item) => item.legId !== id);
    return {
      ...base,
      partnerOverridesVibra: socio
        ? [...restantes, { legId: id, partnerId: socio }]
        : restantes,
    };
  });
}

/**
 * Define o sócio do comprovante/NF (Sóc.Abast.).
 * Passar `null` remove a atribuição (e os litros próprios).
 */
export function definirSocioAbastecimentoVibra(
  abastecimentoId: string,
  partnerId: string | null,
): void {
  const id = abastecimentoId.trim();
  if (!id) return;
  const socio = partnerId?.trim() || null;
  updateBase((base) => {
    const atual = (base.sociosAbastecimentoVibra ?? []).find(
      (item) => item.abastecimentoId === id,
    );
    const restantes = (base.sociosAbastecimentoVibra ?? []).filter(
      (item) => item.abastecimentoId !== id,
    );
    const manuais = (base.abastecimentosManuais ?? []).map((item) =>
      item.id === id ? { ...item, partnerId: socio } : item,
    );
    return {
      ...base,
      abastecimentosManuais: manuais,
      sociosAbastecimentoVibra: socio
        ? [
            ...restantes,
            {
              abastecimentoId: id,
              partnerId: socio,
              litrosProprios: atual?.litrosProprios ?? null,
            },
          ]
        : restantes,
    };
  });
}

/**
 * Litros da NF que ficam com o Sóc.Abast.
 * O restante vai no rateio. Passar `null` remove o limite (NF inteira no sócio).
 */
export function definirLitrosPropriosAbastVibra(
  abastecimentoId: string,
  litrosProprios: number | null,
): void {
  const id = abastecimentoId.trim();
  if (!id) return;
  const litros =
    litrosProprios == null || !Number.isFinite(litrosProprios)
      ? null
      : Math.max(0, litrosProprios);
  updateBase((base) => {
    const atual = (base.sociosAbastecimentoVibra ?? []).find(
      (item) => item.abastecimentoId === id,
    );
    if (!atual?.partnerId) return base;
    const restantes = (base.sociosAbastecimentoVibra ?? []).filter(
      (item) => item.abastecimentoId !== id,
    );
    return {
      ...base,
      sociosAbastecimentoVibra: [
        ...restantes,
        { abastecimentoId: id, partnerId: atual.partnerId, litrosProprios: litros },
      ],
    };
  });
}

/** Marca ou remove rateio manual da perna (fatia da NF para o Resp.Vôo). */
export function definirRateioTrechoVibra(legId: string, ativo: boolean): void {
  const id = legId.trim();
  if (!id) return;
  updateBase((base) => {
    const restantes = (base.rateiosTrechoVibra ?? []).filter((item) => item.legId !== id);
    return {
      ...base,
      rateiosTrechoVibra: ativo ? [...restantes, { legId: id }] : restantes,
    };
  });
}
