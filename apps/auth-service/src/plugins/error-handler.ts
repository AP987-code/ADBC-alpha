import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { INTERNAL_ERROR, VALIDATION_ERROR } from '@aggregator/types';

export function errorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const traceId = request.id as string;

  // Fastify validation errors
  if (error.validation) {
    return reply.status(400).send({
      error: {
        code: VALIDATION_ERROR,
        message: error.message,
        status: 400,
        trace_id: traceId,
      },
    });
  }

  // Known app errors (thrown with statusCode)
  if (error.statusCode && error.statusCode < 500) {
    return reply.status(error.statusCode).send({
      error: {
        code: (error as FastifyError & { code?: string }).code ?? 'APP_ERROR',
        message: error.message,
        status: error.statusCode,
        trace_id: traceId,
      },
    });
  }

  // Unexpected errors
  request.log.error({ err: error, trace_id: traceId }, 'Unhandled error');
  return reply.status(500).send({
    error: {
      code: INTERNAL_ERROR,
      message: 'An unexpected error occurred',
      status: 500,
      trace_id: traceId,
    },
  });
}
