import {
  ArgumentsHost,
  Catch,
  HttpException,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

export const UNEXPECTED_ERROR_MESSAGE = "Noe gikk galt. Prøv igjen.";

/**
 * HTTP errors pass through unchanged (they carry Norwegian messages). Anything
 * else is a bug or an outage: it is logged here and the client gets a generic
 * Norwegian 500, so database or driver details never leave the server.
 */
@Catch()
export class UnexpectedErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(UnexpectedErrorFilter.name);

  override catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof HttpException) {
      super.catch(exception, host);
      return;
    }
    this.logger.error(
      "Unhandled error",
      exception instanceof Error ? exception.stack : String(exception),
    );
    super.catch(new InternalServerErrorException(UNEXPECTED_ERROR_MESSAGE), host);
  }
}
