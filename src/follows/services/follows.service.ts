import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { UserFollow } from '../entities/user-follow.entity';
import { User } from '../../users/entities/user.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { PushService } from '../../notifications/push/push.service';
import { FollowersPaginated, FollowingPaginated } from '../models/followers';
import { SuccessResponse } from '../../utils/models/success';
import { NotificationType } from '../../utils/enums';

@Injectable()
export class FollowsService {
  constructor(
    @InjectRepository(UserFollow)
    private readonly followRepo: Repository<UserFollow>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
    private readonly pushService: PushService,
  ) {}

  /** Sigue a un profesional (idempotente). Notifica al profesional la 1ª vez. */
  async follow(
    followerUuid: string,
    professionalUuid: string,
  ): Promise<SuccessResponse> {
    if (followerUuid === professionalUuid) {
      return { status: 'ignored' };
    }
    const [follower, professional] = await Promise.all([
      this.userRepo.findOne({ where: { uuid: followerUuid } }),
      this.userRepo.findOne({ where: { uuid: professionalUuid } }),
    ]);
    if (!follower || !professional) return { status: 'ignored' };

    const existing = await this.followRepo.findOne({
      where: { followerId: follower.id, professionalId: professional.id },
    });
    if (existing) return { status: 'ok' }; // ya lo sigue

    await this.followRepo.save(
      this.followRepo.create({
        followerId: follower.id,
        professionalId: professional.id,
      }),
    );
    const newCount = await this.syncFollowersCount(professional.id);

    // Notifica al profesional (in-app + push), respetando su preferencia.
    const allowFollows = await this.allowsFollows(professional.id);
    if (allowFollows) {
      const name = `${follower.firstname} ${follower.lastname}`.trim();
      const title = `${name} comenzó a seguirlo`;
      const body =
        newCount === 1
          ? '¡Su primer seguidor! Recibirá sus promociones y novedades.'
          : `Ya tiene ${newCount} seguidores atentos a sus promociones.`;
      await this.notifRepo.save(
        this.notifRepo.create({
          userId: professional.id,
          type: NotificationType.FOLLOW,
          title,
          description: body,
          isRead: false,
        }),
      );
      await this.pushService.sendToTokens(
        [professional.expoPushToken],
        title,
        body,
        { type: NotificationType.FOLLOW },
      );
    }

    return { status: 'ok' };
  }

  /** Deja de seguir (idempotente). Ajusta el contador. */
  async unfollow(
    followerUuid: string,
    professionalUuid: string,
  ): Promise<SuccessResponse> {
    const [follower, professional] = await Promise.all([
      this.userRepo.findOne({ where: { uuid: followerUuid } }),
      this.userRepo.findOne({ where: { uuid: professionalUuid } }),
    ]);
    if (!follower || !professional) return { status: 'ignored' };

    await this.followRepo.delete({
      followerId: follower.id,
      professionalId: professional.id,
    });
    await this.syncFollowersCount(professional.id);
    return { status: 'ok' };
  }

  /**
   * Recalcula el contador desnormalizado desde las filas reales (auto-curativo:
   * no puede derivar como un incremento/decremento). Devuelve el conteo nuevo.
   */
  private async syncFollowersCount(professionalId: number): Promise<number> {
    const rows: { n: string }[] = await this.userRepo.query(
      `UPDATE users
          SET followers_count = (
            SELECT COUNT(*) FROM user_follows WHERE professional_id = $1
          )
        WHERE id = $1
        RETURNING followers_count AS n`,
      [professionalId],
    );
    return Number(rows[0]?.n ?? 0);
  }

  /** ¿`followerUuid` sigue a `professionalUuid`? */
  async isFollowing(
    followerUuid: string,
    professionalUuid: string,
  ): Promise<boolean> {
    if (!followerUuid || !professionalUuid) return false;
    const rows: { c: string }[] = await this.followRepo.query(
      `SELECT COUNT(*) AS c
         FROM user_follows uf
         JOIN users f ON f.id = uf.follower_id
         JOIN users p ON p.id = uf.professional_id
        WHERE f.uuid = $1 AND p.uuid = $2`,
      [followerUuid, professionalUuid],
    );
    return Number(rows[0]?.c ?? 0) > 0;
  }

  /** Lista paginada de seguidores de un profesional (detalle Pro). */
  async getFollowers(
    professionalUuid: string,
    page = 1,
    take = 10,
  ): Promise<FollowersPaginated> {
    const empty: FollowersPaginated = {
      data: [],
      total: 0,
      currentPage: page,
      nextPage: null,
    };
    const pro = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!pro) return empty;

    const skip = (page - 1) * take;
    const countRows: { c: string }[] = await this.followRepo.query(
      `SELECT COUNT(*) AS c FROM user_follows WHERE professional_id = $1`,
      [pro.id],
    );
    const total = Number(countRows[0]?.c ?? 0);

    const rows: {
      uuid: string;
      firstname: string;
      lastname: string;
      picture: string | null;
      city_name: string | null;
      followed_at: Date;
    }[] = await this.followRepo.query(
      `SELECT uf.uuid AS uuid,
              u.firstname AS firstname,
              u.lastname AS lastname,
              u.picture_profile AS picture,
              c.name AS city_name,
              uf.created_at AS followed_at
         FROM user_follows uf
         JOIN users u ON u.id = uf.follower_id
         LEFT JOIN cities c ON c.id = u.city_id
        WHERE uf.professional_id = $1
        ORDER BY uf.created_at DESC
        LIMIT $2 OFFSET $3`,
      [pro.id, take, skip],
    );

    const lastPage = Math.ceil(total / take);
    return {
      data: rows.map((r) => ({
        uuid: r.uuid,
        firstname: r.firstname,
        lastname: r.lastname,
        pictureProfile: r.picture,
        cityName: r.city_name,
        followedAt: r.followed_at,
      })),
      total,
      currentPage: page,
      nextPage: page + 1 > lastPage ? null : page + 1,
    };
  }

  /** Profesionales que un cliente sigue (para "Siguiendo" en su perfil). */
  async getFollowing(
    followerUuid: string,
    page = 1,
    take = 10,
  ): Promise<FollowingPaginated> {
    const empty: FollowingPaginated = {
      data: [],
      total: 0,
      currentPage: page,
      nextPage: null,
    };
    const follower = await this.userRepo.findOne({
      where: { uuid: followerUuid },
    });
    if (!follower) return empty;

    const skip = (page - 1) * take;
    const countRows: { c: string }[] = await this.followRepo.query(
      `SELECT COUNT(*) AS c FROM user_follows WHERE follower_id = $1`,
      [follower.id],
    );
    const total = Number(countRows[0]?.c ?? 0);

    const rows: {
      uuid: string;
      professional_uuid: string;
      firstname: string;
      lastname: string;
      picture: string | null;
      is_verified: boolean;
      profession: string | null;
      city_name: string | null;
      followed_at: Date;
    }[] = await this.followRepo.query(
      `SELECT uf.uuid AS uuid,
              p.uuid AS professional_uuid,
              p.firstname AS firstname,
              p.lastname AS lastname,
              p.picture_profile AS picture,
              p.is_verified AS is_verified,
              w.name AS profession,
              c.name AS city_name,
              uf.created_at AS followed_at
         FROM user_follows uf
         JOIN users p ON p.id = uf.professional_id
         LEFT JOIN works w ON w.id = p.work_type_id
         LEFT JOIN cities c ON c.id = p.city_id
        WHERE uf.follower_id = $1
        ORDER BY uf.created_at DESC
        LIMIT $2 OFFSET $3`,
      [follower.id, take, skip],
    );

    const lastPage = Math.ceil(total / take);
    return {
      data: rows.map((r) => ({
        uuid: r.uuid,
        professionalUuid: r.professional_uuid,
        firstname: r.firstname,
        lastname: r.lastname,
        pictureProfile: r.picture,
        isVerified: r.is_verified,
        profession: r.profession,
        cityName: r.city_name,
        followedAt: r.followed_at,
      })),
      total,
      currentPage: page,
      nextPage: page + 1 > lastPage ? null : page + 1,
    };
  }

  /** Preferencia allow_follows del profesional (default true si no hay fila). */
  private async allowsFollows(professionalId: number): Promise<boolean> {
    const rows: { allow: boolean | null }[] = await this.followRepo.query(
      `SELECT allow_follows AS allow FROM user_notification_settings WHERE user_id = $1`,
      [professionalId],
    );
    return rows[0]?.allow ?? true;
  }
}
