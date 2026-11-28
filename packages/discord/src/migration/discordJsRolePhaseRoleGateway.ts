import {
  PermissionFlagsBits,
} from 'discord.js';

import type {
  Guild,
  Role,
} from 'discord.js';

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
  RolePhaseObservedRole,
  RolePhaseRoleGateway,
} from './rolePhaseRoleGatewayTypes.js';

export type DiscordJsRolePhaseRoleGatewayErrorCode =
  | 'ROLE_PHASE_GATEWAY_SINGLE_USE_CONSUMED'
  | 'ROLE_PHASE_GATEWAY_REQUEST_REJECTED'
  | 'ROLE_PHASE_GATEWAY_GUILD_MISMATCH'
  | 'ROLE_PHASE_GATEWAY_MANAGE_ROLES_REQUIRED'
  | 'ROLE_PHASE_GATEWAY_TARGET_EXISTS'
  | 'ROLE_PHASE_GATEWAY_CREATE_FAILED'
  | 'ROLE_PHASE_GATEWAY_POSTCONDITION_FAILED';

export class DiscordJsRolePhaseRoleGatewayError
extends Error {
  readonly code:
    DiscordJsRolePhaseRoleGatewayErrorCode;

  constructor(
    code:
      DiscordJsRolePhaseRoleGatewayErrorCode,

    message: string,
  ) {
    super(
      message,
    );

    this.name =
      'DiscordJsRolePhaseRoleGatewayError';

    this.code =
      code;
  }
}

function observeRole(
  role:
    Role,
): RolePhaseObservedRole {
  return {
    id:
      role.id,

    guildId:
      role.guild.id,

    name:
      role.name,

    managed:
      role.managed,

    hoist:
      role.hoist,

    mentionable:
      role.mentionable,

    permissions:
      role.permissions
        .bitfield
        .toString(),
  };
}

export function rolePhaseObservedRoleMatchesRequest(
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
 * Discord.js boundary para EXACTAMENTE una creación
 * Role Phase por instancia.
 *
 * IMPORTANTE:
 * - no crea Client;
 * - no hace login;
 * - no conoce token;
 * - no lee process.env;
 * - no tiene retry;
 * - no hace rollback;
 * - no elimina;
 * - no edita;
 * - no mueve roles;
 * - no crea canales/categorías;
 * - Guild se inyecta desde fuera.
 *
 * Una instancia queda consumida desde el primer
 * intento createRole(), incluso si falla antes de
 * alcanzar roles.create().
 */
export class DiscordJsRolePhaseRoleGateway
implements RolePhaseRoleGateway {
  readonly guildId:
    string;

  private createConsumed =
    false;

  private createAttempts =
    0;

  private mutationCalls =
    0;

  constructor(
    private readonly guild:
      Guild,

    private readonly plan:
      RolePhasePlan,
  ) {
    this.guildId =
      guild.id;
  }

  async canManageRoles():
    Promise<boolean> {
    const botMember =
      await this.guild
        .members
        .fetchMe();

    /*
     * Igual que el Canary:
     * ManageRoles explícito SÍ.
     * Administrator NO.
     *
     * checkAdmin=false evita que Administrator
     * sea interpretado como permiso implícito.
     */
    const administrator =
      botMember.permissions.has(
        PermissionFlagsBits
          .Administrator,
        false,
      );

    const manageRoles =
      botMember.permissions.has(
        PermissionFlagsBits
          .ManageRoles,
        false,
      );

    return (
      manageRoles &&
      !administrator
    );
  }

  async findRoleByName(
    name:
      string,
  ): Promise<
    RolePhaseObservedRole |
    null
  > {
    /*
     * Fetch remoto deliberado.
     *
     * La futura composición real no dependerá
     * solamente del cache local.
     */
    const roles =
      await this.guild
        .roles
        .fetch();

    const role =
      roles.find(
        candidate =>
          candidate.name ===
            name,
      );

    return role
      ? observeRole(
          role,
        )
      : null;
  }

  async createRole(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    RolePhaseObservedRole
  > {
    this.createAttempts +=
      1;

    if (
      this.createConsumed
    ) {
      throw new DiscordJsRolePhaseRoleGatewayError(
        'ROLE_PHASE_GATEWAY_SINGLE_USE_CONSUMED',
        'La instancia Discord.js Role Phase Gateway ya fue consumida.',
      );
    }

    /*
     * Single-use desde el PRIMER intento.
     */
    this.createConsumed =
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
      throw new DiscordJsRolePhaseRoleGatewayError(
        'ROLE_PHASE_GATEWAY_REQUEST_REJECTED',
        'Role Phase request inválido; no se llamará roles.create().',
      );
    }

    if (
      request.guildId !==
        this.guildId
    ) {
      throw new DiscordJsRolePhaseRoleGatewayError(
        'ROLE_PHASE_GATEWAY_GUILD_MISMATCH',
        [
          'El request pertenece a otro Guild.',
          `Request=${request.guildId}.`,
          `Gateway=${this.guildId}.`,
        ].join(
          ' ',
        ),
      );
    }

    const canManageRoles =
      await this.canManageRoles();

    if (
      !canManageRoles
    ) {
      throw new DiscordJsRolePhaseRoleGatewayError(
        'ROLE_PHASE_GATEWAY_MANAGE_ROLES_REQUIRED',
        'Compai requiere ManageRoles explícito y Administrator debe estar ausente.',
      );
    }

    const existing =
      await this.findRoleByName(
        request.payload.name,
      );

    if (
      existing
    ) {
      throw new DiscordJsRolePhaseRoleGatewayError(
        'ROLE_PHASE_GATEWAY_TARGET_EXISTS',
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
     * ÚNICA llamada potencialmente mutativa.
     *
     * permissions se fija a 0n y NO se reconstruye
     * desde un valor arbitrario externo.
     *
     * El resto del payload fue validado contra:
     * Role Phase Plan + Blueprint actual.
     */
    this.mutationCalls +=
      1;

    let role:
      Role;

    try {
      role =
        await this.guild
          .roles
          .create({
            name:
              request.payload
                .name,

            permissions:
              0n,

            hoist:
              request.payload
                .hoist,

            mentionable:
              request.payload
                .mentionable,

            reason:
              request.payload
                .reason,
          });
    } catch (
      error
    ) {
      throw new DiscordJsRolePhaseRoleGatewayError(
        'ROLE_PHASE_GATEWAY_CREATE_FAILED',
        [
          'roles.create() falló.',
          'El resultado remoto puede ser ambiguo.',
          'Retry automático prohibido.',
          error instanceof Error
            ? `Error=${error.message}`
            : `Error=${String(error)}`,
        ].join(
          ' ',
        ),
      );
    }

    const observed =
      observeRole(
        role,
      );

    if (
      !rolePhaseObservedRoleMatchesRequest(
        observed,
        request,
      )
    ) {
      throw new DiscordJsRolePhaseRoleGatewayError(
        'ROLE_PHASE_GATEWAY_POSTCONDITION_FAILED',
        [
          'El rol devuelto no satisface las postcondiciones Role Phase.',
          `Role ID=${observed.id || '(vacío)'}.`,
          'No habrá rollback automático.',
          'No habrá retry automático.',
        ].join(
          ' ',
        ),
      );
    }

    return observed;
  }

  isCreateConsumed():
    boolean {
    return this.createConsumed;
  }

  getCreateAttempts():
    number {
    return this.createAttempts;
  }

  getMutationCalls():
    number {
    return this.mutationCalls;
  }
}
