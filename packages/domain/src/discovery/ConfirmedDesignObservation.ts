import {
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  type DesignArtifactId,
  type DesignArtifactRevisionId
} from '../product/ids.js';
import { createActorId, isValidInstant, type ActorId, type Instant } from '../requirements/ids.js';
import { DomainError } from '../requirements/errors.js';

const SAFE_OBSERVATION_ID_REGEX = /^[A-Za-z0-9._-]{1,64}$/;
const SAFE_SCREEN_OR_REGION_REGEX = /^[A-Za-z0-9._:-]{1,128}$/;
export const MAX_OBSERVED_ELEMENT_LENGTH = 2000;
export const MAX_BEHAVIORAL_NOTE_LENGTH = 2000;

export interface ConfirmedDesignObservation {
  readonly observationId: string;
  readonly designArtifactId: DesignArtifactId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly screenId: string;
  readonly regionRef?: string;
  readonly observedElement: string;
  readonly behavioralNote?: string;
  readonly confirmedBy: ActorId;
  readonly confirmedAt: Instant;
}

export function buildDesignObservationLocator(params: {
  readonly designArtifactId: DesignArtifactId | string;
  readonly revisionNumber: number;
  readonly screenId: string;
  readonly regionRef?: string;
  readonly observationId: string;
}): string {
  const designArtifactId = createDesignArtifactId(params.designArtifactId);
  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new DomainError(`Invalid design revision number: '${params.revisionNumber}'`);
  }
  const screenId = params.screenId.trim();
  if (!SAFE_SCREEN_OR_REGION_REGEX.test(screenId)) {
    throw new DomainError(`Invalid screenId for design observation: '${params.screenId}'`);
  }
  const observationId = params.observationId.trim();
  if (!SAFE_OBSERVATION_ID_REGEX.test(observationId)) {
    throw new DomainError(
      `observationId must match /^[A-Za-z0-9._-]{1,64}$/: '${params.observationId}'`
    );
  }
  if (params.regionRef !== undefined && params.regionRef.trim().length > 0) {
    const regionRef = params.regionRef.trim();
    if (!SAFE_SCREEN_OR_REGION_REGEX.test(regionRef)) {
      throw new DomainError(`Invalid regionRef for design observation: '${params.regionRef}'`);
    }
    return `design:${designArtifactId}@r${params.revisionNumber}:screen:${screenId}#region:${regionRef}#observation:${observationId}`;
  }
  return `design:${designArtifactId}@r${params.revisionNumber}:screen:${screenId}#observation:${observationId}`;
}

export function createConfirmedDesignObservation(input: {
  readonly observationId: string;
  readonly designArtifactId: DesignArtifactId | string;
  readonly designRevisionId: DesignArtifactRevisionId | string;
  readonly screenId: string;
  readonly regionRef?: string;
  readonly observedElement: string;
  readonly behavioralNote?: string;
  readonly confirmedBy: ActorId | string;
  readonly confirmedAt: Instant | string;
}): ConfirmedDesignObservation {
  const observationId = input.observationId.trim();
  if (!SAFE_OBSERVATION_ID_REGEX.test(observationId)) {
    throw new DomainError(
      `observationId must be 1..64 characters using [A-Za-z0-9._-]: '${input.observationId}'`
    );
  }

  const designArtifactId = createDesignArtifactId(input.designArtifactId);
  const designRevisionId = createDesignArtifactRevisionId(input.designRevisionId);

  const screenId = input.screenId.trim();
  if (!SAFE_SCREEN_OR_REGION_REGEX.test(screenId)) {
    throw new DomainError(`screenId must be a valid non-empty identifier: '${input.screenId}'`);
  }

  let regionRef: string | undefined;
  if (input.regionRef !== undefined && input.regionRef.trim().length > 0) {
    const trimmedRegion = input.regionRef.trim();
    if (!SAFE_SCREEN_OR_REGION_REGEX.test(trimmedRegion)) {
      throw new DomainError(`regionRef must be a valid identifier: '${input.regionRef}'`);
    }
    regionRef = trimmedRegion;
  }

  const observedElement = input.observedElement.trim();
  if (!observedElement) {
    throw new DomainError('ConfirmedDesignObservation observedElement must be non-empty');
  }
  if (observedElement.length > MAX_OBSERVED_ELEMENT_LENGTH) {
    throw new DomainError(
      `ConfirmedDesignObservation observedElement must not exceed ${MAX_OBSERVED_ELEMENT_LENGTH} characters`
    );
  }

  let behavioralNote: string | undefined;
  if (input.behavioralNote !== undefined && input.behavioralNote.trim().length > 0) {
    const trimmedNote = input.behavioralNote.trim();
    if (trimmedNote.length > MAX_BEHAVIORAL_NOTE_LENGTH) {
      throw new DomainError(
        `ConfirmedDesignObservation behavioralNote must not exceed ${MAX_BEHAVIORAL_NOTE_LENGTH} characters`
      );
    }
    behavioralNote = trimmedNote;
  }

  const confirmedBy = createActorId(input.confirmedBy);
  if (!isValidInstant(input.confirmedAt)) {
    throw new DomainError(`Invalid confirmedAt instant: '${input.confirmedAt}'`);
  }

  return Object.freeze({
    observationId,
    designArtifactId,
    designRevisionId,
    screenId,
    ...(regionRef !== undefined ? { regionRef } : {}),
    observedElement,
    ...(behavioralNote !== undefined ? { behavioralNote } : {}),
    confirmedBy,
    confirmedAt: input.confirmedAt as Instant
  });
}
