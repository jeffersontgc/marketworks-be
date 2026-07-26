import { Injectable, Inject, BadRequestException } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import * as unzipper from 'unzipper';
import * as xml2js from 'xml2js';
import * as mime from 'mime-types';
import * as AWS from 'aws-sdk';
import { S3 } from 'aws-sdk';
import { UploadedFile } from '../dto/create-file.dto';
import config from '../../config';
import { UploadedPdf } from '../dto/create-file-pdf.dto';
import { Readable } from 'stream';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

const execFileAsync = promisify(execFile);

@Injectable()
export class FilesService {
  private client: AWS.S3;

  // PDFs por debajo de este tamaño ya suelen estar optimizados: no se tocan.
  private readonly PDF_COMPRESSION_THRESHOLD = 2 * 1024 * 1024; // 2MB

  constructor(
    @Inject(config.KEY) private configService: ConfigType<typeof config>,
  ) {
    this.client = new AWS.S3({
      accessKeyId: this.configService.s3.accessKeyId,
      secretAccessKey: this.configService.s3.secretAccessKey,
      region: this.configService.s3.region,
    });
  }

  /**
   * Comprime un PDF con Ghostscript (preset /ebook, 150 dpi) bajando la
   * resolución de las imágenes embebidas sin tocar el texto. Pensado para que
   * el alumno descargue archivos livianos sin que el autor tenga que optimizar.
   *
   * Garantías de robustez:
   * - Solo actúa sobre PDFs por encima del umbral.
   * - Si gs falla o tarda demasiado, devuelve el buffer original (nunca rompe el upload).
   * - Si el resultado pesa igual o más que el original (PDF ya optimizado), conserva el original.
   */
  private async compressPdf(file: UploadedFile): Promise<Buffer> {
    if (
      file.mimetype !== 'application/pdf' ||
      file.size < this.PDF_COMPRESSION_THRESHOLD
    ) {
      return file.buffer;
    }

    const tmpId = randomUUID();
    const inputPath = join(tmpdir(), `pdf-in-${tmpId}.pdf`);
    const outputPath = join(tmpdir(), `pdf-out-${tmpId}.pdf`);

    try {
      await fs.writeFile(inputPath, file.buffer);

      await execFileAsync(
        'gs',
        [
          '-sDEVICE=pdfwrite',
          '-dCompatibilityLevel=1.4',
          '-dPDFSETTINGS=/ebook', // 150 dpi: lectura en pantalla
          '-dDetectDuplicateImages=true',
          '-dNOPAUSE',
          '-dQUIET',
          '-dBATCH',
          `-sOutputFile=${outputPath}`,
          inputPath,
        ],
        { timeout: 120000, maxBuffer: 50 * 1024 * 1024 },
      );

      const compressed = await fs.readFile(outputPath);

      if (compressed.length > 0 && compressed.length < file.buffer.length) {
        return compressed;
      }
      return file.buffer;
    } catch (error) {
      console.error(
        `PDF compression failed, uploading original: ${error?.message}`,
      );
      return file.buffer;
    } finally {
      await fs.rm(inputPath, { force: true }).catch(() => undefined);
      await fs.rm(outputPath, { force: true }).catch(() => undefined);
    }
  }

  async uploadPdf(file: UploadedPdf) {
    const fileName = `${Date.now()}-${file.nameFile}.pdf`;

    const params: S3.Types.PutObjectRequest = {
      Bucket: this.configService.s3.bucket,
      Key: fileName,
      Body: file.buffer,
      ACL: 'public-read',
      ContentType: 'application/pdf',
    };

    const { Location, Key } = await this.client.upload(params).promise();

    return {
      public_url: Location,
      path: Key,
    };
  }

  async uploadWavStream(
    wavBuffer: Buffer,
    customPath?: string,
  ): Promise<string> {
    const fileName = customPath || `audio_${Date.now()}.wav`;
    const wavStream = Readable.from(wavBuffer);

    const params: S3.Types.PutObjectRequest = {
      Bucket: this.configService.s3.bucket,
      Key: fileName,
      Body: wavStream,
      ACL: 'public-read',
      ContentType: 'audio/wav',
    };

    const result = await this.client.upload(params).promise();

    return result.Location;
  }

  async uploadBuffer(
    buffer: Buffer,
    path: string,
    contentType: string,
  ): Promise<{ public_url: string; path: string }> {
    const params: S3.Types.PutObjectRequest = {
      Bucket: this.configService.s3.bucket,
      Key: path,
      Body: buffer,
      ACL: 'public-read',
      ContentType: contentType,
    };

    const { Location, Key } = await this.client.upload(params).promise();

    return {
      public_url: Location,
      path: Key,
    };
  }

  async uploadFile(file: UploadedFile) {
    const currentName = file.originalname.replace(/[\s+]/g, '_');

    const fileName = `${Date.now()}-${currentName}`;

    const body = await this.compressPdf(file);

    const params: S3.Types.PutObjectRequest = {
      Bucket: this.configService.s3.bucket,
      Key: fileName,
      Body: body,
      ACL: 'public-read',
      ContentType: file.mimetype,
    };

    const { Location, Key } = await this.client.upload(params).promise();

    return {
      public_url: Location,
      path: Key,
      type: file.mimetype,
    };
  }

  async uploadFileByFroala(file: UploadedFile) {
    const currentName = file.originalname.split(' ').join('_');

    const fileName = `${Date.now()}-${currentName}`;

    const body = await this.compressPdf(file);

    const params: S3.Types.PutObjectRequest = {
      Bucket: this.configService.s3.bucket,
      Key: fileName,
      Body: body,
      ACL: 'public-read',
      ContentType: file.mimetype,
    };

    const { Location, Key } = await this.client.upload(params).promise();

    return {
      link: Location,
    };
  }

  async removeFile(pathFile: string) {
    const params = {
      Bucket: this.configService.s3.bucket,
      Key: pathFile,
    };

    // delete file from s3
    const res = await this.client.deleteObject(params).promise();
    return res;
  }

  async uploadAndExtractZip(file: UploadedFile): Promise<string> {
    if (!file.mimetype.includes('zip')) {
      throw new BadRequestException('El archivo subido no es un .ZIP');
    }

    const rootFolderName = `${Date.now()}-${file.originalname.replace(
      '.zip',
      '',
    )}`;
    const zipBuffer = file.buffer;
    const directory = await unzipper.Open.buffer(zipBuffer);

    const manifestFile = directory.files.find(
      (d) => d.path === 'imsmanifest.xml',
    );

    if (!manifestFile) return 'Archivo manifest no encontrado';

    const content = await manifestFile.buffer();
    const parser = new xml2js.Parser();
    const parsedManifest = await parser.parseStringPromise(content.toString());

    const resources = parsedManifest?.manifest?.resources?.[0]?.resource;
    const href = resources?.[0]?.$?.href;

    if (!href) return 'No hay un archivo .html';

    let fileUrl = '';

    await Promise.all(
      directory.files.map(async (file) => {
        if (file.type === 'Directory') return;

        const filePathInZip = `${rootFolderName}/${file.path}`;
        const fileContent = await file.buffer();
        const mimeType = mime.lookup(file.path) || 'application/octet-stream';

        const params: S3.Types.PutObjectRequest = {
          Bucket: this.configService.s3.bucket,
          Key: `scorm/${filePathInZip}`,
          Body: fileContent,
          ACL: 'public-read',
          ContentType: mimeType,
        };

        try {
          const { Key } = await this.client.upload(params).promise();
          if (Key.endsWith(href)) {
            fileUrl = `https://${this.configService.s3.bucket}.s3.amazonaws.com/${Key}`;
          }
        } catch (error) {
          console.error(`Error al subir ${file.path} a S3:`, error);
        }
      }),
    );

    return fileUrl;
  }
}
