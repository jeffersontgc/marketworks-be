import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AdminSecurityAuditListener } from '../listeners/admin-security-audit.listener';
import { AnalyticsAdminSecurityAudit } from '../entities/analytics-admin-security-audit.entity';
import { UserReport } from '../../bookings/entities/user-report.entity';
import { User } from '../../users/entities/user.entity';
import { BanStatus, ReportReason, ReportStatus } from '../../../utils/enums';

const mockAuditRepo = {
  findOne: jest.fn(),
  create: jest.fn((dto) => dto),
  save: jest.fn(),
};
const mockReportRepo = {
  count: jest.fn(),
  findOne: jest.fn(),
};
const mockUserRepo = { findOne: jest.fn() };

const baseUser: Partial<User> = {
  id: 1,
  uuid: 'user-uuid-1',
  firstname: 'Juan',
  lastname: 'Pérez',
  email: 'juan@test.com',
  banType: null,
  banUntil: null,
  banReason: null,
};

describe('AdminSecurityAuditListener → analytics_admin_security_audit', () => {
  let listener: AdminSecurityAuditListener;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminSecurityAuditListener,
        {
          provide: getRepositoryToken(AnalyticsAdminSecurityAudit),
          useValue: mockAuditRepo,
        },
        { provide: getRepositoryToken(UserReport), useValue: mockReportRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
      ],
    }).compile();

    listener = module.get<AdminSecurityAuditListener>(
      AdminSecurityAuditListener,
    );
  });

  describe('handleReportCreated (report.created)', () => {
    it('crea una fila nueva de auditoría cuando no existía', async () => {
      mockUserRepo.findOne.mockResolvedValue(baseUser);
      mockReportRepo.count.mockResolvedValue(1);
      mockReportRepo.findOne.mockResolvedValue({
        reason: ReportReason.SCAM,
        status: ReportStatus.PENDING,
        createdAt: new Date('2025-01-01'),
      });
      mockAuditRepo.findOne.mockResolvedValue(null);

      await listener.handleReportCreated({
        reportedUuid: 'user-uuid-1',
        reason: ReportReason.SCAM,
        status: ReportStatus.PENDING,
      });

      expect(mockAuditRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1,
          userFullName: 'Juan Pérez',
          userEmail: 'juan@test.com',
          accumulatedReports: 1,
          lastReportReason: ReportReason.SCAM,
          lastReportStatus: ReportStatus.PENDING,
          currentBanStatus: null,
        }),
      );
      expect(mockAuditRepo.save).toHaveBeenCalledTimes(1);
    });

    it('actualiza fila existente acumulando reportes', async () => {
      const existingRow = {
        userFullName: 'Juan Pérez',
        accumulatedReports: 2,
      } as any;

      mockUserRepo.findOne.mockResolvedValue(baseUser);
      mockReportRepo.count.mockResolvedValue(3);
      mockReportRepo.findOne.mockResolvedValue({
        reason: ReportReason.BAD_BEHAVIOR,
        status: ReportStatus.INVESTIGATING,
        createdAt: new Date(),
      });
      mockAuditRepo.findOne.mockResolvedValue(existingRow);

      await listener.handleReportCreated({
        reportedUuid: 'user-uuid-1',
        reason: ReportReason.BAD_BEHAVIOR,
        status: ReportStatus.INVESTIGATING,
      });

      expect(existingRow.accumulatedReports).toBe(3);
      expect(existingRow.lastReportReason).toBe(ReportReason.BAD_BEHAVIOR);
      expect(mockAuditRepo.save).toHaveBeenCalledWith(existingRow);
    });

    it('NO hace nada si el usuario reportado no existe', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await listener.handleReportCreated({
        reportedUuid: 'ghost',
        reason: ReportReason.SCAM,
        status: ReportStatus.PENDING,
      });

      expect(mockAuditRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('handleBanChanged (user.banned / user.unbanned)', () => {
    it('actualiza el currentBanStatus cuando un usuario es baneado', async () => {
      const bannedUser = { ...baseUser, banType: BanStatus.PERMANENT };
      const existingRow = { currentBanStatus: null } as any;

      mockUserRepo.findOne.mockResolvedValue(bannedUser);
      mockReportRepo.count.mockResolvedValue(2);
      mockReportRepo.findOne.mockResolvedValue(null);
      mockAuditRepo.findOne.mockResolvedValue(existingRow);

      await listener.handleBanChanged({ userUuid: 'user-uuid-1' });

      expect(existingRow.currentBanStatus).toBe(BanStatus.PERMANENT);
      expect(mockAuditRepo.save).toHaveBeenCalledWith(existingRow);
    });

    it('refleja ACTIVE en currentBanStatus cuando un usuario es desbaneado', async () => {
      const unbannedUser = { ...baseUser, banType: BanStatus.ACTIVE };
      const existingRow = { currentBanStatus: BanStatus.PERMANENT } as any;

      mockUserRepo.findOne.mockResolvedValue(unbannedUser);
      mockReportRepo.count.mockResolvedValue(2);
      mockReportRepo.findOne.mockResolvedValue(null);
      mockAuditRepo.findOne.mockResolvedValue(existingRow);

      await listener.handleBanChanged({ userUuid: 'user-uuid-1' });

      expect(existingRow.currentBanStatus).toBe(BanStatus.ACTIVE);
    });

    it('crea fila nueva si no existía registro de auditoría al banear', async () => {
      const bannedUser = { ...baseUser, banType: BanStatus.TEMPORARY };
      mockUserRepo.findOne.mockResolvedValue(bannedUser);
      mockReportRepo.count.mockResolvedValue(0);
      mockReportRepo.findOne.mockResolvedValue(null);
      mockAuditRepo.findOne.mockResolvedValue(null);

      await listener.handleBanChanged({ userUuid: 'user-uuid-1' });

      expect(mockAuditRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ currentBanStatus: BanStatus.TEMPORARY }),
      );
    });
  });
});
