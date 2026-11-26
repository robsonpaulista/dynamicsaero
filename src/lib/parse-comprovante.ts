import { FATURAMENTO_VIBRA, PARTNERS } from "@/data/caso-real";

export type DadosComprovanteParcial = {
  date: string | null;
  icao: string | null;
  litros: number | null;
  referencia: string | null;
  notaNumero: string | null;
  notaAmount: number | null;
  partnerId: string | null;
  observacao: string | null;
  camposLidos: string[];
};

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function parseDataBr(texto: string): string | null {
  const m = /(\d{2})[/.-](\d{2})[/.-](\d{4})/.exec(texto);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const ano = Number(m[3]);
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12 || ano < 2000 || ano > 2100) {
    return null;
  }
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function parseNumeroBr(texto: string): number | null {
  const limpo = texto.trim().replace(/\s+/g, "");
  if (!limpo) return null;
  // Trata "7.752,00" (BR) e "13.60" (US/OCR)
  const temVirgula = limpo.includes(",");
  const temPonto = limpo.includes(".");
  let normalizado = limpo;
  if (temVirgula && temPonto) {
    normalizado = limpo.replace(/\./g, "").replace(",", ".");
  } else if (temVirgula) {
    normalizado = limpo.replace(",", ".");
  } else if (temPonto) {
    // Se tiver 3 dígitos após o único ponto (ex: "1.200"), é milhar; se 1-2 (ex: "13.60"), é decimal
    const partes = limpo.split(".");
    if (partes.length === 2 && (partes[1]?.length ?? 0) === 3) {
      normalizado = limpo.replace(".", "");
    }
  }
  const valor = Number(normalizado);
  return Number.isFinite(valor) ? valor : null;
}

function detectarSocio(texto: string): string | null {
  const mCliente = /cliente\s*:?\s*([^\n\r]+)/i.exec(texto);
  const trechoBusca = normalizarTexto(mCliente?.[1] ?? texto);
  for (const socio of PARTNERS) {
    const curto = normalizarTexto(socio.shortName);
    const nome = normalizarTexto(socio.name);
    if (curto.length >= 3 && trechoBusca.includes(curto)) {
      return socio.id;
    }
    const primeiroNome = nome.split(/\s+/)[0] ?? "";
    if (primeiroNome.length >= 3 && trechoBusca.includes(primeiroNome)) {
      return socio.id;
    }
  }
  return null;
}

export function extrairDadosComprovante(
  texto: string,
  nomeArquivo: string,
): DadosComprovanteParcial {
  const mRefNome = /NF\s*(\d{4,7})/i.exec(nomeArquivo);
  const mAero = /AEROPORTO\s*:?\s*([A-Z0-9]{4})/i.exec(texto);
  const mAeroNome = /\b(S[A-Z0-9]{3})\b/.exec(nomeArquivo.toUpperCase());
  const mData = /DATA\s*:?\s*(\d{2}[/.-]\d{2}[/.-]\d{4})/i.exec(texto);
  const mVol =
    /(?:TOTAL\s+DE\s+LITROS|VOLUME|LITROS)\s*:?\s*(\d+(?:[.,]\d+)?)/i.exec(texto);
  const mNumeroEntrega = /N[ÚU]MERO\s*:?\s*(\d{5,12})/i.exec(texto);
  const mValorTotal =
    /VALOR\s+TOTAL(?:\s+DA\s+NOTA)?\s*:?\s*(?:R\$\s*)?([\d.,]+)/i.exec(texto);
  const mValorLitro =
    /VALOR\s+DO\s+LITRO\s*:?\s*(?:R\$\s*)?([\d.,]+)/i.exec(texto);
  const mNfNumero = /N[º°o.]?\s*NF(?:-e)?\s*:?\s*(\d{6,12})/i.exec(texto);

  const date = mData?.[1] ? parseDataBr(mData[1]) : parseDataBr(texto);
  const icao = (mAero?.[1] ?? mAeroNome?.[1] ?? "").toUpperCase() || null;
  const litros = mVol?.[1] ? parseNumeroBr(mVol[1]) : null;
  const referencia = mRefNome?.[1] ?? mNumeroEntrega?.[1] ?? null;

  let notaNumero = mNfNumero?.[1] ?? null;
  let notaAmount = mValorTotal?.[1] ? parseNumeroBr(mValorTotal[1]) : null;

  if (notaAmount == null && litros != null && mValorLitro?.[1]) {
    const precoLitro = parseNumeroBr(mValorLitro[1]);
    if (precoLitro != null && precoLitro > 0) {
      notaAmount = Math.round(litros * precoLitro * 100) / 100;
    }
  }

  if (referencia) {
    const fatura = FATURAMENTO_VIBRA.find((item) => item.referencia === referencia);
    if (fatura) {
      if (!notaNumero) notaNumero = fatura.numero;
      if (notaAmount == null) notaAmount = fatura.amount;
    }
  }

  const partnerId = detectarSocio(texto);
  const observacao = /cana[ãa]/i.test(texto) ? "Canaã Combustíveis" : null;

  const camposLidos: string[] = [];
  if (date) camposLidos.push("data");
  if (icao) camposLidos.push("local");
  if (litros != null) camposLidos.push("litros");
  if (notaAmount != null) camposLidos.push("valor");
  if (referencia) camposLidos.push("referência");
  if (notaNumero) camposLidos.push("nº NF");
  if (partnerId) camposLidos.push("sócio");

  return {
    date,
    icao,
    litros,
    referencia,
    notaNumero,
    notaAmount,
    partnerId,
    observacao,
    camposLidos,
  };
}
