"use server";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  extrairDadosComprovante,
  type DadosComprovanteParcial,
} from "@/lib/parse-comprovante";

export type DadosComprovanteExtraidos = DadosComprovanteParcial & {
  arquivo: string;
  anexoUrl: string;
  ehImagem: boolean;
};

export type ResultadoLeituraComprovante =
  | { ok: true; dados: DadosComprovanteExtraidos }
  | { ok: false; motivo: string };

function sanitizarNomeArquivo(nome: string): string {
  const base = path.basename(nome).replace(/[^a-zA-Z0-9._\-\s]/g, "_").trim();
  return base || `comprovante-${Date.now()}.pdf`;
}

async function salvarAnexo(buffer: Buffer, nomeArquivo: string, mimeType: string): Promise<string> {
  const seguro = sanitizarNomeArquivo(nomeArquivo);
  const pasta = path.join(process.cwd(), "public", "anexos", "abastecimentos");
  try {
    await mkdir(pasta, { recursive: true });
    await writeFile(path.join(pasta, seguro), buffer);
    return `/anexos/abastecimentos/${seguro}`;
  } catch {
    const tipo = mimeType || "application/pdf";
    return `data:${tipo};base64,${buffer.toString("base64")}`;
  }
}

export async function processarComprovanteAbastecimento(
  formData: FormData,
): Promise<ResultadoLeituraComprovante> {
  const entrada = formData.get("arquivo");
  if (!(entrada instanceof File) || entrada.size === 0) {
    return { ok: false, motivo: "Selecione um arquivo de comprovante." };
  }
  if (entrada.size > 10 * 1024 * 1024) {
    return { ok: false, motivo: "Arquivo muito grande (limite de 10 MB)." };
  }

  const nome = entrada.name || "comprovante.pdf";
  const mime = entrada.type || (nome.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
  const ehImagem =
    mime.startsWith("image/") || /\.(jpe?g|png|webp|bmp)$/i.test(nome);
  const arrayBuf = await entrada.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const anexoUrl = await salvarAnexo(buffer, nome, mime);

  let texto = "";
  if (mime === "application/pdf" || nome.toLowerCase().endsWith(".pdf")) {
    try {
      const { extractText } = await import("unpdf");
      const extraido = await extractText(new Uint8Array(arrayBuf), { mergePages: true });
      texto = Array.isArray(extraido.text) ? extraido.text.join("\n") : String(extraido.text ?? "");
    } catch {
      texto = "";
    }
  }

  const extraidos = extrairDadosComprovante(texto, nome);

  return {
    ok: true,
    dados: {
      ...extraidos,
      arquivo: sanitizarNomeArquivo(nome),
      anexoUrl,
      ehImagem,
    },
  };
}
