import type { AirlineCode } from './brazilAviation';

export type SeatRating = 'comfort' | 'front' | 'standard' | 'avoid';

export interface SeatDetail {
  seatId: string; // Ex: "2A", "12F"
  row: number;
  letter: string;
  rating: SeatRating;
  zoneLabel: string; // Ex: "GOL+ Conforto", "Assento Dianteiro", "Assento Padrão"
  legroomCm: number;
  recline: 'Completa' | 'Limitada' | 'Não reclina';
  power: string;
  feePerSegment: number; // R$ real estimado por trecho na marcação antecipada
  verdictTitle: string;
  reason: string;
  viewTip: string;
}

export interface AircraftCabinRow {
  rowNumber: number;
  isExitRow?: boolean;
  isWingRow?: boolean;
  sectionTag?: string;
  sectionPriceRange?: string;
  leftSeats: SeatDetail[];
  rightSeats: SeatDetail[];
}

export interface AircraftSeatGuide {
  airlineCode: AirlineCode;
  airlineName: string;
  aircraftName: string;
  layoutLabel: string;
  cabinAdvantage: string;
  pricingNote: string;
  legendPrices: {
    comfort: string;
    front: string;
    standard: string;
    avoid: string;
  };
  comfortBrandName: string;
  recommendedSeatIds: string[];
  valueSeatIds: string[];
  avoidSeatIds: string[];
  rows: AircraftCabinRow[];
}

function makeSeat(params: {
  row: number;
  letter: string;
  rating: SeatRating;
  zoneLabel: string;
  legroomCm: number;
  recline: 'Completa' | 'Limitada' | 'Não reclina';
  power: string;
  feePerSegment: number;
  verdictTitle: string;
  reason: string;
  viewTip: string;
}): SeatDetail {
  return {
    seatId: `${params.row}${params.letter}`,
    ...params,
  };
}

/**
 * Mapa realista por faixa de preço das companhias aéreas brasileiras:
 * - Azul (AD): Espaço Azul · Dianteiro · Padrão · Fundo (Embraer E195-E2, 2-2)
 * - GOL (G3): GOL+ Conforto · Dianteiro · Padrão · Fundo (Boeing 737 MAX 8, 3-3)
 * - LATAM (LA): LATAM+ · Dianteiro · Padrão · Fundo (Airbus A320neo, 3-3)
 * Nota: No Brasil, a marcação antecipada de qualquer assento nas tarifas Light/Promo é paga por faixa.
 */
export function getAircraftSeatGuide(
  airlineCode: AirlineCode = 'LA',
  destinationCity = 'seu destino'
): AircraftSeatGuide {
  // AZUL — EMBRAER E195-E2 (2 - 2)
  if (airlineCode === 'AD') {
    const rowsSpec: Array<{
      rowNumber: number;
      isExitRow?: boolean;
      isWingRow?: boolean;
      sectionTag?: string;
      sectionPriceRange?: string;
      rating: SeatRating;
      zoneLabel: string;
      legroomCm: number;
      recline: 'Completa' | 'Limitada' | 'Não reclina';
      fee: number;
      reason: string;
    }> = [
      {
        rowNumber: 1,
        sectionTag: 'Espaço Azul · 1ª Fileira',
        sectionPriceRange: 'R$ 99 / trecho',
        rating: 'comfort',
        zoneLabel: 'Espaço Azul · 1ª Fileira',
        legroomCm: 86,
        recline: 'Completa',
        fee: 99,
        reason: 'Máximo espaço para as pernas, desembarque imediato, embarque prioritário e ninguém reclinando na frente.',
      },
      {
        rowNumber: 3,
        rating: 'comfort',
        zoneLabel: 'Espaço Azul · Cabine Silenciosa',
        legroomCm: 86,
        recline: 'Completa',
        fee: 79,
        reason: '86 cm de espaço real + bolsa sob o assento da frente + vista limpa à frente da asa.',
      },
      {
        rowNumber: 6,
        sectionTag: 'Assento Dianteiro · Frente da Asa',
        sectionPriceRange: 'R$ 49 / trecho',
        rating: 'front',
        zoneLabel: 'Dianteiro · Sem Assento do Meio',
        legroomCm: 79,
        recline: 'Completa',
        fee: 49,
        reason: 'No Embraer E195-E2 da Azul não existe assento do meio (2-2). Fileira 6 entrega ótimo custo-benefício à frente da asa.',
      },
      {
        rowNumber: 12,
        isExitRow: true,
        isWingRow: true,
        sectionTag: 'Espaço Azul · Saída de Emergência',
        sectionPriceRange: 'R$ 89 / trecho',
        rating: 'comfort',
        zoneLabel: 'Espaço Azul · Emergência',
        legroomCm: 91,
        recline: 'Completa',
        fee: 89,
        reason: 'Maior vão para esticar totalmente as pernas (91 cm) em voos de 2h a 4h pelo Brasil.',
      },
      {
        rowNumber: 16,
        isWingRow: true,
        sectionTag: 'Assento Padrão (Marcação Antecipada)',
        sectionPriceRange: 'R$ 35 / trecho',
        rating: 'standard',
        zoneLabel: 'Assento Padrão · 2-2',
        legroomCm: 78,
        recline: 'Completa',
        fee: 35,
        reason: 'Tarifa de marcação mais acessível mantendo o conforto 2-2 com TV ao vivo na maioria dos E195-E2.',
      },
      {
        rowNumber: 20,
        rating: 'standard',
        zoneLabel: 'Assento Padrão · 2-2',
        legroomCm: 78,
        recline: 'Completa',
        fee: 35,
        reason: 'Assento padrão confortável sem poltrona do meio, ideal para viajar em dupla pagando menos na marcação.',
      },
      {
        rowNumber: 28,
        sectionTag: 'Fundo / Evite pagar por esta fileira',
        sectionPriceRange: 'R$ 29 / trecho',
        rating: 'avoid',
        zoneLabel: 'Última Fileira · Lavatório',
        legroomCm: 76,
        recline: 'Não reclina',
        fee: 29,
        reason: 'Não vale pagar a marcação: encosto travado na parede traseira, mais ruído e fila constante para o banheiro.',
      },
    ];

    const rows: AircraftCabinRow[] = rowsSpec.map((r) => {
      const buildPair = (letters: [string, string]) =>
        letters.map((letter) => {
          const isWindow = letter === 'A' || letter === 'D';
          return makeSeat({
            row: r.rowNumber,
            letter,
            rating: r.rating,
            zoneLabel: r.zoneLabel,
            legroomCm: r.legroomCm,
            recline: r.recline,
            power: 'Tomada USB individual + TV ao vivo',
            feePerSegment: r.fee,
            verdictTitle:
              r.rating === 'comfort'
                ? `Espaço Azul · R$ ${r.fee}`
                : r.rating === 'front'
                ? `Dianteiro · R$ ${r.fee}`
                : r.rating === 'avoid'
                ? `Evite · R$ ${r.fee}`
                : `Padrão · R$ ${r.fee}`,
            reason: r.reason,
            viewTip: isWindow
              ? r.isWingRow
                ? `Janela sobre a asa — ótima estabilidade na aproximação para ${destinationCity}.`
                : `Janela panorâmica limpa! Perfeita para fotos na chegada em ${destinationCity}.`
              : 'Corredor prático para levantar sem incomodar ninguém.',
          });
        });

      return {
        rowNumber: r.rowNumber,
        isExitRow: r.isExitRow,
        isWingRow: r.isWingRow,
        sectionTag: r.sectionTag,
        sectionPriceRange: r.sectionPriceRange,
        leftSeats: buildPair(['A', 'B']),
        rightSeats: buildPair(['C', 'D']),
      };
    });

    return {
      airlineCode: 'AD',
      airlineName: 'Azul',
      aircraftName: 'Embraer E195-E2',
      layoutLabel: '2 - 2 (Sem assento do meio)',
      cabinAdvantage:
        'Na Azul, o Embraer E195-E2 tem configuração 2-2 (ninguém vai no meio). Vale escolher o Espaço Azul (R$ 79–99) para pernas longas ou Padrão (R$ 35) para economizar viajando em dupla.',
      pricingNote:
        'Valores estimados por trecho na tarifa Econômica da Azul. Marcação sem custo só ocorre na atribuição aleatória no check-in (48h antes) ou para clientes TudoAzul Diamante/Safira.',
      legendPrices: {
        comfort: 'Espaço Azul (R$ 79–99)',
        front: 'Dianteiro (R$ 49)',
        standard: 'Padrão (R$ 35)',
        avoid: 'Evite / Sem reclinação (R$ 29)',
      },
      comfortBrandName: 'Espaço Azul',
      recommendedSeatIds: ['3A', '12A', '1D'],
      valueSeatIds: ['6A', '16A', '16D'],
      avoidSeatIds: ['28A', '28B', '28C', '28D'],
      rows,
    };
  }

  // GOL (G3 — Boeing 737 MAX 8) ou LATAM (LA — Airbus A320neo)
  const isGol = airlineCode === 'G3';
  const airlineName =
    airlineCode === 'G3'
      ? 'GOL'
      : airlineCode === '2F'
      ? 'Azul Conecta'
      : airlineCode === 'E4'
      ? 'Abaeté'
      : 'LATAM';
  const aircraftName = isGol ? 'Boeing 737 MAX 8' : 'Airbus A320neo';
  const comfortBrand = isGol ? 'GOL+ Conforto' : 'Assento LATAM+';

  const feeFrontComfort = isGol ? 79 : 89;
  const feeExitComfort = isGol ? 95 : 109;
  const feeFrontRow = isGol ? 49 : 55;
  const feeStandard = isGol ? 35 : 39;
  const feeBack = isGol ? 29 : 35;

  const rowsSpec: Array<{
    rowNumber: number;
    isExitRow?: boolean;
    isWingRow?: boolean;
    sectionTag?: string;
    sectionPriceRange?: string;
    baseRating: SeatRating;
    zoneLabel: string;
    legroomCm: number;
    recline: 'Completa' | 'Limitada' | 'Não reclina';
    fee: number;
    reason: string;
  }> = [
    {
      rowNumber: 2,
      sectionTag: `${comfortBrand} · Fileiras Dianteiras`,
      sectionPriceRange: `R$ ${feeFrontComfort} / trecho`,
      baseRating: 'comfort',
      zoneLabel: `${comfortBrand} · Mais Espaço`,
      legroomCm: 86,
      recline: 'Completa',
      fee: feeFrontComfort,
      reason: 'Fileira frontal silenciosa, embarque prioritário, até 10 cm extras para as pernas e desembarque rápido.',
    },
    {
      rowNumber: 6,
      sectionTag: 'Assento Dianteiro · Frente da Asa',
      sectionPriceRange: `R$ ${feeFrontRow} / trecho`,
      baseRating: 'front',
      zoneLabel: 'Dianteiro · Preferencial',
      legroomCm: 76,
      recline: 'Completa',
      fee: feeFrontRow,
      reason: 'Melhor equilíbrio entre preço e conforto: à frente da asa, vista limpa da janela e saída mais rápida.',
    },
    {
      rowNumber: 11,
      isWingRow: true,
      baseRating: 'avoid',
      zoneLabel: 'Antes da Saída de Emergência',
      legroomCm: 75,
      recline: 'Não reclina',
      fee: feeStandard,
      reason: 'Atenção: custa o mesmo do Padrão, mas por regra da ANAC não reclina por ficar antes da saída de emergência.',
    },
    {
      rowNumber: 12,
      isExitRow: true,
      isWingRow: true,
      sectionTag: `${comfortBrand} · Saída de Emergência`,
      sectionPriceRange: `R$ ${feeExitComfort} / trecho`,
      baseRating: 'comfort',
      zoneLabel: `${comfortBrand} · Emergência (92 cm)`,
      legroomCm: 92,
      recline: 'Completa',
      fee: feeExitComfort,
      reason: 'Maior espaço para pernas da aeronave (92 cm). Excelente investimento para pessoas altas ou voos acima de 2h30.',
    },
    {
      rowNumber: 17,
      isWingRow: true,
      sectionTag: 'Assento Padrão (Marcação Antecipada)',
      sectionPriceRange: `R$ ${feeStandard} / trecho`,
      baseRating: 'standard',
      zoneLabel: 'Assento Padrão · Meio da Cabine',
      legroomCm: 76,
      recline: 'Completa',
      fee: feeStandard,
      reason: 'Valor mais acessível para garantir janela (A/F) ou corredor (C/D) com reclinação completa.',
    },
    {
      rowNumber: 24,
      baseRating: 'standard',
      zoneLabel: 'Assento Padrão',
      legroomCm: 75,
      recline: 'Completa',
      fee: feeStandard,
      reason: 'Assento padrão da cabine econômica; vale escolher janela ou corredor para não ficar preso no meio.',
    },
    {
      rowNumber: 30,
      sectionTag: 'Fundo / Evite pagar por esta fileira',
      sectionPriceRange: `R$ ${feeBack} / trecho`,
      baseRating: 'avoid',
      zoneLabel: 'Última Fileira · Lavatório',
      legroomCm: 73,
      recline: 'Não reclina',
      fee: feeBack,
      reason: 'Não vale o custo: não reclina, tem fila constante para o lavatório, mais ruído e desembarque por último.',
    },
  ];

  const rows: AircraftCabinRow[] = rowsSpec.map((r) => {
    const buildTriple = (letters: [string, string, string]) =>
      letters.map((letter) => {
        const isMiddle = letter === 'B' || letter === 'E';
        const isWindow = letter === 'A' || letter === 'F';
        const rating: SeatRating =
          r.baseRating === 'avoid'
            ? 'avoid'
            : isMiddle && r.baseRating !== 'comfort'
            ? 'avoid'
            : r.baseRating;

        // Assento do meio em fileiras padrão geralmente tem o mesmo preço de marcação, mas pior conforto
        const seatFee = r.fee;

        return makeSeat({
          row: r.rowNumber,
          letter,
          rating,
          zoneLabel: isMiddle ? `${r.zoneLabel} · Meio` : r.zoneLabel,
          legroomCm: r.legroomCm,
          recline: r.recline,
          power: isGol ? 'Porta USB no assento + Wi-Fi GOL Online' : 'USB/USB-C + LATAM Play no celular',
          feePerSegment: seatFee,
          verdictTitle:
            rating === 'comfort'
              ? `${comfortBrand} · R$ ${seatFee}`
              : rating === 'front'
              ? `Dianteiro · R$ ${seatFee}`
              : rating === 'avoid'
              ? isMiddle
                ? `Evite (Meio) · R$ ${seatFee}`
                : `Evite · R$ ${seatFee}`
              : `Padrão · R$ ${seatFee}`,
          reason:
            isMiddle && r.baseRating !== 'avoid'
              ? `Assento do meio custa R$ ${seatFee}/trecho igual à janela ou corredor, mas tem menos privacidade e disputa de braço. Prefira A, C, D ou F!`
              : r.reason,
          viewTip: isWindow
            ? r.isWingRow
              ? `Janela próxima à asa — ótima estabilidade no voo até ${destinationCity}.`
              : `Janela livre à frente da asa! Melhor ângulo para fotografar ${destinationCity} do alto.`
            : isMiddle
            ? 'Sem acesso direto à janela ou corredor.'
            : 'Corredor ideal para esticar as pernas e sair mais rápido.',
        });
      });

    return {
      rowNumber: r.rowNumber,
      isExitRow: r.isExitRow,
      isWingRow: r.isWingRow,
      sectionTag: r.sectionTag,
      sectionPriceRange: r.sectionPriceRange,
      leftSeats: buildTriple(['A', 'B', 'C']),
      rightSeats: buildTriple(['D', 'E', 'F']),
    };
  });

  return {
    airlineCode,
    airlineName,
    aircraftName,
    layoutLabel: '3 - 3 (Janela · Meio · Corredor)',
    cabinAdvantage: isGol
      ? 'Na GOL, a marcação antecipada varia por zona: GOL+ Conforto (R$ 79–95), Dianteiro (R$ 49) e Padrão (R$ 35). Como janela/corredor custam o mesmo que o meio, evite pagar por B, E, fileira 11 ou 30!'
      : 'Na LATAM, os preços por trecho seguem as zonas LATAM+ (R$ 89–109), Dianteiro (R$ 55) e Padrão (R$ 39). Escolha janela (A/F) ou corredor (C/D) e fuja das fileiras 11 e 30!',
    pricingNote: isGol
      ? 'Valores estimados por trecho nas tarifas Promo/Light da GOL. Sem pagar, o sistema sorteia um assento aleatório na abertura do check-in (48h antes).'
      : 'Valores estimados por trecho nas tarifas Light da LATAM. Sem marcação paga, um assento aleatório é atribuído automaticamente no check-in.',
    legendPrices: {
      comfort: `${comfortBrand} (R$ ${feeFrontComfort}–${feeExitComfort})`,
      front: `Dianteiro (R$ ${feeFrontRow})`,
      standard: `Padrão (R$ ${feeStandard})`,
      avoid: `Evite / Meio / Sem reclinação (R$ ${feeBack}–${feeStandard})`,
    },
    comfortBrandName: comfortBrand,
    recommendedSeatIds: ['2A', '12A', '12F'],
    valueSeatIds: ['6A', '6F', '17A'],
    avoidSeatIds: ['11A', '11B', '11C', '30A', '30B', '30F'],
    rows,
  };
}
