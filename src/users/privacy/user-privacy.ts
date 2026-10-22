import { UserRole } from '../../utils/enums';

/** Quien mira (del JWT). Nulo si la operación no exige sesión. */
export interface UserViewer {
  uuid: string;
  role: UserRole | null;
}

/**
 * Marca un `User` como "vista propia" cuando se devuelve al mismo usuario sin
 * que la request tenga token todavía (login, registro, refresh): ahí `req.user`
 * no existe, pero el usuario devuelto es quien se acaba de autenticar.
 */
const SELF_VIEW = Symbol('selfView');

export const markAsSelfView = <T extends object>(user: T): T => {
  Object.defineProperty(user, SELF_VIEW, { value: true, enumerable: false });
  return user;
};

const isMarkedSelfView = (user: object): boolean =>
  (user as Record<symbol, unknown>)[SELF_VIEW] === true;

/**
 * Datos privados (email, coordenadas, baneo, no leídos, suscripción): solo el
 * propio usuario o un admin.
 */
export const canSeePrivateUserData = (
  target: { uuid: string },
  viewer?: UserViewer | null,
): boolean =>
  isMarkedSelfView(target) ||
  (!!viewer && (viewer.role === UserRole.ADMIN || viewer.uuid === target.uuid));
