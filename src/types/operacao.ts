export type Purpose = "negocios" | "pessoal";

export type ItineraryStatus =
  | "concluido"
  | "em_voo"
  | "confirmado"
  | "previsto"
  | "cancelado";

export type AircraftStatus = "disponivel" | "em_voo" | "manutencao";

export type AircraftCategory = "jato" | "helicoptero" | "turbohelice";

export type Posting = "realizado" | "previsto" | "provisionado";

export type Allocation = "participacao" | "solicitante";

export type ExpenseCategory =
  | "combustivel"
  | "taxas"
  | "handling"
  | "catering"
  | "hangar"
  | "seguro"
  | "tripulacao"
  | "administrativo"
  | "manutencao";

export type GrupoDespesa = "fixa" | "variavel";

/** Conta do plano de contas — usada na despesa avulsa (natureza + fixa/variável). */
export type ContaPlano = {
  id: string;
  nome: string;
  category: ExpenseCategory;
  grupo: GrupoDespesa;
  ativo: boolean;
};

export type CrewRole = "comandante" | "copiloto" | "mecanico" | "gestor";

export type CrewStatus = "ativo" | "ferias" | "treinamento";

export type MxKind = "preventiva" | "corretiva";

export type MxStatus = "em_dia" | "proxima" | "em_execucao" | "concluida";

export type HangarStatus = "regular" | "renovacao";

export type AlertTone = "critico" | "atencao" | "info";

export type Ownership = {
  partnerId: string;
  share: number;
};

export type Aircraft = {
  id: string;
  registration: string;
  manufacturer: string;
  model: string;
  category: AircraftCategory;
  year: number;
  seats: number;
  serial: string;
  propulsion: string;
  range: string;
  baseIcao: string;
  baseName: string;
  hangarId: string;
  totalHours: number;
  cycles: number;
  /** Consumo médio em galões por hora — base do custo automático de combustível. */
  fuelBurnGph: number;
  status: AircraftStatus;
  ownership: Ownership[];
};

export type Partner = {
  id: string;
  name: string;
  shortName: string;
  company: string;
  role: string;
  phone: string;
};

export type CrewMember = {
  id: string;
  name: string;
  role: CrewRole;
  base: string;
  aircraftIds: string[];
  documentLabel: string;
  documentExpiry: string;
  medicalLabel: string | null;
  medicalExpiry: string | null;
  monthlyCost: number;
  status: CrewStatus;
  nextDuty: string;
};

export type Hangar = {
  id: string;
  name: string;
  airport: string;
  icao: string;
  slot: string;
  aircraftId: string;
  contract: string;
  contractUntil: string;
  monthlyFee: number;
  vendor: string;
  services: string[];
  manager: string;
  status: HangarStatus;
  note: string;
};

export type Insurance = {
  aircraftId: string;
  amount: number;
  vendor: string;
  description: string;
};

export type Rota = {
  id: string;
  nome: string;
  fromIcao: string;
  toIcao: string;
  fromCity: string;
  toCity: string;
  blockHours: number;
  note: string;
};

export type Leg = {
  id: string;
  date: string;
  depart: string;
  arrive: string;
  fromIcao: string;
  toIcao: string;
  fromCity: string;
  toCity: string;
  blockHours: number;
  fuel: number;
  fees: number;
  handling: number;
  catering: number;
  commanderId: string;
  copilotId?: string;
  posting?: Posting;
  /** Ordem da linha no relatório de etapas (sequência real de voo). */
  ordem?: number;
};

/** NF de abastecimento registrada no voo — despesa financeira da operação; tanque FIFO da aeronave. */
export type AbastecimentoVoo = {
  valor: number;
  litros: number;
  anexoNome?: string;
  anexoUrl?: string;
};

/** Origem contábil do lançamento de combustível. */
export type OrigemDespesa = "abastecimento" | "consumo-tanque";

export type Itinerary = {
  id: string;
  aircraftId: string;
  title: string;
  purpose: Purpose;
  requestedBy: string;
  /**
   * Como as despesas do voo entram no rateio.
   * Padrão: solicitante (quem pediu). Use participação p/ traslado/frota comum.
   */
  allocation?: Allocation;
  passengers: string[];
  status: ItineraryStatus;
  note: string;
  conditional?: string;
  abastecimento?: AbastecimentoVoo;
  legs: Leg[];
};

export type MaintenanceItem = {
  id: string;
  aircraftId: string;
  kind: MxKind;
  title: string;
  system: string;
  status: MxStatus;
  openedAt: string;
  dueAt: string | null;
  dueLabel: string;
  remainingHours: number | null;
  grounding: boolean;
  vendor: string;
  cost: number;
  estimate: number | null;
  competencia: string | null;
  posting: Posting | null;
  summary: string;
};

export type Expense = {
  id: string;
  aircraftId: string;
  itineraryId?: string;
  legId?: string;
  maintenanceId?: string;
  hangarId?: string;
  crewId?: string;
  manual?: boolean;
  /** Conta do plano usada no lançamento avulso. */
  contaId?: string;
  /** NF de abastecimento ou fatia de consumo do tanque. */
  origem?: OrigemDespesa;
  /** Itinerário que registrou a NF da qual a fatia retirou litros. */
  abastecimentoId?: string;
  month: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  vendor: string;
  amount: number;
  allocation: Allocation;
  partnerId?: string;
  posting: Posting;
};

export type NotaFiscal = {
  id: string;
  numero: string;
  fornecedor: string;
  date: string;
  month: string;
  amount: number;
  descricao: string;
  aircraftId: string;
  anexoUrl?: string;
  anexoNome?: string;
  origem: "tarifa-pouso" | "vibra";
};

export type Alerta = {
  id: string;
  tone: AlertTone;
  title: string;
  detail: string;
  href: string;
};

export type RateioAircraft = {
  aircraftId: string;
  participacao: number;
  voos: number;
  total: number;
  hours: number;
};

export type RateioCategory = {
  category: ExpenseCategory;
  amount: number;
};

export type AporteMetodo = "pix" | "ted" | "boleto" | "compensacao";

export type Aporte = {
  id: string;
  partnerId: string;
  month: string;
  date: string;
  amount: number;
  method: AporteMetodo;
  reference: string;
  note: string;
  aircraftId: string | null;
};

/** Posse da aeronave na agenda: faixa de dias do sócio no mês (independente de quem voou). */
export type FaixaEscala = {
  id: string;
  aircraftId: string;
  month: string;
  partnerId: string;
  startDay: number;
  endDay: number;
};

export type AporteAplicado = {
  id: string;
  date: string;
  note: string;
  amount: number;
  aplicado: number;
};

export type NaturezaConta = "debito" | "credito";

export type LancamentoConta = {
  id: string;
  date: string;
  historico: string;
  natureza: NaturezaConta;
  valor: number;
  saldo: number;
};

export type ContaCorrente = {
  partnerId: string;
  saldoAnterior: number;
  debitos: number;
  creditos: number;
  saldo: number;
  lancamentos: LancamentoConta[];
};

export type RateioPartner = {
  partnerId: string;
  participacao: number;
  voos: number;
  total: number;
  pago: number;
  saldo: number;
  hours: number;
  byAircraft: RateioAircraft[];
  byCategory: RateioCategory[];
  aportes: AporteAplicado[];
};

export type Rateio = {
  partners: RateioPartner[];
  total: number;
  pago: number;
  saldo: number;
  realizado: number;
  previsto: number;
  provisionado: number;
  fecha: boolean;
};

/** Ligação manual trecho ↔ comprovante Vibra (conferência de combustível). */
export type AlocacaoVibra = {
  legId: string;
  abastecimentoId: string;
};

/**
 * Correção manual do sócio na conferência Vibra (por trecho).
 * Não altera o itinerário — só o rateio/totais da aba Abastecimentos.
 */
export type PartnerOverrideVibra = {
  legId: string;
  partnerId: string;
};

/** Sócio atribuído ao comprovante/NF Vibra (Sóc.Abast.). */
export type SocioAbastecimentoVibra = {
  abastecimentoId: string;
  partnerId: string;
  /**
   * Litros da NF que ficam com o Sóc.Abast.
   * O restante vai no rateio (Resp.Vôo das pernas marcadas ou dos outros sócios do grupo).
   * Ex.: Humberto abastece 617 L mas declara só 120 L seus.
   */
  litrosProprios?: number | null;
};

/** Perna marcada manualmente para rateio (fatia da NF vai ao Resp.Vôo). */
export type RateioTrechoVibra = {
  legId: string;
};

/** Abastecimento incluído manualmente na conferência Vibra. */
export type AbastecimentoManual = {
  id: string;
  referencia: string;
  date: string;
  icao: string;
  cidade: string | null;
  litros: number;
  notaAmount: number | null;
  notaNumero: string | null;
  partnerId?: string | null;
  observacao?: string | null;
  arquivo?: string | null;
  anexoUrl?: string | null;
};

export type Kpis = {
  horasVoadas: number;
  horasPrevistas: number;
  custoComprometido: number;
  custoRealizado: number;
  custoHora: number | null;
  prontas: number;
  totalAeronaves: number;
  retidas: string[];
  saldoAberto: number;
  variacaoHoras: string | null;
  variacaoCusto: string | null;
};

export type CategoryTotal = {
  category: ExpenseCategory;
  amount: number;
};
