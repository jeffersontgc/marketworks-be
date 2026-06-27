import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Res,
  UseInterceptors,
  UploadedFile,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody, ApiQuery, ApiResponse } from '@nestjs/swagger';
import axios from 'axios';
import { FilesService } from '../services/files.service';
import { FilePayload, FileUploadDto } from '../dto/create-file.dto';
import { Public } from '../../auth/decorators/public.decorator';

// Tope de subida en backend (antes solo se validaba en el frontend).
// Permite archivos pesados; los PDFs se comprimen antes de ir a S3.
const MAX_UPLOAD_SIZE = 100 * 1024 * 1024; // 100MB

@ApiTags('Archivos y S3')
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Public()
  @Get('proxy')
  @ApiOperation({ summary: 'Hacer proxy de un archivo externo (evita problemas de CORS)' })
  @ApiQuery({ name: 'url', description: 'La URL del archivo externo a consultar', required: true })
  @ApiResponse({ status: 200, description: 'Flujo del stream de datos del archivo.' })
  async proxyFile(@Query('url') url: string, @Res() res) {
    if (!url) {
      throw new HttpException('URL is required', HttpStatus.BAD_REQUEST);
    }
    try {
      const response = await axios({
        method: 'get',
        url: url,
        responseType: 'stream',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
        },
      });

      res.setHeader(
        'Content-Type',
        response.headers['content-type'] || 'application/pdf',
      );
      res.setHeader('Access-Control-Allow-Origin', '*');
      response.data.pipe(res);
    } catch (error) {
      console.error('Error in file proxy:', error.message);
      throw new HttpException(
        'Failed to fetch external file',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  @Public()
  @Post('uploadFile')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_SIZE } }),
  )
  @ApiOperation({ summary: 'Subir un archivo general a AWS S3' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: FileUploadDto })
  @ApiResponse({ status: 201, description: 'Archivo subido con éxito y retorna la URL pública.' })
  async uploadImage(@UploadedFile() file) {
    const fileUploaded = await this.filesService.uploadFile(file);
    return fileUploaded;
  }

  @Post('uploadFileFroala')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_SIZE } }),
  )
  @ApiOperation({ summary: 'Subir una imagen desde el editor de texto Froala' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: FileUploadDto })
  @ApiResponse({ status: 201, description: 'Imagen subida exitosamente con formato compatible para Froala.' })
  async uploadImageByFroala(@UploadedFile() file) {
    const fileUploaded = await this.filesService.uploadFileByFroala(file);
    return fileUploaded;
  }

  @Post('delete')
  @ApiOperation({ summary: 'Eliminar un archivo físico de AWS S3' })
  @ApiBody({ type: FilePayload })
  @ApiResponse({ status: 200, description: 'Retorna confirmación del borrado.' })
  remove(@Body() payload: FilePayload) {
    return this.filesService.removeFile(payload.resource);
  }

  @Post('uploadScormZipFile')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Subir un archivo ZIP y extraer su contenido SCORM en AWS S3' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: FileUploadDto })
  @ApiResponse({ status: 201, description: 'Archivo extraído y subido correctamente a S3.' })
  async uploadAndExtractZip(@UploadedFile() file) {
    return await this.filesService.uploadAndExtractZip(file);
  }
}
