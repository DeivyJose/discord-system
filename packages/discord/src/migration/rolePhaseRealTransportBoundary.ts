import {
  createHash,
  timingSafeEqual,
} from 'node:crypto';

import {
  createDiscordBlueprintArtifact,
} from '../blueprint/artifact.js';

import {
  createRolePhasePlanFingerprint,
} from './rolePhasePlan.js';

import type {
  RolePhaseAutomaticPayload,
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  BuildDisabledRolePhaseTransportResult,
  RolePhaseRealRolePayload,
  RolePhaseRealTransportCheck,
  RolePhaseRealTransportRequest,
  RolePhaseRealTransportRequestVerification,
} from './rolePhaseRealTransportBoundaryTypes.js';

export const ROLE_PHASE_REAL_TRANSPORT_BUILD_ENABLED =
  false as const;

const FORBIDDEN_OPERATION_IDS =
  new Set([
    'create_role:role_owner',
    'create_role:role_administrator',
    'create_role:role_compai',
    'create_role:role_notify_news',
  ]);

export type RolePhaseRealTransportBoundaryErrorCode =
  | 'ROLE_PHASE_REAL_PLAN_INVALID'
  | 'ROLE_PHASE_REAL_OPERATION_NOT_AUTOMATIC'
  | 'ROLE_PHASE_REAL_PAYLOAD_INVALID';

export class RolePhaseRealTransportBoundaryError
extends Error {
  readonly code:
    RolePhaseRealTransportBoundaryErrorCode;

  constructor(
    code:
      RolePhaseRealTransportBoundaryErrorCode,

    message: string,
  ) {
    super(
      message,
    );

    this.name =
      'RolePhaseRealTransportBoundaryError';

    this.code =
      code;
  }
}

function canonicalize(
  value: unknown,
): unknown {
  if (
    Array.isArray(
      value,
    )
  ) {
    return value.map(
      canonicalize,
    );
  }

  if (
    typeof value ===
      'object' &&
    value !==
      null
  ) {
    const source =
      value as
        Record<string, unknown>;

    return Object.fromEntries(
      Object.keys(
        source,
      )
        .sort()
        .map(
          key => [
            key,
            canonicalize(
              source[key],
            ),
          ],
        ),
    );
  }

  return value;
}

function canonicalJson(
  value: unknown,
): string {
  return JSON.stringify(
    canonicalize(
      value,
    ),
  );
}

function sha256(
  value: unknown,
): string {
  return createHash(
    'sha256',
  )
    .update(
      canonicalJson(
        value,
      ),
      'utf8',
    )
    .digest(
      'hex',
    );
}

function safeHashEqual(
  left: string,
  right: string,
): boolean {
  if (
    !/^[0-9a-f]{64}$/.test(
      left,
    ) ||
    !/^[0-9a-f]{64}$/.test(
      right,
    )
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(
      left,
      'hex',
    ),
    Buffer.from(
      right,
      'hex',
    ),
  );
}

function addCheck(
  checks:
    RolePhaseRealTransportCheck[],

  id: string,

  ok: boolean,

  passDetails: string,

  blockDetails: string,
): void {
  checks.push({
    id,

    status:
      ok
        ? 'pass'
        : 'block',

    details:
      ok
        ? passDetails
        : blockDetails,
  });
}

function requestFingerprintPayload(
  request:
    Omit<
      RolePhaseRealTransportRequest,
      'requestFingerprint'
    >,
): unknown {
  /*
   * generatedAt es metadata de materialización.
   * No forma parte de la identidad semántica.
   */
  return {
    schemaVersion:
      request.schemaVersion,

    fingerprintVersion:
      request.fingerprintVersion,

    guildId:
      request.guildId,

    rolePhasePlanFingerprint:
      request.rolePhasePlanFingerprint,

    operationId:
      request.operationId,

    blueprintId:
      request.blueprintId,

    payload:
      request.payload,

    executionAllowed:
      request.executionAllowed,
  };
}

export function createRolePhaseRealTransportRequestFingerprint(
  request:
    Omit<
      RolePhaseRealTransportRequest,
      'requestFingerprint'
    >,
): string {
  return sha256(
    {
      kind:
        'role_phase_real_transport_request',

      fingerprintVersion:
        1,

      request:
        requestFingerprintPayload(
          request,
        ),
    },
  );
}

function planIsCurrent(
  plan:
    RolePhasePlan,
): boolean {
  const currentBlueprint =
    createDiscordBlueprintArtifact(
      new Date(0),
    );

  return (
    plan.schemaVersion ===
      1 &&
    plan.fingerprintVersion ===
      1 &&
    plan.summary.valid ===
      true &&
    plan.summary.totalCreateRoles ===
      23 &&
    plan.summary.automaticRoles ===
      22 &&
    plan.summary.manualRoles ===
      1 &&
    plan.summary.blockedRoles ===
      0 &&
    plan.summary.block ===
      0 &&
    plan.controls
      .continuationAllowed ===
        false &&
    plan.controls
      .executionAllowed ===
        false &&
    plan.source
      .blueprintFingerprint ===
        currentBlueprint
          .fingerprint &&
    safeHashEqual(
      plan.planFingerprint,
      createRolePhasePlanFingerprint(
        plan,
      ),
    )
  );
}

function findAutomaticPayload(
  plan:
    RolePhasePlan,

  operationId:
    string,
): RolePhaseAutomaticPayload {
  if (
    FORBIDDEN_OPERATION_IDS
      .has(
        operationId,
      )
  ) {
    throw new RolePhaseRealTransportBoundaryError(
      'ROLE_PHASE_REAL_OPERATION_NOT_AUTOMATIC',
      `La operación ${operationId} está prohibida en la frontera automática.`,
    );
  }

  const matches =
    plan.automatic.filter(
      payload =>
        payload.operationId ===
          operationId,
    );

  if (
    matches.length !==
      1
  ) {
    throw new RolePhaseRealTransportBoundaryError(
      'ROLE_PHASE_REAL_OPERATION_NOT_AUTOMATIC',
      `Se esperaba exactamente un payload automático para ${operationId}.`,
    );
  }

  const payload =
    matches[0];

  if (
    !payload
  ) {
    throw new RolePhaseRealTransportBoundaryError(
      'ROLE_PHASE_REAL_OPERATION_NOT_AUTOMATIC',
      `No existe payload para ${operationId}.`,
    );
  }

  return payload;
}

function blueprintRoleForPayload(
  payload:
    RolePhaseAutomaticPayload,
) {
  const currentBlueprint =
    createDiscordBlueprintArtifact(
      new Date(0),
    );

  const matches =
    currentBlueprint.roles
      .filter(
        role =>
          role.id ===
            payload.blueprintId,
      );

  if (
    matches.length !==
      1
  ) {
    throw new RolePhaseRealTransportBoundaryError(
      'ROLE_PHASE_REAL_PAYLOAD_INVALID',
      `Blueprint ${payload.blueprintId} no resuelve a exactamente un rol.`,
    );
  }

  const role =
    matches[0];

  if (
    !role
  ) {
    throw new RolePhaseRealTransportBoundaryError(
      'ROLE_PHASE_REAL_PAYLOAD_INVALID',
      `Blueprint ${payload.blueprintId} no existe.`,
    );
  }

  return role;
}

function payloadIsCurrentAndSafe(
  payload:
    RolePhaseAutomaticPayload,
): boolean {
  const role =
    blueprintRoleForPayload(
      payload,
    );

  return (
    payload.permissions ===
      '0' &&
    payload.name ===
      role.name &&
    payload.hoist ===
      role.hoist &&
    payload.mentionable ===
      role.mentionable &&
    role.systemManaged ===
      true &&
    payload.reason ===
      `The Clock controlled role phase: ${payload.operationId}`
  );
}

export function createRolePhaseRealTransportRequest(
  plan:
    RolePhasePlan,

  operationId:
    string,

  now =
    new Date(),
): RolePhaseRealTransportRequest {
  if (
    !planIsCurrent(
      plan,
    )
  ) {
    throw new RolePhaseRealTransportBoundaryError(
      'ROLE_PHASE_REAL_PLAN_INVALID',
      'Role Phase Plan no coincide con el Blueprint actual o su fingerprint.',
    );
  }

  const automatic =
    findAutomaticPayload(
      plan,
      operationId,
    );

  if (
    !payloadIsCurrentAndSafe(
      automatic,
    )
  ) {
    throw new RolePhaseRealTransportBoundaryError(
      'ROLE_PHASE_REAL_PAYLOAD_INVALID',
      `Payload ${operationId} no coincide con la política Role Phase v1.`,
    );
  }

  const payload:
    RolePhaseRealRolePayload = {
    name:
      automatic.name,

    permissions:
      '0',

    hoist:
      automatic.hoist,

    mentionable:
      automatic.mentionable,

    reason:
      automatic.reason,
  };

  const withoutFingerprint:
    Omit<
      RolePhaseRealTransportRequest,
      'requestFingerprint'
    > = {
    schemaVersion: 1,

    fingerprintVersion: 1,

    generatedAt:
      now.toISOString(),

    guildId:
      plan.guildId,

    rolePhasePlanFingerprint:
      plan.planFingerprint,

    operationId:
      automatic.operationId,

    blueprintId:
      automatic.blueprintId,

    payload,

    executionAllowed:
      false,
  };

  return {
    ...withoutFingerprint,

    requestFingerprint:
      createRolePhaseRealTransportRequestFingerprint(
        withoutFingerprint,
      ),
  };
}

export function verifyRolePhaseRealTransportRequest(
  plan:
    RolePhasePlan,

  request:
    RolePhaseRealTransportRequest,

  now =
    new Date(),
): RolePhaseRealTransportRequestVerification {
  const checks:
    RolePhaseRealTransportCheck[] =
    [];

  const planCurrent =
    planIsCurrent(
      plan,
    );

  addCheck(
    checks,
    'plan_current',
    planCurrent,
    'Role Phase Plan coincide con Blueprint y fingerprint actuales.',
    'Role Phase Plan no es válido para esta frontera.',
  );

  let expected:
    RolePhaseRealTransportRequest |
    null =
    null;

  if (
    planCurrent
  ) {
    try {
      expected =
        createRolePhaseRealTransportRequest(
          plan,
          request.operationId,
          new Date(
            request.generatedAt,
          ),
        );
    } catch {
      expected =
        null;
    }
  }

  addCheck(
    checks,
    'request_schema',
    request.schemaVersion ===
      1 &&
    request.fingerprintVersion ===
      1 &&
    request.executionAllowed ===
      false,
    'Request schema v1 y executionAllowed=false.',
    'Request schema o execution boundary inválido.',
  );

  addCheck(
    checks,
    'request_fingerprint',
    safeHashEqual(
      request.requestFingerprint,
      createRolePhaseRealTransportRequestFingerprint({
        schemaVersion:
          request.schemaVersion,

        fingerprintVersion:
          request.fingerprintVersion,

        generatedAt:
          request.generatedAt,

        guildId:
          request.guildId,

        rolePhasePlanFingerprint:
          request.rolePhasePlanFingerprint,

        operationId:
          request.operationId,

        blueprintId:
          request.blueprintId,

        payload:
          request.payload,

        executionAllowed:
          request.executionAllowed,
      }),
    ),
    'Request fingerprint íntegro.',
    'Request fingerprint inválido.',
  );

  const exact =
    expected !==
      null &&
    request.guildId ===
      expected.guildId &&
    request.rolePhasePlanFingerprint ===
      expected.rolePhasePlanFingerprint &&
    request.operationId ===
      expected.operationId &&
    request.blueprintId ===
      expected.blueprintId &&
    request.payload.name ===
      expected.payload.name &&
    request.payload.permissions ===
      '0' &&
    request.payload.hoist ===
      expected.payload.hoist &&
    request.payload.mentionable ===
      expected.payload.mentionable &&
    request.payload.reason ===
      expected.payload.reason &&
    !FORBIDDEN_OPERATION_IDS
      .has(
        request.operationId,
      );

  addCheck(
    checks,
    'exact_single_role_request',
    exact,
    'Request coincide exactamente con un payload automático Role Phase.',
    'Request no coincide con el payload autorizado.',
  );

  const block =
    checks.filter(
      check =>
        check.status ===
          'block',
    ).length;

  const pass =
    checks.length -
    block;

  return {
    schemaVersion: 1,

    verifiedAt:
      now.toISOString(),

    status:
      block ===
        0
        ? 'valid'
        : 'blocked',

    checks,

    summary: {
      pass,

      block,

      valid:
        block ===
          0,
    },

    executionAllowed:
      false,
  };
}

/*
 * ======================================================
 * BUILD-DISABLED TRANSPORT
 * ======================================================
 *
 * Esta clase NO conoce:
 * - discord.js
 * - Client
 * - Guild
 * - token
 * - gateway
 * - roles.create()
 *
 * Incluso un request 100% válido termina bloqueado.
 */
export class BuildDisabledRolePhaseRealTransport {
  private consumed =
    false;

  private attempts =
    0;

  private readonly mutationCalls =
    0 as const;

  execute(
    plan:
      RolePhasePlan,

    request:
      RolePhaseRealTransportRequest,

    now =
      new Date(),
  ): BuildDisabledRolePhaseTransportResult {
    this.attempts +=
      1;

    if (
      this.consumed
    ) {
      return {
        schemaVersion: 1,

        generatedAt:
          now.toISOString(),

        status:
          'blocked',

        blockReason:
          'transport_consumed',

        buildEnabled:
          false,

        transportConsumed:
          true,

        attempts:
          this.attempts,

        mutationCalls:
          0,

        requestVerification:
          null,

        executionAllowed:
          false,
      };
    }

    /*
     * Single-use desde el PRIMER intento.
     */
    this.consumed =
      true;

    const verification =
      verifyRolePhaseRealTransportRequest(
        plan,
        request,
        now,
      );

    if (
      verification.status !==
        'valid' ||
      !verification.summary
        .valid
    ) {
      return {
        schemaVersion: 1,

        generatedAt:
          now.toISOString(),

        status:
          'blocked',

        blockReason:
          'request_invalid',

        buildEnabled:
          false,

        transportConsumed:
          true,

        attempts:
          this.attempts,

        mutationCalls:
          0,

        requestVerification:
          verification,

        executionAllowed:
          false,
      };
    }

    /*
     * DELIBERADAMENTE INCONDICIONAL.
     *
     * No hay rama habilitada, gateway ni callback
     * al que se pueda llegar desde este build.
     */
    return {
      schemaVersion: 1,

      generatedAt:
        now.toISOString(),

      status:
        'blocked',

      blockReason:
        'build_disabled',

      buildEnabled:
        ROLE_PHASE_REAL_TRANSPORT_BUILD_ENABLED,

      transportConsumed:
        true,

      attempts:
        this.attempts,

      mutationCalls:
        0,

      requestVerification:
        verification,

      executionAllowed:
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

  getMutationCalls():
    0 {
    return this.mutationCalls;
  }
}
