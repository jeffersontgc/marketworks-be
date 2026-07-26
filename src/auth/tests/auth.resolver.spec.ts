import { Test, TestingModule } from '@nestjs/testing';
jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));
import { AuthResolver } from '../auth.resolver';
import { AuthService } from '../auth.service';
import { GqlThrottlerGuard } from '../guards/gql-throttler.guard';
import { RegisterInput } from '../dto/register.input';
import { LoginInput } from '../dto/login.input';
import { Response, Request } from 'express';
import { User } from '../../users/entities/user.entity';

describe('AuthResolver', () => {
  let resolver: AuthResolver;
  let authService: AuthService;

  const mockUser = { id: 1, uuid: 'user-uuid', email: 'test@example.com' } as User;
  const mockAuthResponse = {
    accessToken: 'access-token-123',
    user: mockUser,
  };

  const mockAuthService = {
    registerClient: jest.fn(),
    registerProfessional: jest.fn(),
    login: jest.fn(),
    logout: jest.fn(),
    refreshTokens: jest.fn(),
    generateRefreshToken: jest.fn(),
    usersService: {
      findOne: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthResolver,
        { provide: AuthService, useValue: mockAuthService },
      ],
    })
      // El rate limiting se prueba aparte; aquí solo anulamos el guard.
      .overrideGuard(GqlThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<AuthResolver>(AuthResolver);
    authService = module.get<AuthService>(AuthService);
  });

  // Registro: ciudad + municipio + ubicación son obligatorios en el input.
  const registerInput: RegisterInput = {
    firstname: 'John',
    lastname: 'Doe',
    email: 'john@example.com',
    password: 'password123',
    cityUuid: 'city-uuid',
    municipalityUuid: 'muni-uuid',
    location: { latitude: 12.13, longitude: -86.25 },
  } as RegisterInput;

  describe('registerClient', () => {
    it('debe registrar al cliente y setear la cookie de refresh', async () => {
      const mockRes = { cookie: jest.fn() } as unknown as Response;

      mockAuthService.registerClient.mockResolvedValue(mockAuthResponse);
      mockAuthService.generateRefreshToken.mockReturnValue('refresh-token-abc');

      const result = await resolver.registerClient(registerInput, { res: mockRes });

      expect(authService.registerClient).toHaveBeenCalledWith(registerInput);
      expect(authService.generateRefreshToken).toHaveBeenCalledWith(mockUser);
      expect(mockRes.cookie).toHaveBeenCalledWith('mw_refresh_token', 'refresh-token-abc', expect.any(Object));
      expect(result).toEqual(mockAuthResponse);
    });
  });

  describe('registerProfessional', () => {
    it('debe registrar al profesional y setear la cookie de refresh', async () => {
      const mockRes = { cookie: jest.fn() } as unknown as Response;

      mockAuthService.registerProfessional.mockResolvedValue(mockAuthResponse);
      mockAuthService.generateRefreshToken.mockReturnValue('refresh-token-abc');

      const result = await resolver.registerProfessional(registerInput, {
        res: mockRes,
      });

      expect(authService.registerProfessional).toHaveBeenCalledWith(registerInput);
      expect(mockRes.cookie).toHaveBeenCalledWith('mw_refresh_token', 'refresh-token-abc', expect.any(Object));
      expect(result).toEqual(mockAuthResponse);
    });
  });

  describe('login', () => {
    it('debe loguear y retornar la respuesta de autenticación con la cookie seteada', async () => {
      const input: LoginInput = {
        email: 'john@example.com',
        password: 'password123',
      };
      const mockRes = { cookie: jest.fn() } as unknown as Response;

      mockAuthService.login.mockResolvedValue(mockAuthResponse);
      mockAuthService.generateRefreshToken.mockReturnValue('refresh-token-abc');

      const result = await resolver.login(input, { res: mockRes });

      expect(authService.login).toHaveBeenCalledWith(input);
      expect(mockRes.cookie).toHaveBeenCalledWith('mw_refresh_token', 'refresh-token-abc', expect.any(Object));
      expect(result).toEqual(mockAuthResponse);
    });
  });

  describe('refreshToken', () => {
    it('debe refrescar tokens usando la cookie y setear la nueva', async () => {
      const mockReq = {
        cookies: {
          mw_refresh_token: 'old-refresh-token',
        },
      } as unknown as Request;
      const mockRes = { cookie: jest.fn() } as unknown as Response;

      mockAuthService.refreshTokens.mockResolvedValue(mockAuthResponse);
      mockAuthService.generateRefreshToken.mockReturnValue('new-refresh-token');

      const result = await resolver.refreshToken({ req: mockReq, res: mockRes });

      expect(authService.refreshTokens).toHaveBeenCalledWith('old-refresh-token');
      expect(mockRes.cookie).toHaveBeenCalledWith('mw_refresh_token', 'new-refresh-token', expect.any(Object));
      expect(result).toEqual(mockAuthResponse);
    });

    it('debe lanzar un error si no se encuentra la cookie del refresh token', async () => {
      const mockReq = { cookies: {} } as unknown as Request;
      const mockRes = {} as unknown as Response;

      await expect(resolver.refreshToken({ req: mockReq, res: mockRes })).rejects.toThrow(
        'No se encontró el refresh token',
      );
      expect(authService.refreshTokens).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('debe delegar en authService.logout y retornar su resultado', async () => {
      const mockRes = { clearCookie: jest.fn() } as unknown as Response;
      const ok = { status: 'ok', message: 'Sesión cerrada correctamente' };
      mockAuthService.logout.mockReturnValue(ok);

      const result = await resolver.logout({ res: mockRes });

      expect(authService.logout).toHaveBeenCalledWith(mockRes);
      expect(result).toEqual(ok);
    });
  });

  describe('me', () => {
    it('debe buscar y retornar la información del usuario logueado', async () => {
      const payload = { sub: 1, uuid: 'user-uuid', email: 'test@example.com' };
      mockAuthService.usersService.findOne.mockResolvedValue(mockUser);

      const result = await resolver.me(payload as any);

      expect(authService.usersService.findOne).toHaveBeenCalledWith('user-uuid');
      expect(result).toEqual(mockUser);
    });
  });
});
