import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

export interface RolePhaseObservedRole {
  id: string;

  guildId: string;

  name: string;

  managed: boolean;

  hoist: boolean;

  mentionable: boolean;

  permissions: string;
}

export interface RolePhaseRoleGateway {
  readonly guildId: string;

  canManageRoles():
    Promise<boolean>;

  findRoleByName(
    name: string,
  ): Promise<
    RolePhaseObservedRole |
    null
  >;

  createRole(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    RolePhaseObservedRole
  >;
}
