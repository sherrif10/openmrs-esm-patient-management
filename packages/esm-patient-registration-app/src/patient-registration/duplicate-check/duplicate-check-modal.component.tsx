import React, { useState } from 'react';
import {
  Button,
  ComposedModal,
  InlineNotification,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Tag,
  TextArea,
} from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { formatDate, navigate, parseDate } from '@openmrs/esm-framework';
import { blocks, type DuplicateCheckResult, type DuplicateMatch } from './duplicate-check.resource';
import styles from './duplicate-check-modal.scss';

interface DuplicateCheckModalProps {
  result: DuplicateCheckResult;
  onClose: () => void;
  /** Register anyway; reason is required when the matches hold the registration. */
  onRegisterAnyway: (reason: string | null) => void;
  /** Leave the form for the existing patient (without the "discard changes?" prompt). */
  onOpenPatient?: (patientUuid: string) => void;
}

const levelTag = (m: DuplicateMatch, t: (k: string, d: string) => string) => {
  if (m.level === 'CONFIRMED') {
    return <Tag type="red">{t('confirmedDuplicate', 'Confirmed duplicate')}</Tag>;
  }
  if (m.level === 'STRONG') {
    return <Tag type="magenta">{t('potentialDuplicate', 'Potential duplicate')}</Tag>;
  }
  return <Tag type="cool-gray">{t('similarPatient', 'Similar patient')}</Tag>;
};

/**
 * MediHealth: shown before a new patient is saved when the PHC already has similar patients.
 * Users can open the existing patient instead, or (for potential duplicates) confirm it is a
 * different person with a reason, which is kept on the new record. A confirmed duplicate (same
 * unique identifier) cannot be registered again.
 */
const DuplicateCheckModal: React.FC<DuplicateCheckModalProps> = ({
  result,
  onClose,
  onRegisterAnyway,
  onOpenPatient,
}) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const held = blocks(result.level);
  const confirmed = result.level === 'CONFIRMED';

  return (
    <ComposedModal open onClose={onClose} size="md" preventCloseOnClickOutside data-testid="duplicate-check-modal">
      <ModalHeader
        title={
          held
            ? t('possibleDuplicateTitle', 'This patient may already be registered')
            : t('similarPatientsTitle', 'Similar patients found')
        }
      />
      <ModalBody hasScrollingContent>
        <p className={styles.intro}>
          {confirmed
            ? t(
                'confirmedDuplicateIntro',
                'A patient with the same unique identifier is already registered. Open that patient instead of creating another record.',
              )
            : held
              ? t(
                  'potentialDuplicateIntro',
                  'Several details match a patient already registered at this facility. Check with the patient and open the existing record if it is the same person.',
                )
              : t(
                  'similarPatientsIntro',
                  'These patients have a similar name. Names alone do not mean it is the same person; check before continuing.',
                )}
        </p>
        <ul className={styles.matches}>
          {result.matches.map((m) => (
            <li key={m.uuid} className={styles.match} data-testid="duplicate-match">
              <div className={styles.matchTop}>
                <span className={styles.name}>{m.name}</span>
                {levelTag(m, t)}
              </div>
              <div className={styles.details}>
                {[
                  m.identifier ? `${m.identifierType ?? t('id', 'ID')}: ${m.identifier}` : null,
                  m.gender,
                  m.birthdate
                    ? `${m.birthdateEstimated ? '~' : ''}${formatDate(parseDate(String(m.birthdate)), { mode: 'wide', time: false })}`
                    : null,
                  m.age !== null && m.age !== undefined ? t('ageYears', '{{age}} yrs', { age: m.age }) : null,
                  m.phone,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <div className={styles.reasons}>
                {t('matchesOn', 'Matches on')}: {m.reasons.join(', ')}
              </div>
              <Button
                kind="tertiary"
                size="sm"
                data-testid="open-existing-patient"
                onClick={() =>
                  onOpenPatient ? onOpenPatient(m.uuid) : navigate({ to: `\${openmrsSpaBase}patient/${m.uuid}/chart` })
                }>
                {t('openExistingPatient', 'Open this patient')}
              </Button>
            </li>
          ))}
        </ul>
        {held && !confirmed && (
          <>
            <InlineNotification
              kind="warning"
              lowContrast
              hideCloseButton
              title={t('differentPersonTitle', 'Is this a different person?')}
              subtitle={t(
                'differentPersonSubtitle',
                'Only register a new patient if you have checked that this is not the same person. Your name and reason are saved with the new record.',
              )}
            />
            <TextArea
              id="duplicate-review-reason"
              labelText={t('differentPersonReason', 'Why is this a different person?')}
              placeholder={t(
                'differentPersonPlaceholder',
                'e.g. different mother, different village; patient confirmed they were never registered here',
              )}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
            />
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={onClose}>
          {t('backToForm', 'Back to the form')}
        </Button>
        {!confirmed && (
          <Button
            kind={held ? 'danger' : 'primary'}
            data-testid="register-anyway"
            disabled={held && reason.trim().length < 5}
            onClick={() => onRegisterAnyway(held ? reason : null)}>
            {held
              ? t('registerDifferentPerson', 'Register as a different person')
              : t('continueRegistration', 'Continue registration')}
          </Button>
        )}
      </ModalFooter>
    </ComposedModal>
  );
};

export default DuplicateCheckModal;
