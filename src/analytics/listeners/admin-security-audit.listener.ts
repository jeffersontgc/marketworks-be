import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AnalyticsAdminSecurityAudit } from '../entities/analytics-admin-security-audit.entity';
import { UserReport } from '../../bookings/entities/user-report.entity';
import { User } from '../../users/entities/user.entity';
import { ReportReason, ReportStatus } from '../../../utils/enums';

export interface ReportCreatedPayload {
  reportedUuid: string;
  reason: ReportReason;
  status: ReportStatus;
}

export interface UserBanChangedPayload {
  userUuid: string;
}

@Injectable()
export class AdminSecurityAuditListener {
  constructor(
    @InjectRepository(AnalyticsAdminSecurityAudit)
    private readonly securityAuditRepo: Repository<AnalyticsAdminSecurityAudit>,
    @InjectRepository(UserReport)
    private readonly reportRepo: Repository<UserReport>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ─── Eventos del Sistema ───────────────────────────────────────────────────

  @OnEvent('report.created', { async: true })
  async handleReportCreated(payload: ReportCreatedPayload) {
    await this.recalculateForUser(payload.reportedUuid, payload);
  }

  @OnEvent('user.banned', { async: true })
  @OnEvent('user.unbanned', { async: true })
  async handleBanChanged(payload: UserBanChangedPayload) {
    await this.recalculateForUser(payload.userUuid);
  }

  // ─── Lógica de Recalculo por Usuario ──────────────────────────────────────

  private async recalculateForUser(
    userUuid: string,
    lastReportPayload?: Pick<ReportCreatedPayload, 'reason' | 'status'>,
  ): Promise<void> {
    try {
      // 1. Obtener el usuario denunciado con sus datos y ban
      const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
      if (!user) return;

      // 2. Contar todos los reportes acumulados contra ese usuario
      const accumulatedReports = await this.reportRepo.count({
        where: { reported: { id: user.id } },
      });

      // 3. Obtener el reporte más reciente para saber la razón y estado
      const lastReport = await this.reportRepo.findOne({
        where: { reported: { id: user.id } },
        order: { createdAt: 'DESC' },
      });

      // 4. Buscar o crear la fila de auditoría para este usuario
      let auditRow = await this.securityAuditRepo.findOne({
        where: { userId: user.id as any },
      });

      const fullName = `${user.firstname} ${user.lastname}`.trim();

      if (auditRow) {
        auditRow.userFullName = fullName;
        auditRow.userEmail = user.email;
        auditRow.accumulatedReports = accumulatedReports;
        auditRow.lastReportReason =
          lastReportPayload?.reason ?? lastReport?.reason ?? undefined;
        auditRow.lastReportStatus =
          lastReportPayload?.status ?? lastReport?.status ?? undefined;
        auditRow.currentBanStatus = user.banType;
        auditRow.banUntil = user.banUntil ?? undefined;
        auditRow.banReason = user.banReason ?? undefined;
        auditRow.lastIncidentAt =
          lastReport?.createdAt ?? auditRow.lastIncidentAt;
        await this.securityAuditRepo.save(auditRow);
      } else {
        const newRow = this.securityAuditRepo.create({
          userId: user.id,
          user,
          userFullName: fullName,
          userEmail: user.email,
          accumulatedReports,
          lastReportReason:
            lastReportPayload?.reason ?? lastReport?.reason ?? undefined,
          lastReportStatus:
            lastReportPayload?.status ?? lastReport?.status ?? undefined,
          currentBanStatus: user.banType,
          banUntil: user.banUntil ?? undefined,
          banReason: user.banReason ?? undefined,
          lastIncidentAt: lastReport?.createdAt ?? undefined,
        });
        await this.securityAuditRepo.save(newRow);
      }

      console.log(
        `Auditoría de seguridad actualizada para usuario: "${fullName}" — Reportes: ${accumulatedReports}`,
      );
    } catch (error) {
      console.error('Error al actualizar Auditoría de Seguridad Admin:', error);
    }
  }
}
