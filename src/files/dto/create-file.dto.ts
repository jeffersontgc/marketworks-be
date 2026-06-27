import { ApiProperty } from '@nestjs/swagger';

export interface UploadedFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface FileBuffer {
  buffer: Buffer;
}

export class FilePayload {
  @ApiProperty({
    description: 'La clave del recurso (key) o URL del archivo en S3',
    example: 'uploads/antecedentes.pdf',
  })
  resource: string;
}

export class FileUploadDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'El archivo binario a subir',
  })
  file: any;
}
