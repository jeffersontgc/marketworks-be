import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import * as bcrypt from 'bcrypt';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));

import { AuthService, GoogleProfile } from '../auth.service';
import { UsersService } from '../../users/services/users.service';
import { User } from '../../users/entities/user.entity';
import { Role } from '../../roles/entities/role.entity';
import { UserAddress } from '../../users/entities/user-address.entity';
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
  updateMyProfile: jest.fn().mockResolvedValue({ status: 'ok' }),
};

const mockJwtService = {
  sign: jest.fn(() => 'jwt-token-string'),
  verify: jest.fn(),
};

const mockRoleRepo = {
  findOne: jest.fn(),
};

const mockAddressRepo = {
  create: jest.fn((dto) => dto),
  save: jest.fn().mockResolvedValue(undefined),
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
        { provide: getRepositoryToken(Role), useValue: mockRoleRepo },
        { provide: getRepositoryToken(UserAddress), useValue: mockAddressRepo },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  // Registro por rol: ciudad + municipio + ubicación son obligatorios.
  const registerInput = {
    firstname: 'John',
    lastname: 'Doe',
    email: 'john@example.com',
    password: 'password123',
    phone: '12345678',
    cityUuid: 'city-uuid',
    municipalityUuid: 'muni-uuid',
    location: { latitude: 12.13, longitude: -86.25 },
  };

  describe('registerClient', () => {
    it('debe registrar al cliente con rol CLIENT, perfil de ubicación y dirección default', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      mockRoleRepo.findOne.mockResolvedValue({ id: 1, value: 'CLIENT' });
      jest
        .spyOn(bcrypt, 'hash')
        .mockImplementation(() => Promise.resolve('hashed-password'));

      const result = await service.registerClient(registerInput);

      expect(mockUsersService.findByEmail).toHaveBeenCalledWith(registerInput.email);
      expect(bcrypt.hash).toHaveBeenCalledWith(registerInput.password, 12);
      expect(mockUserRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: registerInput.email,
          password: 'hashed-password',
          authProvider: 'local',
          role: { id: 1, value: 'CLIENT' },
        }),
      );
      // Ciudad + municipio + ubicación quedan en el perfil.
      expect(mockUsersService.updateMyProfile).toHaveBeenCalledWith(
        'user-uuid',
        expect.objectContaining({
          cityUuid: 'city-uuid',
          municipalityUuid: 'muni-uuid',
          location: registerInput.location,
        }),
      );
      // Arranca con su ubicación como dirección default.
      expect(mockAddressRepo.save).toHaveBeenCalled();
      expect(mockAddressRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: registerInput.location.latitude,
          longitude: registerInput.location.longitude,
          isDefault: true,
        }),
      );
      expect(result).toHaveProperty('accessToken');
      expect(result.user.email).toBe(registerInput.email);
    });

    it('debe lanzar GraphQLError CONFLICT si el email ya existe', async () => {
      mockUsersService.findByEmail.mockResolvedValue({
        id: 1,
        email: 'john@example.com',
      });

      await expect(service.registerClient(registerInput)).rejects.toThrow(
        GraphQLError,
      );
      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('registerProfessional', () => {
    it('debe registrar al profesional con rol PROFESSIONAL, lat/lng en el perfil y oficio', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      mockRoleRepo.findOne.mockResolvedValue({ id: 2, value: 'PROFESSIONAL' });
      jest
        .spyOn(bcrypt, 'hash')
        .mockImplementation(() => Promise.resolve('hashed-password'));

      const input = { ...registerInput, workTypeUuid: 'work-uuid' };
      const result = await service.registerProfessional(input);

      // El profesional guarda su ubicación precisa directamente en su perfil.
      expect(mockUserRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: input.location.latitude,
          longitude: input.location.longitude,
          role: { id: 2, value: 'PROFESSIONAL' },
        }),
      );
      expect(mockUsersService.updateMyProfile).toHaveBeenCalledWith(
        'user-uuid',
        expect.objectContaining({
          cityUuid: 'city-uuid',
          municipalityUuid: 'muni-uuid',
          workTypeUuid: 'work-uuid',
        }),
      );
      expect(result).toHaveProperty('accessToken');
    });

    it('debe lanzar GraphQLError CONFLICT si el email ya existe', async () => {
      mockUsersService.findByEmail.mockResolvedValue({
        id: 1,
        email: 'john@example.com',
      });

      await expect(service.registerProfessional(registerInput)).rejects.toThrow(
        GraphQLError,
      );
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
        role: { value: 'CLIENT' },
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
        new UnauthorizedException('Esta cuenta fue registrada con Google.'),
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
      mockRoleRepo.findOne.mockResolvedValue({ id: 1, value: 'CLIENT' });

      const result = await service.googleLogin(googleProfile);

      expect(mockUserRepo.findOne).toHaveBeenCalled();
      expect(mockUserRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: googleProfile.email,
          googleId: googleProfile.googleId,
          authProvider: 'google',
          role: { id: 1, value: 'CLIENT' },
        }),
      );
      expect(mockUserRepo.save).toHaveBeenCalled();
      expect(result).toHaveProperty('accessToken');
    });

    it('debe retornar el usuario existente si ya coincide con el googleId', async () => {
      const existingUser = {
        id: 2,
        email: 'google@example.com',
        googleId: 'google-id-123',
        role: { value: 'CLIENT' },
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
        role: { value: 'CLIENT' },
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
      const payload = { sub: 'user-uuid' };
      const user = {
        id: 1,
        email: 'john@example.com',
        uuid: 'user-uuid',
        role: { value: 'CLIENT' },
      } as User;

      mockJwtService.verify.mockReturnValue(payload);
      mockUserRepo.findOne.mockResolvedValue(user);

      const result = await service.refreshTokens('valid-refresh-token');

      expect(mockJwtService.verify).toHaveBeenCalledWith('valid-refresh-token', {
        secret: mockConfig.jwt.refreshSecret,
      });
      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: 'user-uuid' },
        relations: { role: true, city: true, municipality: true },
      });
      expect(result).toHaveProperty('accessToken');
      expect(result.user).toEqual(user);
    });

    it('debe lanzar UnauthorizedException si el usuario no existe', async () => {
      mockJwtService.verify.mockReturnValue({ sub: 'missing-uuid' });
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
      const user = {
        id: 1,
        uuid: 'user-uuid',
        email: 'test@example.com',
        role: { value: 'CLIENT' },
      } as User;

      const access = service.generateAccessToken(user);
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: 'user-uuid', email: 'test@example.com', role: 'CLIENT' },
        { secret: 'test-secret', expiresIn: '15m' },
      );
      expect(access).toBe('jwt-token-string');

      const refresh = service.generateRefreshToken(user);
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: 'user-uuid' },
        { secret: 'test-refresh-secret', expiresIn: '7d' },
      );
      expect(refresh).toBe('jwt-token-string');
    });
  });
});
