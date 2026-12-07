import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type FormValues } from '../patient-registration.types';
import DuplicateCheckModal from './duplicate-check-modal.component';
import {
  birthdateOf,
  type DuplicateCheckResult,
  phonesOf,
  reviewNote,
  typedIdentifiersOf,
} from './duplicate-check.resource';

const match = (level: 'POSSIBLE' | 'STRONG' | 'CONFIRMED') => ({
  uuid: 'p1',
  name: 'Amina Bello',
  gender: 'F',
  birthdate: '1990-03-04T00:00:00.000+0000',
  birthdateEstimated: false,
  age: 36,
  identifier: '1000N6V',
  identifierType: 'Medihealth ID',
  phone: '0809***1234',
  level,
  reasons: ['same name', 'same sex', 'same date of birth'],
});

const result = (level: 'POSSIBLE' | 'STRONG' | 'CONFIRMED'): DuplicateCheckResult => ({
  enabled: true,
  level,
  reviewAttributeType: 'review-attr',
  matches: [match(level)],
});

describe('duplicate check helpers', () => {
  it('sends phone numbers, typed identifiers and the birthdate', () => {
    const values = {
      telephoneNumber: '',
      attributes: { phone: '0809 123 4567', city: 'Ibadan', nok: '+2348031112222' },
      identifiers: {
        mh: { identifierValue: '1000ABC', autoGeneration: true, initialValue: '' },
        nin: { identifierValue: '12345678901', autoGeneration: false, initialValue: '' },
      },
      birthdate: new Date(1990, 2, 4),
    } as unknown as FormValues;
    expect(phonesOf(values)).toEqual(['0809 123 4567', '+2348031112222']);
    expect(typedIdentifiersOf(values)).toEqual(['12345678901']);
    expect(birthdateOf(values)).toBe('1990-03-04');
  });

  it('keeps who reviewed and why', () => {
    const note = reviewNote([match('STRONG')], ' twin sister ', 'Records Alafara');
    expect(note).toMatch(/^Not a duplicate of 1000N6V: twin sister \(reviewed by Records Alafara, .* UTC\)$/);
  });
});

describe('DuplicateCheckModal', () => {
  it('a potential duplicate needs a reason before registering as a different person', async () => {
    const onRegisterAnyway = vi.fn();
    render(<DuplicateCheckModal result={result('STRONG')} onClose={vi.fn()} onRegisterAnyway={onRegisterAnyway} />);
    expect(screen.getByText('This patient may already be registered')).toBeInTheDocument();
    expect(screen.getByTestId('duplicate-match')).toHaveTextContent('Amina Bello');
    expect(screen.getByTestId('duplicate-match')).toHaveTextContent(
      'Matches on: same name, same sex, same date of birth',
    );
    const register = screen.getByTestId('register-anyway');
    expect(register).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Why is this a different person?'), 'twin sister');
    expect(register).toBeEnabled();
    await userEvent.click(register);
    expect(onRegisterAnyway).toHaveBeenCalledWith('twin sister');
  });

  it('similar names only: continue without a reason', async () => {
    const onRegisterAnyway = vi.fn();
    render(<DuplicateCheckModal result={result('POSSIBLE')} onClose={vi.fn()} onRegisterAnyway={onRegisterAnyway} />);
    expect(screen.getByText('Similar patients found')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('register-anyway'));
    expect(onRegisterAnyway).toHaveBeenCalledWith(null);
  });

  it('a confirmed duplicate cannot be registered again', () => {
    render(<DuplicateCheckModal result={result('CONFIRMED')} onClose={vi.fn()} onRegisterAnyway={vi.fn()} />);
    expect(screen.queryByTestId('register-anyway')).not.toBeInTheDocument();
    expect(screen.getByTestId('open-existing-patient')).toBeInTheDocument();
  });

  it('Open this patient hands the existing patient back to the form', async () => {
    const onOpenPatient = vi.fn();
    render(
      <DuplicateCheckModal
        result={result('STRONG')}
        onClose={vi.fn()}
        onRegisterAnyway={vi.fn()}
        onOpenPatient={onOpenPatient}
      />,
    );
    await userEvent.click(screen.getByTestId('open-existing-patient'));
    expect(onOpenPatient).toHaveBeenCalledWith('p1');
  });
});
