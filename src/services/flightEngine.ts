import { BRAZILIAN_AIRPORTS } from '../data/brazilAviation.ts';
import type { TravelCriteria } from '../types/viaia.ts';

/**
 * Validação pura de escopo dos critérios de busca de voos no Brasil.
 * Nenhum dado fictício ou simulado é gerado aqui — todas as tarifas vêm
 * exclusivamente das APIs em tempo real no servidor.
 */
export function validateCriteriaScope(criteria: TravelCriteria): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!criteria.origin) {
    errors.push('Selecione o aeroporto de origem no Brasil.');
  }
  if (!criteria.destinations || (Array.isArray(criteria.destinations) && criteria.destinations.length === 0)) {
    errors.push('Informe ao menos um destino com aeroporto no Brasil.');
  } else if (Array.isArray(criteria.destinations)) {
    const invalid = criteria.destinations.filter((d) => !BRAZILIAN_AIRPORTS[d.toUpperCase()]);
    if (invalid.length > 0) {
      errors.push(`Aeroporto(s) não reconhecido(s): ${invalid.join(', ')}.`);
    }
  }
  if (criteria.minDays !== null && (criteria.minDays < 1 || criteria.minDays > 30)) {
    errors.push('Duração mínima deve ficar entre 1 e 30 dias.');
  }
  if (criteria.passengers !== null && (criteria.passengers < 1 || criteria.passengers > 9)) {
    errors.push('Número de passageiros deve ficar entre 1 e 9 adultos.');
  }

  return { valid: errors.length === 0, errors };
}
