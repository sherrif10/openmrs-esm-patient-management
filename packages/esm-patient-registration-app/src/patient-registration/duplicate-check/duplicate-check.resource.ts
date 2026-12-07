import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { type FormValues } from '../patient-registration.types';

/**
 * MediHealth: possible duplicates of the patient being registered, from the MediHealth module
 * (GET medihealth/duplicates). Only patients of the user's own PHC are ever returned (data filter).
 * STRONG and CONFIRMED hold the registration until reviewed; POSSIBLE is shown but never blocks.
 */
export type DuplicateLevel = 'NONE' | 'POSSIBLE' | 'STRONG' | 'CONFIRMED';

export interface DuplicateMatch {
  uuid: string;
  name: string;
  gender: string;
  birthdate: string | number | null;
  birthdateEstimated: boolean;
  age: number | null;
  identifier: string | null;
  identifierType: string | null;
  phone: string | null;
  level: DuplicateLevel;
  reasons: Array<string>;
}

export interface DuplicateCheckResult {
  enabled: boolean;
  level: DuplicateLevel;
  reviewAttributeType?: string;
  matches: Array<DuplicateMatch>;
}

/** Attribute values that look like phone numbers (own phone, next of kin phone...). */
export function phonesOf(values: FormValues): Array<string> {
  const candidates = [values.telephoneNumber, ...Object.values(values.attributes ?? {})];
  return candidates.filter((v): v is string => typeof v === 'string' && /^\+?[\d\s-]{7,}$/.test(v.trim()));
}

/** Identifiers typed in by the user (not the auto-generated MediHealth ID). */
export function typedIdentifiersOf(values: FormValues): Array<string> {
  return Object.values(values.identifiers ?? {})
    .filter((i) => i && !i.autoGeneration && i.identifierValue && i.identifierValue !== i.initialValue)
    .map((i) => i.identifierValue.trim());
}

export function birthdateOf(values: FormValues): string | null {
  const b = values.birthdate;
  if (b instanceof Date && !isNaN(b.getTime())) {
    return [b.getFullYear(), String(b.getMonth() + 1).padStart(2, '0'), String(b.getDate()).padStart(2, '0')].join('-');
  }
  if (typeof b === 'string' && b) {
    return b.substring(0, 10);
  }
  if (values.yearsEstimated || values.monthsEstimated) {
    const d = new Date();
    d.setFullYear(d.getFullYear() - (Number(values.yearsEstimated) || 0));
    d.setMonth(d.getMonth() - (Number(values.monthsEstimated) || 0));
    return birthdateOf({ ...values, birthdate: d });
  }
  return null;
}

export async function checkDuplicates(values: FormValues): Promise<DuplicateCheckResult> {
  const params = new URLSearchParams();
  const add = (k: string, v?: string | null) => v && params.append(k, v);
  add('givenName', values.givenName?.trim());
  add('middleName', values.middleName?.trim());
  add('familyName', values.familyName?.trim());
  add('gender', values.gender);
  add('birthdate', birthdateOf(values));
  params.append('birthdateEstimated', String(Boolean(values.birthdateEstimated)));
  phonesOf(values).forEach((p) => params.append('phone', p));
  typedIdentifiersOf(values).forEach((i) => params.append('identifier', i));
  const { data } = await openmrsFetch<DuplicateCheckResult>(`${restBaseUrl}/medihealth/duplicates?${params}`);
  return data;
}

export function blocks(level: DuplicateLevel) {
  return level === 'STRONG' || level === 'CONFIRMED';
}

/** The text kept on the new patient's "Duplicate review" attribute (audit trail). */
export function reviewNote(matches: Array<DuplicateMatch>, reason: string, user: string): string {
  const ids = matches
    .filter((m) => blocks(m.level))
    .map((m) => m.identifier ?? m.uuid)
    .join(', ');
  const when = new Date().toISOString().substring(0, 16).replace('T', ' ');
  return `Not a duplicate of ${ids}: ${reason.trim()} (reviewed by ${user}, ${when} UTC)`.substring(0, 1000);
}
