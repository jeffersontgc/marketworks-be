import { DataSource } from 'typeorm';
import { Role } from '../../roles/entities/role.entity';
import { UserRole } from '../../utils/enums';
import source from '../../../ormconfig';

export async function seedRoles(dataSource: DataSource): Promise<void> {
  const repository = dataSource.getRepository(Role);

  const roles = [
    {
      value: UserRole.ADMIN,
      name: 'Administrador',
      status: true,
    },
    {
      value: UserRole.PROFESSIONAL,
      name: 'Profesional',
      status: true,
    },
    {
      value: UserRole.CLIENT,
      name: 'Cliente',
      status: true,
    },
    {
      value: UserRole.SUPPORT,
      name: 'Soporte',
      status: true,
    },
  ];

  for (const roleData of roles) {
    const exists = await repository.findOne({
      where: {
        value: roleData.value,
      },
    });

    if (!exists) {
      const role = repository.create(roleData);
      await repository.save(role);
    }
  }

  console.log('✅ Roles creados correctamente');
}

async function run() {
  console.log('Inicializando conexión para seeding de roles...');
  try {
    await source.initialize();
    await seedRoles(source);
  } catch (error) {
    console.error('Error durante el seeding de roles:', error);
  } finally {
    if (source.isInitialized) {
      await source.destroy();
    }
  }
}

if (require.main === module) {
  run();
}
