import type {
  RolePhaseObservedRole,
  RolePhaseRoleGateway,
} from './rolePhaseRoleGatewayTypes.js';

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
  SingleUseRolePhaseTransportErrorCode,
  SingleUseRolePhaseTransportResult,
} from './rolePhaseSingleOperationTransportTypes.js';

export class SingleUseRolePhaseTransportError
extends Error {
  readonly code:
    SingleUseRolePhaseTransportErrorCode;

  constructor(
    code:
      SingleUseRolePhaseTransportErrorCode,

    message: string,
  ) {
    super(
      message,
    );

    this.name =
      'SingleUseRolePhaseTransportError';

    this.code =
      code;
  }
}

function observedRoleMatchesRequest(
  observed:
    RolePhaseObservedRole,

  request:
    RolePhaseRealTransportRequest,
): boolean {
  return (
    observed.id.trim()
      .length >
        0 &&
    observed.guildId ===
      request.guildId &&
    observed.name ===
      request.payload.name &&
    observed.managed ===
      false &&
    observed.permissions ===
      '0' &&
    observed.hoist ===
      request.payload.hoist &&
    observed.mentionable ===
      request.payload.mentionable
  );
}

/**
 * Transporte Role Phase de UNA sola operación.
 *
 * Esta clase deliberadamente NO conoce:
 * - discord.js;
 * - Guild;
 * - Client;
 * - login;
 * - token;
 * - process.env;
 * - HTTP;
 * - retries;
 * - rollback.
 *
 * La capacidad concreta se inyecta únicamente
 * mediante RolePhaseRoleGateway.
 */
export class SingleUseRolePhaseTransport {
  private consumed =
    false;

  private attempts =
    0;

  private mutationCalls =
    0;

  constructor(
    private readonly gateway:
      RolePhaseRoleGateway,

    private readonly plan:
      RolePhasePlan,
  ) {}

  async execute(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    SingleUseRolePhaseTransportResult
  > {
    this.attempts +=
      1;

    if (
      this.consumed
    ) {
      throw new SingleUseRolePhaseTransportError(
        'ROLE_PHASE_TRANSPORT_SINGLE_USE_CONSUMED',
        'El transporte Role Phase ya fue consumido.',
      );
    }

    /*
     * Single-use desde el PRIMER intento.
     *
     * Incluso un request inválido consume
     * esta instancia.
     */
    this.consumed =
      true;

    const verification =
      verifyRolePhaseRealTransportRequest(
        this.plan,
        request,
      );

    if (
      verification.status !==
        'valid' ||
      !verification.summary
        .valid
    ) {
      throw new SingleUseRolePhaseTransportError(
        'ROLE_PHASE_TRANSPORT_REQUEST_REJECTED',
        'Role Phase request inválido; no se invocará createRole.',
      );
    }

    if (
      this.gateway.guildId !==
        request.guildId
    ) {
      throw new SingleUseRolePhaseTransportError(
        'ROLE_PHASE_TRANSPORT_GUILD_MISMATCH',
        [
          'Gateway y request pertenecen a Guilds diferentes.',
          `Gateway=${this.gateway.guildId}.`,
          `Request=${request.guildId}.`,
        ].join(
          ' ',
        ),
      );
    }

    const canManageRoles =
      await this.gateway
        .canManageRoles();

    if (
      !canManageRoles
    ) {
      throw new SingleUseRolePhaseTransportError(
        'ROLE_PHASE_TRANSPORT_MANAGE_ROLES_REQUIRED',
        'La frontera action-time no confirmó ManageRoles seguro.',
      );
    }

    /*
     * Precondición de idempotencia:
     * nunca crear silenciosamente un segundo
     * rol con el mismo nombre.
     */
    const existing =
      await this.gateway
        .findRoleByName(
          request.payload.name,
        );

    if (
      existing
    ) {
      throw new SingleUseRolePhaseTransportError(
        'ROLE_PHASE_TRANSPORT_TARGET_EXISTS',
        [
          `El rol "${request.payload.name}" ya existe.`,
          `Role ID=${existing.id}.`,
          'No se creará un duplicado.',
        ].join(
          ' ',
        ),
      );
    }

    /*
     * Desde este punto una implementación concreta
     * del gateway PODRÍA alcanzar una mutación remota.
     *
     * Por eso mutationCalls aumenta ANTES de await.
     */
    this.mutationCalls +=
      1;

    let observed:
      RolePhaseObservedRole;

    try {
      observed =
        await this.gateway
          .createRole(
            request,
          );
    } catch (
      error
    ) {
      throw new SingleUseRolePhaseTransportError(
        'ROLE_PHASE_TRANSPORT_CREATE_FAILED',
        [
          'La llamada createRole falló.',
          'El resultado remoto podría ser ambiguo.',
          'Retry automático prohibido.',
          'Rollback automático prohibido.',
          error instanceof Error
            ? `Error=${error.message}`
            : `Error=${String(error)}`,
        ].join(
          ' ',
        ),
      );
    }

    /*
     * Una respuesta exitosa tampoco se acepta
     * a ciegas.
     */
    if (
      !observedRoleMatchesRequest(
        observed,
        request,
      )
    ) {
      throw new SingleUseRolePhaseTransportError(
        'ROLE_PHASE_TRANSPORT_POSTCONDITION_FAILED',
        [
          'El rol observado no coincide exactamente con el request Role Phase.',
          `Role ID=${observed.id || '(vacío)'}.`,
          'No se realizará rollback automático.',
          'No se realizará retry automático.',
        ].join(
          ' ',
        ),
      );
    }

    return {
      schemaVersion: 1,

      status:
        'applied',

      guildId:
        request.guildId,

      operationId:
        request.operationId,

      blueprintId:
        request.blueprintId,

      rolePhasePlanFingerprint:
        request
          .rolePhasePlanFingerprint,

      requestFingerprint:
        request.requestFingerprint,

      actualId:
        observed.id,

      payload:
        structuredClone(
          request.payload,
        ),

      observed:
        structuredClone(
          observed,
        ),

      attempts: 1,

      mutationCalls: 1,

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
    number {
    return this.mutationCalls;
  }
}
