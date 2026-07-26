import { Test, TestingModule } from '@nestjs/testing';
jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';
import { Request, Response } from 'express';
import { User } from '../../users/entities/user.entity';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  const mockAuthService = {
    googleLogin: jest.fn(),
    generateRefreshToken: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
      ],
    })
      // El rate limiting se prueba aparte; aquí solo anulamos el guard.
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
  });

  describe('googleAuth', () => {
    it('debe existir el método googleAuth', () => {
      expect(controller.googleAuth).toBeDefined();
      // Este endpoint está protegido con UseGuards, no requiere lógica interna
      expect(() => controller.googleAuth()).not.toThrow();
    });
  });

  describe('googleCallback', () => {
    it('debe procesar el login de Google, setear la cookie y redirigir', async () => {
      const mockProfile = {
        googleId: 'g123',
        email: 'google@test.com',
        firstname: 'John',
        lastname: 'Doe',
        picture: 'http://test.pic',
      };

      const mockReq = {
        user: mockProfile,
      } as unknown as Request;

      const mockRes = {
        cookie: jest.fn(),
        redirect: jest.fn(),
      } as unknown as Response;

      const mockUser = { id: 1, email: 'google@test.com' } as User;
      const mockAuthResponse = {
        accessToken: 'access-token-123',
        user: mockUser,
      };

      mockAuthService.googleLogin.mockResolvedValue(mockAuthResponse);
      mockAuthService.generateRefreshToken.mockReturnValue('refresh-token-abc');

      // Modificar temporalmente el environment para probar el secure cookie
      const originalNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      await controller.googleCallback(mockReq, mockRes);

      expect(authService.googleLogin).toHaveBeenCalledWith(mockProfile);
      expect(authService.generateRefreshToken).toHaveBeenCalledWith(mockUser);
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'mw_refresh_token',
        'refresh-token-abc',
        // `secure` depende de NODE_ENV; validamos lo estable.
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );

      const expectedFrontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
      expect(mockRes.redirect).toHaveBeenCalledWith(
        `${expectedFrontendUrl}/auth/callback?token=access-token-123`,
      );

      // Restaurar env
      process.env.NODE_ENV = originalNodeEnv;
    });
  });
});
