import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException, ConflictException } from '@nestjs/common';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));

import { AuthService, GoogleProfile } from '../auth.service';
import { UsersService } from '../../users/services/users.service';
import { User } from '../../users/entities/user.entity';
import config from '../../config';

// Mock Config
const mockConfig = {
  jwt: {
    secret: 'test-secret',
    refreshSecret: 'test-refresh-secret',
    accessExpiration: '15m',
    refreshExpiration: '7d',
  },
};

// Mock Repos & Services
const mockUserRepo = {
  create: jest.fn((dto) => ({ ...dto, id: 1, uuid: 'user-uuid' })),
  save: jest.fn((user) => Promise.resolve(user)),
  findOne: jest.fn(),
};

const mockUsersService = {
  findByEmail: jest.fn(),
  findOne: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn(() => 'jwt-token-string'),
  verify: jest.fn(),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: config.KEY, useValue: mockConfig },
        { provide: JwtService, useValue: mockJwtService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    const registerInput = {
      firstname: 'John',
      lastname: 'Doe',
      email: 'john@example.com',
      password: 'password123',
      phone: '12345678',
    };

    it('debe registrar un usuario exitosamente', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      jest.spyOn(bcrypt, 'hash').mockImplementation(() => Promise.resolve('hashed-password'));

      const result = await service.register(registerInput);

      expect(mockUsersService.findByEmail).toHaveBeenCalledWith(registerInput.email);
      expect(bcrypt.hash).toHaveBeenCalledWith(registerInput.password, 12);
      expect(mockUserRepo.create).toHaveBeenCalledWith({
        firstname: registerInput.firstname,
        lastname: registerInput.lastname,
        email: registerInput.email,
        password: 'hashed-password',
        phone: registerInput.phone,
        authProvider: 'local',
      });
      expect(mockUserRepo.save).toHaveBeenCalled();
      expect(result).toHaveProperty('accessToken');
      expect(result.user.email).toBe(registerInput.email);
    });

    it('debe lanzar una excepción de conflicto si el email ya existe', async () => {
      mockUsersService.findByEmail.mockResolvedValue({ id: 1, email: 'john@example.com' });

      await expect(service.register(registerInput)).rejects.toThrow(ConflictException);
      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    const loginInput = {
      email: 'john@example.com',
      password: 'password123',
    };

    it('debe iniciar sesión exitosamente con credenciales válidas', async () => {
      const user = {
        id: 1,
        email: 'john@example.com',
        password: 'hashed-password',
        uuid: 'user-uuid',
      } as User;

      mockUsersService.findByEmail.mockResolvedValue(user);
      jest.spyOn(bcrypt, 'compare').mockImplementation(() => Promise.resolve(true));

      const result = await service.login(loginInput);

      expect(mockUsersService.findByEmail).toHaveBeenCalledWith(loginInput.email);
      expect(bcrypt.compare).toHaveBeenCalledWith(loginInput.password, 'hashed-password');
      expect(result).toHaveProperty('accessToken');
      expect(result.user).toEqual(user);
    });

    it('debe lanzar UnauthorizedException si el usuario no existe', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);

      await expect(service.login(loginInput)).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException si la cuenta no tiene contraseña (registrado con Google)', async () => {
      const user = {
        id: 1,
        email: 'john@example.com',
        password: null,
      } as User;

      mockUsersService.findByEmail.mockResolvedValue(user);

      await expect(service.login(loginInput)).rejects.toThrow(
        new UnauthorizedException('Esta cuenta fue registrada con Google. Usa el inicio de sesión con Google.'),
      );
    });

    it('debe lanzar UnauthorizedException si la contraseña es incorrecta', async () => {
      const user = {
        id: 1,
        email: 'john@example.com',
        password: 'hashed-password',
      } as User;

      mockUsersService.findByEmail.mockResolvedValue(user);
      jest.spyOn(bcrypt, 'compare').mockImplementation(() => Promise.resolve(false));

      await expect(service.login(loginInput)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('googleLogin', () => {
    const googleProfile: GoogleProfile = {
      googleId: 'google-id-123',
      email: 'google@example.com',
      firstname: 'Google',
      lastname: 'User',
      picture: 'http://picture.url',
    };

    it('debe crear un nuevo usuario si no existe uno con ese googleId o email', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      const result = await service.googleLogin(googleProfile);

      expect(mockUserRepo.findOne).toHaveBeenCalled();
      expect(mockUserRepo.create).toHaveBeenCalledWith({
        email: googleProfile.email,
        firstname: googleProfile.firstname,
        lastname: googleProfile.lastname,
        googleId: googleProfile.googleId,
        authProvider: 'google',
        pictureProfile: googleProfile.picture,
        isVerified: true,
        password: null,
        phone: null,
      });
      expect(mockUserRepo.save).toHaveBeenCalled();
      expect(result).toHaveProperty('accessToken');
    });

    it('debe retornar el usuario existente si ya coincide con el googleId', async () => {
      const existingUser = {
        id: 2,
        email: 'google@example.com',
        googleId: 'google-id-123',
      } as User;

      mockUserRepo.findOne.mockResolvedValue(existingUser);

      const result = await service.googleLogin(googleProfile);

      expect(mockUserRepo.create).not.toHaveBeenCalled();
      expect(result.user).toEqual(existingUser);
    });

    it('debe vincular la cuenta de Google a un usuario local existente con el mismo email', async () => {
      const localUser = {
        id: 3,
        email: 'google@example.com',
        googleId: null,
        pictureProfile: null,
      } as User;

      mockUserRepo.findOne.mockResolvedValue(localUser);

      await service.googleLogin(googleProfile);

      expect(localUser.googleId).toBe(googleProfile.googleId);
      expect(localUser.pictureProfile).toBe(googleProfile.picture);
      expect(mockUserRepo.save).toHaveBeenCalledWith(localUser);
    });
  });

  describe('refreshTokens', () => {
    it('debe generar un nuevo accessToken si el refreshToken es válido', async () => {
      const payload = { sub: 1 };
      const user = { id: 1, email: 'john@example.com', uuid: 'user-uuid' } as User;

      mockJwtService.verify.mockReturnValue(payload);
      mockUserRepo.findOne.mockResolvedValue(user);

      const result = await service.refreshTokens('valid-refresh-token');

      expect(mockJwtService.verify).toHaveBeenCalledWith('valid-refresh-token', {
        secret: mockConfig.jwt.refreshSecret,
      });
      expect(mockUserRepo.findOne).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(result).toHaveProperty('accessToken');
      expect(result.user).toEqual(user);
    });

    it('debe lanzar UnauthorizedException si el usuario no existe', async () => {
      mockJwtService.verify.mockReturnValue({ sub: 99 });
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(service.refreshTokens('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Refresh token inválido o expirado'),
      );
    });

    it('debe lanzar UnauthorizedException si la verificación del token falla', async () => {
      mockJwtService.verify.mockImplementation(() => {
        throw new Error('Verification failed');
      });

      await expect(service.refreshTokens('invalid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Refresh token inválido o expirado'),
      );
    });
  });

  describe('generateAccessToken / generateRefreshToken', () => {
    it('debe generar tokens usando el jwtService con los parámetros correctos', () => {
      const user = { id: 1, uuid: 'user-uuid', email: 'test@example.com' } as User;

      const access = service.generateAccessToken(user);
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: 1, uuid: 'user-uuid', email: 'test@example.com' },
        { secret: 'test-secret', expiresIn: '15m' },
      );
      expect(access).toBe('jwt-token-string');

      const refresh = service.generateRefreshToken(user);
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: 1, uuid: 'user-uuid' },
        { secret: 'test-refresh-secret', expiresIn: '7d' },
      );
      expect(refresh).toBe('jwt-token-string');
    });
  });
});
