import {
  randomBytes,
} from 'node:crypto';

import type {
  DiscordGuildSnapshot,
} from '../inspector/types.js';

import {
  normalizeDiscordStructureSnapshot,
} from './liveDrift.js';

import {
  verifyRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseActionTimeAuthorizationContext,
  RolePhaseActionTimeAuthorizationIO,
  RolePhaseActionTimeAuthorizationResult,
  RolePhaseActionTimeChallenge,
  RolePhaseActionTimeCheck,
  RolePhaseActionTimeFailureStage,
  RolePhaseActionTimeHumanAuthorizer,
  RolePhaseActionTimeSnapshotProvider,
  RolePhaseHumanAuthorizationArtifact,
} from './rolePhaseActionTimeAuthorizationTypes.js';

export const ROLE_PHASE_MAX_SNAPSHOT_AGE_MS =
  30 *
  60 *
  1000;

export const ROLE_PHASE_ACTION_TIME_CHALLENGE_TTL_MS =
  120 *
  1000;

const SHA256_PATTERN =
  /^[0-9a-f]{64}$/;

const NONCE_PATTERN =
  /^[0-9a-f]{24}$/;

function dateMs(
  value:
    string,
): number | null {
  const parsed =
    new Date(
      value,
    ).getTime();

  return Number.isFinite(
    parsed,
  )
    ? parsed
    : null;
}

function snapshotIsFresh(
  capturedAt:
    string,

  now:
    Date,
): boolean {
  const captured =
    dateMs(
      capturedAt,
    );

  if (
    captured ===
      null
  ) {
    return false;
  }

  const age =
    now.getTime() -
    captured;

  return (
    age >=
      0 &&
    age <=
      ROLE_PHASE_MAX_SNAPSHOT_AGE_MS
  );
}

function challengeStillValid(
  expiresAt:
    string,

  now:
    Date,
): boolean {
  const expires =
    dateMs(
      expiresAt,
    );

  return (
    expires !==
      null &&
    now.getTime() <
      expires
  );
}

function addCheck(
  checks:
    RolePhaseActionTimeCheck[],

  id:
    string,

  ok:
    boolean,

  pass:
    string,

  block:
    string,
): void {
  checks.push({
    id,

    status:
      ok
        ? 'pass'
        : 'block',

    details:
      ok
        ? pass
        : block,
  });
}

function contextIsValid(
  context:
    RolePhaseActionTimeAuthorizationContext,
): boolean {
  return (
    context.schemaVersion ===
      1 &&
    context.executionAllowed ===
      false &&
    context.guildId
      .length >
        0 &&
    context.operationId
      .length >
        0 &&
    context.blueprintId
      .length >
        0 &&
    SHA256_PATTERN.test(
      context.requestFingerprint,
    ) &&
    SHA256_PATTERN.test(
      context.rolePhasePlanFingerprint,
    ) &&
    SHA256_PATTERN.test(
      context.pre1StructureFingerprint,
    ) &&
    dateMs(
      context.pre1CapturedAt,
    ) !==
      null
  );
}

export function buildRolePhaseActionTimeChallenge(
  options: {
    context:
      RolePhaseActionTimeAuthorizationContext;

    issuedAt:
      Date;

    nonce:
      string;
  },
): RolePhaseActionTimeChallenge {
  if (
    !contextIsValid(
      options.context,
    )
  ) {
    throw new Error(
      'ROLE_PHASE_ACTION_TIME_CONTEXT_INVALID',
    );
  }

  if (
    !NONCE_PATTERN.test(
      options.nonce,
    )
  ) {
    throw new Error(
      'ROLE_PHASE_ACTION_TIME_NONCE_INVALID',
    );
  }

  const issuedAtMs =
    options.issuedAt
      .getTime();

  if (
    !Number.isFinite(
      issuedAtMs,
    )
  ) {
    throw new Error(
      'ROLE_PHASE_ACTION_TIME_ISSUED_AT_INVALID',
    );
  }

  const expiresAt =
    new Date(
      issuedAtMs +
      ROLE_PHASE_ACTION_TIME_CHALLENGE_TTL_MS,
    );

  /*
   * La frase vincula la aprobación humana a:
   * - operación exacta;
   * - blueprint exacto;
   * - request completo por SHA-256;
   * - Role Phase Plan completo por SHA-256;
   * - nonce action-time.
   *
   * No usamos únicamente prefijos de fingerprint.
   */
  const phrase = [
    'CONFIRM ROLE PHASE',
    options.context
      .operationId,
    options.context
      .blueprintId,
    options.context
      .requestFingerprint,
    options.context
      .rolePhasePlanFingerprint,
    options.nonce,
  ].join(
    ' ',
  );

  return {
    schemaVersion: 1,

    phrase,

    nonce:
      options.nonce,

    issuedAt:
      options.issuedAt
        .toISOString(),

    expiresAt:
      expiresAt
        .toISOString(),

    executionAllowed:
      false,
  };
}

export class SingleUseRolePhaseHumanAuthorizer
implements RolePhaseActionTimeHumanAuthorizer {
  private consumed =
    false;

  private attempts =
    0;

  constructor(
    private readonly options: {
      io:
        RolePhaseActionTimeAuthorizationIO;

      nonceFactory?:
        () => string;

      now?:
        () => Date;
    },
  ) {}

  async authorize(
    context:
      RolePhaseActionTimeAuthorizationContext,
  ): Promise<
    RolePhaseHumanAuthorizationArtifact |
    null
  > {
    /*
     * Igual que el Canary:
     * replay no constituye un nuevo intento.
     */
    if (
      this.consumed
    ) {
      return null;
    }

    this.consumed =
      true;

    this.attempts +=
      1;

    if (
      !contextIsValid(
        context,
      )
    ) {
      return null;
    }

    if (
      !this.options
        .io
        .inputIsTTY ||
      !this.options
        .io
        .outputIsTTY
    ) {
      return null;
    }

    const now =
      this.options.now ??
      (() =>
        new Date());

    const nonceFactory =
      this.options
        .nonceFactory ??
      (() =>
        randomBytes(
          12,
        ).toString(
          'hex',
        ));

    const nonce =
      nonceFactory();

    if (
      !NONCE_PATTERN.test(
        nonce,
      )
    ) {
      return null;
    }

    const issuedAt =
      now();

    const challenge =
      buildRolePhaseActionTimeChallenge({
        context,

        issuedAt,

        nonce,
      });

    this.options
      .io
      .write(
        `${challenge.phrase}\n`,
      );

    const answer =
      (
        await this.options
          .io
          .readLine(
            '> ',
          )
      ).trim();

    /*
     * La vigencia se vuelve a comprobar DESPUÉS
     * del input humano.
     *
     * En expiresAt exacto ya está expirado.
     */
    if (
      !challengeStillValid(
        challenge.expiresAt,
        now(),
      )
    ) {
      return null;
    }

    if (
      answer !==
        challenge.phrase
    ) {
      return null;
    }

    return {
      schemaVersion: 1,

      authorized:
        true,

      guildId:
        context.guildId,

      operationId:
        context.operationId,

      blueprintId:
        context.blueprintId,

      requestFingerprint:
        context.requestFingerprint,

      rolePhasePlanFingerprint:
        context
          .rolePhasePlanFingerprint,

      pre1CapturedAt:
        context.pre1CapturedAt,

      pre1StructureFingerprint:
        context
          .pre1StructureFingerprint,

      challengeIssuedAt:
        challenge.issuedAt,

      challengeExpiresAt:
        challenge.expiresAt,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  isConsumed():
    boolean {
    return this.consumed;
  }

  getAttempts():
    number {
    return this.attempts;
  }
}

function targetExists(
  snapshot:
    DiscordGuildSnapshot,

  name:
    string,
): boolean {
  return snapshot
    .roles
    .some(
      role =>
        role.name ===
          name,
    );
}

function exactJson(
  value:
    unknown,
): string {
  /*
   * Los artefactos Role Phase ya tienen orden
   * determinista en su materialización.
   *
   * Esta comparación protege además metadata como
   * generatedAt, no solo el fingerprint semántico.
   */
  return JSON.stringify(
    value,
  );
}

function blockedResult(
  options: {
    request:
      RolePhaseRealTransportRequest;

    checks:
      RolePhaseActionTimeCheck[];

    authorization:
      RolePhaseHumanAuthorizationArtifact |
      null;

    pre1CapturedAt:
      string |
      null;

    pre2CapturedAt:
      string |
      null;

    pre1StructureFingerprint:
      string |
      null;

    pre2StructureFingerprint:
      string |
      null;

    humanAuthorizationAttempts:
      number;

    failureStage:
      RolePhaseActionTimeFailureStage;
  },
): RolePhaseActionTimeAuthorizationResult {
  return {
    schemaVersion: 1,

    status:
      'blocked',

    authorized:
      false,

    checks:
      options.checks,

    request:
      structuredClone(
        options.request,
      ),

    authorization:
      options.authorization
        ? structuredClone(
            options.authorization,
          )
        : null,

    pre1CapturedAt:
      options.pre1CapturedAt,

    pre2CapturedAt:
      options.pre2CapturedAt,

    pre1StructureFingerprint:
      options
        .pre1StructureFingerprint,

    pre2StructureFingerprint:
      options
        .pre2StructureFingerprint,

    humanAuthorizationAttempts:
      options
        .humanAuthorizationAttempts,

    transportCalls:
      0,

    mutationCalls:
      0,

    failureStage:
      options.failureStage,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
}

export async function runRolePhaseActionTimeAuthorization(
  options: {
    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    snapshotProvider:
      RolePhaseActionTimeSnapshotProvider;

    humanAuthorizer:
      RolePhaseActionTimeHumanAuthorizer;

    now?:
      () => Date;
  },
): Promise<
  RolePhaseActionTimeAuthorizationResult
> {
  const checks:
    RolePhaseActionTimeCheck[] =
    [];

  const now =
    options.now ??
    (() =>
      new Date());

  const authorizedRequest =
    structuredClone(
      options.request,
    );

  const authorizedRequestJson =
    exactJson(
      authorizedRequest,
    );

  const authorizedRequestFingerprint =
    authorizedRequest
      .requestFingerprint;

  const authorizedPlanFingerprint =
    options.plan
      .planFingerprint;

  /*
   * ======================================================
   * REQUEST PREFLIGHT
   * ======================================================
   */
  const requestVerification =
    verifyRolePhaseRealTransportRequest(
      options.plan,
      options.request,
      now(),
    );

  const requestValid =
    requestVerification.status ===
      'valid' &&
    requestVerification.summary
      .valid;

  addCheck(
    checks,
    'request_preflight',
    requestValid,
    'Role Phase request válido antes de PRE1.',
    'Role Phase request inválido antes de PRE1.',
  );

  if (
    !requestValid
  ) {
    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization:
        null,

      pre1CapturedAt:
        null,

      pre2CapturedAt:
        null,

      pre1StructureFingerprint:
        null,

      pre2StructureFingerprint:
        null,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'request_preflight',
    });
  }

  /*
   * ======================================================
   * PRE1
   * ======================================================
   */
  let pre1:
    DiscordGuildSnapshot;

  try {
    pre1 =
      await options
        .snapshotProvider
        .capture();
  } catch (
    error
  ) {
    addCheck(
      checks,
      'pre1_capture',
      false,
      '',
      error instanceof Error
        ? error.message
        : String(
            error,
          ),
    );

    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization:
        null,

      pre1CapturedAt:
        null,

      pre2CapturedAt:
        null,

      pre1StructureFingerprint:
        null,

      pre2StructureFingerprint:
        null,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'pre1_snapshot',
    });
  }

  let normalizedPre1;

  try {
    normalizedPre1 =
      normalizeDiscordStructureSnapshot(
        pre1,
      );
  } catch (
    error
  ) {
    addCheck(
      checks,
      'pre1_normalization',
      false,
      '',
      error instanceof Error
        ? error.message
        : String(
            error,
          ),
    );

    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization:
        null,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        null,

      pre1StructureFingerprint:
        null,

      pre2StructureFingerprint:
        null,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'pre1_snapshot',
    });
  }

  const pre1GuildMatches =
    pre1.guild.id ===
      authorizedRequest.guildId &&
    normalizedPre1.guildId ===
      authorizedRequest.guildId;

  addCheck(
    checks,
    'pre1_guild_identity',
    pre1GuildMatches,
    'PRE1 pertenece al Guild autorizado.',
    'PRE1 pertenece a otro Guild.',
  );

  const pre1Fresh =
    snapshotIsFresh(
      pre1.capturedAt,
      now(),
    );

  addCheck(
    checks,
    'pre1_snapshot_freshness',
    pre1Fresh,
    'PRE1 está dentro de la ventana máxima de 30 minutos.',
    'PRE1 está fuera de la ventana máxima de 30 minutos.',
  );

  const pre1TargetAbsent =
    !targetExists(
      pre1,
      authorizedRequest
        .payload
        .name,
    );

  addCheck(
    checks,
    'pre1_target_absent',
    pre1TargetAbsent,
    'Target ausente en PRE1.',
    'El target ya existe en PRE1.',
  );

  if (
    !pre1GuildMatches ||
    !pre1Fresh ||
    !pre1TargetAbsent
  ) {
    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization:
        null,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        null,

      pre1StructureFingerprint:
        normalizedPre1
          .structureFingerprint,

      pre2StructureFingerprint:
        null,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'pre1_snapshot',
    });
  }

  /*
   * ======================================================
   * HUMAN ACTION-TIME AUTHORIZATION
   * ======================================================
   */
  const authorizationContext:
    RolePhaseActionTimeAuthorizationContext = {
    schemaVersion: 1,

    guildId:
      authorizedRequest.guildId,

    operationId:
      authorizedRequest.operationId,

    blueprintId:
      authorizedRequest.blueprintId,

    requestFingerprint:
      authorizedRequestFingerprint,

    rolePhasePlanFingerprint:
      authorizedPlanFingerprint,

    pre1CapturedAt:
      pre1.capturedAt,

    pre1StructureFingerprint:
      normalizedPre1
        .structureFingerprint,

    executionAllowed:
      false,
  };

  const authorization =
    await options
      .humanAuthorizer
      .authorize(
        authorizationContext,
      );

  const humanAccepted =
    authorization !==
      null &&
    authorization.authorized ===
      true;

  addCheck(
    checks,
    'explicit_action_authorization',
    humanAccepted,
    'Confirmación humana action-time exacta aceptada.',
    'Confirmación humana action-time rechazada.',
  );

  if (
    !humanAccepted ||
    !authorization
  ) {
    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization:
        null,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        null,

      pre1StructureFingerprint:
        normalizedPre1
          .structureFingerprint,

      pre2StructureFingerprint:
        null,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'human_authorization',
    });
  }

  /*
   * ======================================================
   * PRE2 — SIEMPRE DESPUÉS DE AUTORIZACIÓN
   * ======================================================
   */
  let pre2:
    DiscordGuildSnapshot;

  try {
    pre2 =
      await options
        .snapshotProvider
        .capture();
  } catch (
    error
  ) {
    addCheck(
      checks,
      'pre2_capture',
      false,
      '',
      error instanceof Error
        ? error.message
        : String(
            error,
          ),
    );

    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        null,

      pre1StructureFingerprint:
        normalizedPre1
          .structureFingerprint,

      pre2StructureFingerprint:
        null,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'pre2_snapshot',
    });
  }

  let normalizedPre2;

  try {
    normalizedPre2 =
      normalizeDiscordStructureSnapshot(
        pre2,
      );
  } catch (
    error
  ) {
    addCheck(
      checks,
      'pre2_normalization',
      false,
      '',
      error instanceof Error
        ? error.message
        : String(
            error,
          ),
    );

    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        pre2.capturedAt,

      pre1StructureFingerprint:
        normalizedPre1
          .structureFingerprint,

      pre2StructureFingerprint:
        null,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'pre2_snapshot',
    });
  }

  const afterPre2Now =
    now();

  const pre2Fresh =
    snapshotIsFresh(
      pre2.capturedAt,
      afterPre2Now,
    );

  addCheck(
    checks,
    'pre2_snapshot_freshness',
    pre2Fresh,
    'PRE2 está dentro de la ventana máxima de 30 minutos.',
    'PRE2 está fuera de la ventana máxima de 30 minutos.',
  );

  const pre1Ms =
    dateMs(
      pre1.capturedAt,
    );

  const pre2Ms =
    dateMs(
      pre2.capturedAt,
    );

  const temporalOrderValid =
    pre1Ms !==
      null &&
    pre2Ms !==
      null &&
    pre2Ms >=
      pre1Ms;

  addCheck(
    checks,
    'pre2_temporal_order',
    temporalOrderValid,
    'PRE2 no es anterior a PRE1.',
    'PRE2 es temporalmente anterior a PRE1.',
  );

  const pre2GuildMatches =
    pre2.guild.id ===
      authorizedRequest.guildId &&
    normalizedPre2.guildId ===
      authorizedRequest.guildId;

  addCheck(
    checks,
    'pre2_guild_identity',
    pre2GuildMatches,
    'PRE2 pertenece al Guild autorizado.',
    'PRE2 pertenece a otro Guild.',
  );

  const pre2TargetAbsent =
    !targetExists(
      pre2,
      authorizedRequest
        .payload
        .name,
    );

  addCheck(
    checks,
    'pre2_target_absent',
    pre2TargetAbsent,
    'Target continúa ausente en PRE2.',
    'El target apareció antes de PRE2.',
  );

  /*
   * Cualquier drift estructural entre PRE1 y PRE2
   * bloquea. En este milestone no existe allowlist
   * de cambios concurrentes.
   */
  const noStructuralDrift =
    normalizedPre1
      .structureFingerprint ===
    normalizedPre2
      .structureFingerprint;

  addCheck(
    checks,
    'pre1_pre2_structural_drift',
    noStructuralDrift,
    'No existe drift estructural entre PRE1 y PRE2.',
    'Se detectó drift estructural entre PRE1 y PRE2.',
  );

  /*
   * La aprobación humana quedó ligada a este
   * request exacto, no solo a un operationId.
   */
  const requestUnchanged =
    options.request
      .requestFingerprint ===
        authorizedRequestFingerprint &&
    exactJson(
      options.request,
    ) ===
      authorizedRequestJson;

  addCheck(
    checks,
    'post_authorization_request_match',
    requestUnchanged,
    'Request posterior coincide exactamente con el autorizado.',
    'Request cambió después de la autorización.',
  );

  const planFingerprintUnchanged =
    options.plan
      .planFingerprint ===
        authorizedPlanFingerprint;

  addCheck(
    checks,
    'post_authorization_plan_match',
    planFingerprintUnchanged,
    'Role Phase Plan fingerprint permanece idéntico.',
    'Role Phase Plan fingerprint cambió después de autorización.',
  );

  const requestStillValid =
    verifyRolePhaseRealTransportRequest(
      options.plan,
      options.request,
      afterPre2Now,
    ).status ===
      'valid';

  addCheck(
    checks,
    'post_authorization_request_revalidation',
    requestStillValid,
    'Request volvió a validarse contra Plan + Blueprint.',
    'Request dejó de ser válido contra Plan + Blueprint.',
  );

  const challengeStillFresh =
    challengeStillValid(
      authorization
        .challengeExpiresAt,
      afterPre2Now,
    );

  addCheck(
    checks,
    'post_authorization_challenge_freshness',
    challengeStillFresh,
    'Challenge humano continúa vigente después de PRE2.',
    'Challenge humano expiró antes de completar PRE2.',
  );

  const authorizationBindingExact =
    authorization.guildId ===
      authorizationContext.guildId &&
    authorization.operationId ===
      authorizationContext.operationId &&
    authorization.blueprintId ===
      authorizationContext.blueprintId &&
    authorization.requestFingerprint ===
      authorizationContext.requestFingerprint &&
    authorization.rolePhasePlanFingerprint ===
      authorizationContext
        .rolePhasePlanFingerprint &&
    authorization.pre1CapturedAt ===
      authorizationContext
        .pre1CapturedAt &&
    authorization.pre1StructureFingerprint ===
      authorizationContext
        .pre1StructureFingerprint;

  addCheck(
    checks,
    'authorization_binding_exact',
    authorizationBindingExact,
    'Artifact humano coincide exactamente con el contexto PRE1 autorizado.',
    'Artifact humano no coincide con el contexto autorizado.',
  );

  const postGuardReady =
    pre2Fresh &&
    temporalOrderValid &&
    pre2GuildMatches &&
    pre2TargetAbsent &&
    noStructuralDrift &&
    requestUnchanged &&
    planFingerprintUnchanged &&
    requestStillValid &&
    challengeStillFresh &&
    authorizationBindingExact;

  if (
    !postGuardReady
  ) {
    return blockedResult({
      request:
        authorizedRequest,

      checks,

      authorization,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        pre2.capturedAt,

      pre1StructureFingerprint:
        normalizedPre1
          .structureFingerprint,

      pre2StructureFingerprint:
        normalizedPre2
          .structureFingerprint,

      humanAuthorizationAttempts:
        options.humanAuthorizer
          .getAttempts(),

      failureStage:
        'post_authorization_guard',
    });
  }

  /*
   * ======================================================
   * LOCAL AUTHORIZATION ARTIFACT ONLY
   * ======================================================
   *
   * Nada aquí llama transport.
   * Nada aquí llama Discord.
   */
  return {
    schemaVersion: 1,

    status:
      'authorized_local',

    authorized:
      true,

    checks,

    request:
      structuredClone(
        authorizedRequest,
      ),

    authorization:
      structuredClone(
        authorization,
      ),

    pre1CapturedAt:
      pre1.capturedAt,

    pre2CapturedAt:
      pre2.capturedAt,

    pre1StructureFingerprint:
      normalizedPre1
        .structureFingerprint,

    pre2StructureFingerprint:
      normalizedPre2
        .structureFingerprint,

    humanAuthorizationAttempts:
      options.humanAuthorizer
        .getAttempts(),

    transportCalls:
      0,

    mutationCalls:
      0,

    failureStage:
      null,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
}
