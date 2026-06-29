import { ObjectType, Field, HideField, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';

/**
 * Direcciones/ubicaciones de un usuario (estilo PedidosYa). Pensado para
 * clientes, que pueden tener varias. Cada una guarda un punto preciso.
 */
@Entity({ name: 'user_addresses' })
@ObjectType()
export class UserAddress {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'user_id', type: 'bigint' })
  @HideField()
  userId: number;

  /** Etiqueta de la dirección (ej. "Casa", "Trabajo"). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  @Field(() => String, { nullable: true })
  label?: string;

  /** Referencia para llegar (ej. "portón verde, frente a la pulpería"). */
  @Column({ type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  reference?: string;

  @Column({ type: 'decimal', precision: 10, scale: 7 })
  @Field(() => Float)
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 7 })
  @Field(() => Float)
  longitude: number;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  @Field(() => Boolean)
  isDefault: boolean;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @ManyToOne(() => User, (user) => user.addresses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
