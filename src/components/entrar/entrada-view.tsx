"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, LoaderCircle, ScanFace } from "lucide-react";
import { cn } from "@/lib/format";
import {
  CHAVE_BIO_PENDENTE,
  CHAVE_BIOMETRIA,
  CHAVE_EMAIL,
  COOKIE_LEMBRAR,
} from "@/lib/lembrar-cookie";
import { clienteNavegador } from "@/services/supabase-navegador";
import { validarSessao } from "@/services/usuarios";

function aparelhoComFaceId(): boolean {
  return /iPhone|iPad/.test(navigator.userAgent);
}

function mensagemBiometria(erro: { name?: string; message: string }): string {
  const texto = `${erro.name ?? ""} ${erro.message}`.toLowerCase();
  if (texto.includes("notallowed") || texto.includes("abort")) return "A biometria foi cancelada.";
  return "Não foi possível usar a biometria neste aparelho. Entre com a senha.";
}

async function biometriaDoAparelho(): Promise<boolean> {
  if (!window.isSecureContext) return false;
  if (!window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function guardarEmail(valor: string, lembrar: boolean): void {
  if (lembrar) window.localStorage.setItem(CHAVE_EMAIL, valor.trim().toLowerCase());
  else window.localStorage.removeItem(CHAVE_EMAIL);
}

type FaseEntrada = "splash" | "form";

const CAMPO_ENTRADA =
  "h-12 w-full rounded-2xl border border-white/18 bg-white/10 px-4 text-[15px] text-white shadow-none outline-none ring-0 backdrop-blur-md transition-colors placeholder:text-white/45 focus:border-[#C4A77D] focus:bg-white/15 focus:shadow-none focus:ring-0 focus:outline-none read-only:cursor-wait";

function MarcaEntrada({ animada, compacta }: { animada: boolean; compacta: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 32 32"
        className={cn(
          "text-white transition-all duration-700",
          compacta ? "size-14 sm:size-16" : "size-24 sm:size-28",
        )}
        aria-hidden
      >
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="8"
          fill="currentColor"
          fillOpacity="0.1"
          stroke="currentColor"
          strokeOpacity="0.45"
        />
        <path
          d="M9.2 23.2 16 8.4l6.8 14.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
          className={animada ? "aero-traco" : undefined}
        />
        <path
          d="M12 17.4h8"
          fill="none"
          stroke="#C4A77D"
          strokeWidth="1.7"
          strokeLinecap="round"
          className={animada ? "aero-barra" : undefined}
        />
      </svg>
      <p
        className={cn(
          "font-semibold tracking-[0.34em] text-white/75 transition-all duration-700",
          compacta ? "mt-3 text-[10px]" : "mt-6 text-[11px] sm:text-xs",
          animada && "aero-dynamics",
        )}
      >
        DYNAMICS
      </p>
      <p
        className={cn(
          "-mt-0.5 font-bold tracking-[0.2em] text-white transition-all duration-700",
          compacta ? "text-[21px] sm:text-[24px]" : "text-[28px] sm:text-[34px]",
          animada && "aero-aero",
        )}
      >
        AERO
      </p>
    </div>
  );
}

export function EntradaView({
  primeiroAcesso,
  avisoInicial,
}: {
  primeiroAcesso: boolean;
  avisoInicial: string;
}) {
  const [fase, setFase] = useState<FaseEntrada>("splash");
  const [nome, setNome] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [senha, setSenha] = useState<string>("");
  const [mostrarSenha, setMostrarSenha] = useState<boolean>(false);
  const [lembrar, setLembrar] = useState<boolean>(true);
  const [biometria, setBiometria] = useState<boolean>(false);
  const [usarBiometria, setUsarBiometria] = useState<boolean>(false);
  const [temPasskey, setTemPasskey] = useState<boolean>(false);
  const [rotuloBio, setRotuloBio] = useState<string>("Entrar com biometria");
  const [erro, setErro] = useState<string>(avisoInicial);
  const [enviando, setEnviando] = useState<boolean>(false);

  useEffect(() => {
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setFase("form"), reduzido ? 0 : 2200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const salvo = window.localStorage.getItem(CHAVE_EMAIL);
    if (salvo) {
      setEmail(salvo);
      setLembrar(true);
    }
    setTemPasskey(window.localStorage.getItem(CHAVE_BIOMETRIA) === "1");
    setRotuloBio(aparelhoComFaceId() ? "Entrar com Face ID" : "Entrar com biometria");
    void biometriaDoAparelho().then((disponivel) => {
      setBiometria(disponivel);
      setUsarBiometria(disponivel);
    });
  }, []);

  function aoEnviar(event: React.FormEvent<HTMLFormElement>) {
    if (enviando) {
      event.preventDefault();
      return;
    }
    setEnviando(true);
    setErro("");
    guardarEmail(email, lembrar);
    if (lembrar && usarBiometria && biometria) {
      window.localStorage.setItem(CHAVE_BIO_PENDENTE, "1");
    } else {
      window.localStorage.removeItem(CHAVE_BIO_PENDENTE);
    }
  }

  async function aoUsarBiometria() {
    setEnviando(true);
    setErro("");
    try {
      const seguro = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${COOKIE_LEMBRAR}=1; Path=/; Max-Age=${400 * 24 * 60 * 60}; SameSite=Lax${seguro}`;
      const supabase = clienteNavegador();
      const resultado = await supabase.auth.signInWithPasskey();
      if (resultado.error || !resultado.data.session) {
        setErro(
          resultado.error
            ? mensagemBiometria(resultado.error)
            : "Não foi possível entrar com a biometria.",
        );
        setEnviando(false);
        return;
      }
      const falha = await validarSessao();
      if (falha) {
        setErro(falha);
        setEnviando(false);
        return;
      }
      window.location.assign("/painel");
    } catch (falha) {
      const mensagem =
        falha instanceof Error ? mensagemBiometria(falha) : "Não foi possível entrar com a biometria.";
      setErro(mensagem);
      setEnviando(false);
    }
  }

  if (fase === "splash") {
    return (
      <main className="relative flex min-h-dvh flex-col items-center justify-start overflow-hidden bg-[#0B1218] px-6 pt-[18vh] text-white sm:pt-[16vh]">
        <img
          src="/images/fundo-inicio.jpg"
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full object-cover object-center select-none"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B1218]/65 via-[#0B1218]/15 to-[#0B1218]/45"
          aria-hidden
        />
        <div className="relative z-10 flex flex-col items-center drop-shadow-[0_6px_24px_rgba(0,0,0,0.55)]">
          <MarcaEntrada animada compacta={false} />
          <p className="sr-only">Abrindo a Dynamics Aero</p>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#0B1218] px-5 py-8 text-white sm:p-6">
      <img
        src="/images/fundo-inicio.jpg"
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full object-cover object-center select-none"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B1218]/70 via-[#0B1218]/35 to-[#0B1218]/85"
        aria-hidden
      />

      <div className="relative z-10 flex w-full max-w-[400px] flex-col gap-6 sm:gap-7">
        {/* Marca no topo sobre o céu escuro */}
        <div className="flex justify-center drop-shadow-[0_6px_22px_rgba(0,0,0,0.6)]">
          <MarcaEntrada animada={false} compacta />
        </div>

        {/* Formulário integrado em vidro fosco escuro */}
        <form
          method="post"
          action="/acesso"
          onSubmit={aoEnviar}
          aria-busy={enviando}
          className="aero-sobe rounded-[28px] border border-white/15 bg-[#101820]/72 px-5 pt-6 pb-6 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:px-6 sm:py-7"
        >
          <input type="hidden" name="primeiro" value={primeiroAcesso ? "1" : "0"} />

          <div className="text-center">
            <h1 className="text-[22px] font-bold tracking-tight text-white">
              {primeiroAcesso ? "Criar o primeiro acesso" : "Entrar na operação"}
            </h1>
            <p className="mt-1 text-[13px] leading-5 text-white/65">
              {primeiroAcesso
                ? "Esse acesso comanda o cockpit. Depois dá para incluir o restante da equipe."
                : "Use o e-mail e a senha da operação."}
            </p>
          </div>

          <div
            className={cn(
              "mt-5 flex flex-col gap-3.5 transition-opacity",
              enviando && "pointer-events-none opacity-70",
            )}
          >
            {primeiroAcesso ? (
              <label>
                <span className="mb-1.5 block text-[12px] font-semibold text-white/80">
                  Nome
                </span>
                <input
                  required
                  name="nome"
                  autoComplete="name"
                  placeholder="Seu nome"
                  value={nome}
                  readOnly={enviando}
                  onChange={(event) => setNome(event.target.value)}
                  className={CAMPO_ENTRADA}
                />
              </label>
            ) : null}

            <label>
              <span className="mb-1.5 block text-[12px] font-semibold text-white/80">
                E-mail
              </span>
              <input
                required
                type="email"
                name="email"
                autoComplete={primeiroAcesso ? "username" : "username webauthn"}
                placeholder="nome@empresa.com"
                value={email}
                readOnly={enviando}
                onChange={(event) => setEmail(event.target.value)}
                className={CAMPO_ENTRADA}
              />
            </label>

            <label>
              <span className="mb-1.5 block text-[12px] font-semibold text-white/80">
                Senha
              </span>
              <span className="relative block">
                <input
                  required
                  name="senha"
                  type={mostrarSenha ? "text" : "password"}
                  autoComplete={primeiroAcesso ? "new-password" : "current-password"}
                  placeholder="••••••••"
                  minLength={8}
                  value={senha}
                  readOnly={enviando}
                  onChange={(event) => setSenha(event.target.value)}
                  className={`${CAMPO_ENTRADA} pr-12`}
                />
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => setMostrarSenha((atual) => !atual)}
                  aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-white/60 hover:text-white disabled:opacity-50"
                >
                  {mostrarSenha ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </span>
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-2.5">
            <label className="flex items-center gap-2.5 text-[13px] font-medium text-white/85">
              <input
                type="checkbox"
                name="lembrar"
                value="1"
                checked={lembrar}
                disabled={enviando}
                onChange={(event) => {
                  const marcado = event.target.checked;
                  setLembrar(marcado);
                  if (!marcado) setUsarBiometria(false);
                }}
                className="size-4 rounded accent-[#C4A77D]"
              />
              Lembrar-me neste aparelho
            </label>
            {biometria && !temPasskey ? (
              <label className="flex items-start gap-2.5 text-[13px] font-medium text-white/85">
                <input
                  type="checkbox"
                  checked={lembrar && usarBiometria}
                  disabled={!lembrar || enviando}
                  onChange={(event) => setUsarBiometria(event.target.checked)}
                  className="mt-0.5 size-4 rounded accent-[#C4A77D]"
                />
                <span>
                  {rotuloBio.replace("Entrar com ", "Ativar ")}
                  <span className="mt-0.5 block text-[11px] leading-4 font-normal text-white/55">
                    O aparelho pede a biometria na próxima entrada. A senha não fica salva.
                  </span>
                </span>
              </label>
            ) : null}
          </div>

          {erro ? (
            <p
              className="mt-4 rounded-2xl border border-red-400/25 bg-red-500/15 px-3.5 py-2.5 text-center text-[13px] font-semibold text-red-200"
              role="alert"
            >
              {erro}
            </p>
          ) : null}

          {enviando ? (
            <p
              className="mt-3 text-center text-[13px] font-semibold text-white/75"
              aria-live="polite"
            >
              Validando o acesso…
            </p>
          ) : null}

          <div className="pt-5">
            <button
              type="submit"
              disabled={enviando}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C4A77D] to-[#D4BA93] text-[15px] font-bold text-[#101820] shadow-[0_10px_24px_rgba(196,167,125,0.35)] outline-none ring-0 transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-none disabled:cursor-wait disabled:opacity-80"
            >
              {enviando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
              {enviando ? "Entrando…" : primeiroAcesso ? "Criar e entrar" : "Entrar"}
            </button>

            {temPasskey && biometria && !primeiroAcesso ? (
              <button
                type="button"
                disabled={enviando}
                onClick={() => {
                  void aoUsarBiometria();
                }}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 text-[14px] font-bold text-white backdrop-blur-md transition hover:border-[#C4A77D]/60 hover:bg-white/15 disabled:cursor-wait disabled:opacity-60"
              >
                {enviando ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                ) : (
                  <ScanFace className="size-4" aria-hidden />
                )}
                {enviando ? "Entrando…" : rotuloBio}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </main>
  );
}
