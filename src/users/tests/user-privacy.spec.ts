import { canSeePrivateUserData, markAsSelfView } from '../privacy/user-privacy';
import { UserRole } from '../../utils/enums';

describe('user-privacy', () => {
  const target = { uuid: 'target-uuid' };

  it('el propio usuario y el admin ven los datos privados', () => {
    expect(
      canSeePrivateUserData(target, {
        uuid: 'target-uuid',
        role: UserRole.CLIENT,
      }),
    ).toBe(true);
    expect(
      canSeePrivateUserData(target, { uuid: 'admin', role: UserRole.ADMIN }),
    ).toBe(true);
  });

  it('otro usuario o un visitante sin sesión no los ven', () => {
    expect(
      canSeePrivateUserData(target, {
        uuid: 'otro',
        role: UserRole.PROFESSIONAL,
      }),
    ).toBe(false);
    expect(canSeePrivateUserData(target, null)).toBe(false);
  });

  it('un usuario marcado como vista propia (login/registro) los ve aunque no haya sesión', () => {
    expect(canSeePrivateUserData(markAsSelfView({ uuid: 'nuevo' }), null)).toBe(
      true,
    );
  });
});
