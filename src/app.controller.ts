import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AppService } from './app.service';

@ApiTags('General')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'Verificar la salud de la API (Health Check)' })
  @ApiResponse({ status: 200, description: 'Mensaje de saludo confirmando el funcionamiento del servidor.' })
  getHello(): string {
    return this.appService.getHello();
  }
}
