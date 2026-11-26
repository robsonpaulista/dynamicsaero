"use client";

import { FileText, Loader2, Upload, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { cidadeDoIcao, listarAerodromos } from "@/data/aerodromos";
import { HOJE } from "@/data/calendario";
import { formatBRL, formatDate } from "@/lib/format";
import { extrairDadosComprovante, type DadosComprovanteParcial } from "@/lib/parse-comprovante";
import { incluirAbastecimentoManual } from "@/services/alocacoes-vibra";
import { processarComprovanteAbastecimento } from "@/services/comprovante-abastecimento";
import type { ConferenciaVibraLinha } from "@/services/conferencia";
import { partnerShort } from "@/services/operacao";
import type { Aerodromo } from "@/data/aerodromos";
import type { Partner } from "@/types/operacao";

function parseNumero(texto: string): number | null {
  const limpo = texto.trim().replace(/\./g, "").replace(",", ".");
  if (!limpo) return null;
  const valor = Number(limpo);
  return Number.isFinite(valor) ? valor : null;
}

function diasEntre(a: string, b: string): number {
  const [ya, ma, da] = a.slice(0, 10).split("-").map(Number);
  const [yb, mb, db] = b.slice(0, 10).split("-").map(Number);
  const ta = Date.UTC(ya ?? 0, (ma ?? 1) - 1, da ?? 1);
  const tb = Date.UTC(yb ?? 0, (mb ?? 1) - 1, db ?? 1);
  return Math.abs(Math.round((ta - tb) / 86_400_000));
}

export function ModalNovoAbastecimento({
  aerodromosExtras,
  socios,
  linhasPeriodo,
  onFechar,
  onSalvo,
}: {
  aerodromosExtras: Aerodromo[];
  socios: Partner[];
  linhasPeriodo: ConferenciaVibraLinha[];
  onFechar: () => void;
  onSalvo: (mensagem: string) => void;
}) {
  const tituloId = useId();
  const listaAerodromosId = useId();
  const arquivoInputRef = useRef<HTMLInputElement | null>(null);

  const [date, setDate] = useState<string>(HOJE);
  const [icao, setIcao] = useState<string>("SBTE");
  const [referencia, setReferencia] = useState<string>("");
  const [notaNumero, setNotaNumero] = useState<string>("");
  const [litrosTexto, setLitrosTexto] = useState<string>("");
  const [valorTexto, setValorTexto] = useState<string>("");
  const [partnerId, setPartnerId] = useState<string>("");
  const [observacao, setObservacao] = useState<string>("");
  const [arquivoNome, setArquivoNome] = useState<string | null>(null);
  const [anexoUrl, setAnexoUrl] = useState<string | null>(null);
  const [lendoArquivo, setLendoArquivo] = useState<boolean>(false);
  const [resumoLeitura, setResumoLeitura] = useState<string | null>(null);
  const [legIds, setLegIds] = useState<Set<string>>(() => new Set());
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onFechar();
    };
    document.addEventListener("keydown", tecla);
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = anterior;
    };
  }, [onFechar]);

  const aerodromos = useMemo(
    () => listarAerodromos(aerodromosExtras),
    [aerodromosExtras],
  );

  const cidadeDetectada = useMemo(() => {
    const codigo = icao.trim().toUpperCase();
    if (codigo.length !== 4) return "";
    return cidadeDoIcao(codigo, "", aerodromosExtras);
  }, [icao, aerodromosExtras]);

  const litrosNum = parseNumero(litrosTexto);
  const valorNum = parseNumero(valorTexto);
  const precoLitro =
    litrosNum != null && litrosNum > 0 && valorNum != null && valorNum > 0
      ? valorNum / litrosNum
      : null;

  const trechosCandidatos = useMemo(() => {
    return linhasPeriodo
      .filter((linha) => {
        if (partnerId && !linha.rateioParticipacao && linha.partnerId !== partnerId) {
          return false;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          return diasEntre(linha.date, date) <= 7;
        }
        return true;
      })
      .sort(
        (left, right) =>
          diasEntre(left.date, date) - diasEntre(right.date, date) ||
          left.date.localeCompare(right.date) ||
          left.ordem - right.ordem,
      );
  }, [linhasPeriodo, partnerId, date]);

  function alternarTrecho(legId: string): void {
    setLegIds((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(legId)) proximo.delete(legId);
      else proximo.add(legId);
      return proximo;
    });
  }

  function aplicarCamposExtraidos(dados: DadosComprovanteParcial): void {
    if (dados.date) setDate(dados.date);
    if (dados.icao) setIcao(dados.icao);
    if (dados.litros != null) {
      setLitrosTexto(String(dados.litros).replace(".", ","));
    }
    if (dados.referencia) setReferencia(dados.referencia);
    if (dados.notaNumero) setNotaNumero(dados.notaNumero);
    if (dados.notaAmount != null) {
      setValorTexto(
        new Intl.NumberFormat("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(dados.notaAmount),
      );
    }
    if (dados.partnerId) setPartnerId(dados.partnerId);
    if (dados.observacao) setObservacao(dados.observacao);
  }

  async function handleSelecionarComprovante(
    evento: ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const file = evento.target.files?.[0];
    evento.target.value = "";
    if (!file) return;
    setErro(null);
    setArquivoNome(file.name);
    setResumoLeitura("Enviando comprovante…");
    setLendoArquivo(true);
    try {
      const formData = new FormData();
      formData.append("arquivo", file);
      const resultado = await processarComprovanteAbastecimento(formData);
      if (!resultado.ok) {
        setErro(resultado.motivo);
        setResumoLeitura(null);
        return;
      }
      const { dados } = resultado;
      setArquivoNome(dados.arquivo);
      setAnexoUrl(dados.anexoUrl);

      let extraidos: DadosComprovanteParcial = dados;
      let erroOcr: string | null = null;
      if (dados.ehImagem) {
        setResumoLeitura("Lendo texto da imagem (OCR)…");
        const objectUrl = URL.createObjectURL(file);
        try {
          const { createWorker } = await import("tesseract.js");
          const worker = await createWorker("por");
          try {
            const ocr = await worker.recognize(objectUrl);
            const textoOcr = ocr.data?.text ?? "";
            if (textoOcr.trim()) {
              extraidos = extrairDadosComprovante(textoOcr, file.name);
            }
          } finally {
            await worker.terminate();
          }
        } catch (err: unknown) {
          erroOcr =
            err instanceof Error
              ? err.message
              : "Falha ao executar OCR na imagem.";
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }

      aplicarCamposExtraidos(extraidos);
      if (erroOcr) {
        setErro(`Comprovante anexado, mas o OCR falhou: ${erroOcr}`);
        setResumoLeitura("Comprovante anexado. Preencha os campos manualmente.");
      } else {
        setResumoLeitura(
          extraidos.camposLidos.length > 0
            ? `Preenchido automaticamente: ${extraidos.camposLidos.join(", ")}.`
            : "Comprovante anexado, mas nenhum campo foi reconhecido. Preencha manualmente.",
        );
      }
    } catch (err: unknown) {
      const detalhe = err instanceof Error ? err.message : "";
      setErro(
        detalhe
          ? `Não foi possível ler o comprovante (${detalhe}).`
          : "Não foi possível ler o comprovante. Tente novamente ou preencha manualmente.",
      );
      setResumoLeitura(null);
    } finally {
      setLendoArquivo(false);
    }
  }

  function limparComprovante(): void {
    setArquivoNome(null);
    setAnexoUrl(null);
    setResumoLeitura(null);
    if (arquivoInputRef.current) arquivoInputRef.current.value = "";
  }

  function handleSubmit(evento: FormEvent<HTMLFormElement>): void {
    evento.preventDefault();
    setErro(null);

    if (litrosNum == null || !(litrosNum > 0)) {
      setErro("Informe a quantidade de litros (maior que zero).");
      return;
    }

    const resultado = incluirAbastecimentoManual({
      date,
      icao,
      cidade: cidadeDetectada || null,
      referencia: referencia || null,
      notaNumero: notaNumero || null,
      litros: litrosNum,
      notaAmount: valorNum,
      partnerId: partnerId || null,
      observacao: observacao || null,
      arquivo: arquivoNome,
      anexoUrl,
      legIds: [...legIds],
    });

    if (!resultado.ok) {
      setErro(resultado.motivo);
      return;
    }

    const qtdTrechos = legIds.size;
    onSalvo(
      qtdTrechos > 0
        ? `Abastecimento Ref. ${resultado.abastecimento.referencia} incluído e alocado a ${qtdTrechos} trecho(s).`
        : `Abastecimento Ref. ${resultado.abastecimento.referencia} incluído e disponível para alocação.`,
    );
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-[#E2E5EA] bg-white px-3 py-2 text-[13px] text-tse-text outline-none transition focus:border-tse-olive";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onClick={onFechar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E6E8EC] bg-white shadow-2xl"
        onClick={(evento) => evento.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#EEF0F3] px-5 py-4">
          <div>
            <h2 id={tituloId} className="text-[16px] font-bold">
              Incluir abastecimento
            </h2>
            <p className="mt-0.5 text-[12px] text-tse-muted">
              Registre os dados da nota de abastecimento e, se desejar, já vincule aos voos.
            </p>
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="rounded-lg p-1 text-tse-muted hover:bg-[#F2F4F7] hover:text-tse-text"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="rounded-xl border border-dashed border-[#D5D9E0] bg-[#FAFBFC] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-tse-text shadow-xs ring-1 ring-[#E6E8EC]">
                    {lendoArquivo ? (
                      <Loader2 className="size-4 animate-spin text-tse-olive" />
                    ) : arquivoNome ? (
                      <FileText className="size-4 text-[#15803D]" />
                    ) : (
                      <Upload className="size-4 text-tse-muted" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-tse-text">
                      {arquivoNome ? arquivoNome : "Comprovante de abastecimento (PDF ou imagem)"}
                    </p>
                    <p className="text-[11px] text-tse-muted">
                      {lendoArquivo
                        ? (resumoLeitura ?? "Lendo dados do comprovante…")
                        : (resumoLeitura ??
                          "Anexe o PDF ou foto do comprovante para preencher data, local, litros e valor automaticamente.")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={arquivoInputRef}
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={handleSelecionarComprovante}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={lendoArquivo}
                    onClick={() => arquivoInputRef.current?.click()}
                    className="rounded-lg border border-[#D7DCE3] bg-white px-3 py-1.5 text-[12px] font-semibold text-tse-text transition hover:bg-[#F2F4F7] disabled:opacity-60"
                  >
                    {arquivoNome ? "Trocar arquivo" : "Selecionar arquivo"}
                  </button>
                  {arquivoNome ? (
                    <button
                      type="button"
                      onClick={limparComprovante}
                      className="rounded-lg px-2 py-1.5 text-[12px] font-semibold text-tse-muted hover:text-tse-text"
                    >
                      Remover
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[12px] font-semibold text-tse-text">
                Data do abastecimento *
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={inputClass}
                />
              </label>

              <label className="block text-[12px] font-semibold text-tse-text">
                Local (ICAO) *
                <input
                  type="text"
                  required
                  maxLength={4}
                  list={listaAerodromosId}
                  value={icao}
                  onChange={(e) => setIcao(e.target.value.toUpperCase())}
                  placeholder="Ex.: SBTE"
                  className={`${inputClass} uppercase`}
                />
                <datalist id={listaAerodromosId}>
                  {aerodromos.map((aero) => (
                    <option key={aero.icao} value={aero.icao}>
                      {aero.cidade}
                    </option>
                  ))}
                </datalist>
                {cidadeDetectada ? (
                  <span className="mt-1 block text-[11px] font-normal text-tse-muted">
                    {cidadeDetectada}
                  </span>
                ) : null}
              </label>

              <label className="block text-[12px] font-semibold text-tse-text">
                Litros *
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={litrosTexto}
                  onChange={(e) => setLitrosTexto(e.target.value)}
                  placeholder="Ex.: 450"
                  className={inputClass}
                />
              </label>

              <label className="block text-[12px] font-semibold text-tse-text">
                Valor da NF (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={valorTexto}
                  onChange={(e) => setValorTexto(e.target.value)}
                  placeholder="Ex.: 5.400,53"
                  className={inputClass}
                />
                {precoLitro != null ? (
                  <span className="mt-1 block text-[11px] font-normal text-tse-muted">
                    Média: {formatBRL(precoLitro)}/L
                  </span>
                ) : null}
              </label>

              <label className="block text-[12px] font-semibold text-tse-text">
                Referência / Comprovante
                <input
                  type="text"
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  placeholder="Ex.: 37999 (opcional)"
                  className={inputClass}
                />
              </label>

              <label className="block text-[12px] font-semibold text-tse-text">
                Número da NF
                <input
                  type="text"
                  value={notaNumero}
                  onChange={(e) => setNotaNumero(e.target.value)}
                  placeholder="Ex.: 1000083500 (opcional)"
                  className={inputClass}
                />
              </label>

              <label className="block text-[12px] font-semibold text-tse-text">
                Sócio
                <select
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Todos / não especificado</option>
                  {socios.map((socio) => (
                    <option key={socio.id} value={socio.id}>
                      {partnerShort(socio.id)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[12px] font-semibold text-tse-text">
                Observação
                <input
                  type="text"
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Opcional"
                  className={inputClass}
                />
              </label>
            </div>

            <div className="rounded-xl border border-[#EEF0F3] bg-[#FAFBFC] p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[12px] font-semibold text-tse-text">
                  Voos ligados ao abastecimento (opcional)
                </p>
                <span className="text-[11px] text-tse-muted">
                  Trechos a ±7 dias da data informada
                </span>
              </div>

              {trechosCandidatos.length === 0 ? (
                <p className="mt-2 text-[12px] text-tse-muted">
                  Nenhum trecho encontrado próximo a esta data
                  {partnerId ? ` para ${partnerShort(partnerId)}` : ""}. Você pode salvar sem voo
                  e alocar depois.
                </p>
              ) : (
                <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                  {trechosCandidatos.map((linha) => {
                    const marcado = legIds.has(linha.legId);
                    return (
                      <li key={linha.key}>
                        <label
                          className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-[12px] transition ${
                            marcado
                              ? "border-tse-olive bg-[#FBF8F3]"
                              : "border-[#E6E8EC] bg-white hover:border-[#D0D5DD]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={marcado}
                            onChange={() => alternarTrecho(linha.legId)}
                          />
                          <span className="whitespace-nowrap font-semibold tabular-nums">
                            {formatDate(linha.date)}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{linha.route}</span>
                          <span className="shrink-0 text-[11px] text-tse-muted">
                            {linha.rateioParticipacao
                              ? "Participação"
                              : partnerShort(linha.partnerId)}
                          </span>
                          {linha.referencia ? (
                            <span className="shrink-0 rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[10px] font-semibold text-tse-muted">
                              Ref. {linha.referencia}
                            </span>
                          ) : null}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {erro ? (
              <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] font-semibold text-[#B91C1C]">
                {erro}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#EEF0F3] bg-[#FAFBFC] px-5 py-3">
            <button
              type="button"
              onClick={onFechar}
              className="rounded-xl border border-[#E2E5EA] bg-white px-4 py-2 text-[13px] font-semibold text-tse-text hover:bg-[#F7F8F9]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-tse-olive px-4 py-2 text-[13px] font-semibold text-tse-text transition hover:brightness-95"
            >
              Salvar abastecimento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
