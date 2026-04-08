import type { FastifyInstance } from 'fastify';
import { prisma } from '@aggregator/database';
import { SERVICE_NOT_FOUND, SERVICE_MANIFEST_INVALID, SERVICE_SLUG_TAKEN } from '@aggregator/types';
import { getCachedManifest, setCachedManifest, invalidateManifest } from '../lib/cache.js';
import { checkCompatibility } from '../lib/schema-compat.js';
import AjvLib from 'ajv';
import semver from 'semver';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const AjvCtor = (AjvLib as any).default ?? AjvLib;
const ajv = new AjvCtor({ strict: false });

// JSON Schema for a valid service manifest schema field
const MANIFEST_SCHEMA_META = {
  type: 'object',
  properties: {
    fields: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'type'],
        properties: {
          name: { type: 'string' },
          type: { type: 'string', enum: ['text', 'textarea', 'select', 'multiselect', 'number', 'datetime', 'boolean'] },
          required: { type: 'boolean' },
          options: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

export async function registryRoutes(app: FastifyInstance) {
  // GET /registry/services  — list all active services (with optional category filter)
  app.get(
    '/services',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            tenant_id: { type: 'string' },
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
          },
        },
      },
    },
    async (request, reply) => {
      const { category, tenant_id, page = 1, limit = 20 } = request.query as {
        category?: string;
        tenant_id?: string;
        page?: number;
        limit?: number;
      };

      const where = {
        is_active: true,
        ...(category ? { category: category as never } : {}),
        ...(tenant_id ? { tenant_id } : {}),
      };

      const [services, total] = await Promise.all([
        prisma.serviceManifest.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { updated_at: 'desc' },
          select: {
            id: true, slug: true, name: true, description: true, category: true,
            schema_version: true, pricing: true, location: true, is_active: true,
            tenant_id: true, created_at: true, updated_at: true,
          },
        }),
        prisma.serviceManifest.count({ where }),
      ]);

      return reply.send({
        data: services,
        pagination: {
          total,
          page,
          limit,
          has_more: page * limit < total,
        },
      });
    },
  );

  // GET /registry/services/:id  — get full manifest (cached)
  app.get(
    '/services/:id',
    {
      schema: {
        params: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };

      // Try cache first
      const cached = await getCachedManifest(id);
      if (cached) {
        return reply.header('X-Cache', 'HIT').send(JSON.parse(cached) as object);
      }

      const service = await prisma.serviceManifest.findUnique({ where: { id } });
      if (!service) {
        return reply.status(404).send({
          error: { code: SERVICE_NOT_FOUND, message: `Service ${id} not found`, status: 404, trace_id: request.id },
        });
      }

      await setCachedManifest(id, service);
      return reply.header('X-Cache', 'MISS').send(service);
    },
  );

  // GET /registry/services/:id/schema  — get schema with version history
  app.get(
    '/services/:id/schema',
    {
      schema: {
        params: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
        querystring: {
          type: 'object',
          properties: { version: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { version } = request.query as { version?: string };

      if (version) {
        const schemaVersion = await prisma.serviceSchemaVersion.findUnique({
          where: { service_id_version: { service_id: id, version } },
        });
        if (!schemaVersion) {
          return reply.status(404).send({
            error: { code: 'SERVICE_VERSION_NOT_FOUND', message: `Version ${version} not found`, status: 404, trace_id: request.id },
          });
        }
        return reply.send(schemaVersion);
      }

      // Return last 3 versions
      const versions = await prisma.serviceSchemaVersion.findMany({
        where: { service_id: id },
        orderBy: { created_at: 'desc' },
        take: 3,
      });

      return reply.send({ versions });
    },
  );

  // POST /registry/services  — create service manifest
  app.post(
    '/services',
    {
      schema: {
        body: {
          type: 'object',
          required: ['name', 'description', 'category', 'schema'],
          properties: {
            slug: { type: 'string', pattern: '^[a-z0-9-]+$' },
            name: { type: 'string', minLength: 2, maxLength: 100 },
            description: { type: 'string', maxLength: 1000 },
            category: { type: 'string' },
            schema: { type: 'object' },
            ui_components: { type: 'object' },
            pricing: { type: 'object' },
            location: { type: 'object' },
            hours: { type: 'object' },
          },
        },
      },
    },
    async (request, reply) => {
      const tenantId = request.headers['x-tenant-id'] as string | undefined;
      if (!tenantId) {
        return reply.status(401).send({
          error: { code: 'AUTH_UNAUTHORIZED', message: 'Missing tenant context', status: 401, trace_id: request.id },
        });
      }

      const body = request.body as {
        slug?: string;
        name: string;
        description: string;
        category: string;
        schema: object;
        ui_components?: object;
        pricing?: object;
        location?: object;
        hours?: object;
      };

      // Validate the schema field itself
      const valid = ajv.validate(MANIFEST_SCHEMA_META, body.schema);
      if (!valid) {
        return reply.status(400).send({
          error: { code: SERVICE_MANIFEST_INVALID, message: `Schema validation failed: ${ajv.errorsText()}`, status: 400, trace_id: request.id },
        });
      }

      const slug = body.slug ?? body.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

      // Check slug uniqueness
      const existing = await prisma.serviceManifest.findUnique({ where: { slug } });
      if (existing) {
        return reply.status(409).send({
          error: { code: SERVICE_SLUG_TAKEN, message: `Slug '${slug}' already taken`, status: 409, trace_id: request.id },
        });
      }

      const service = await prisma.serviceManifest.create({
        data: {
          tenant_id: tenantId,
          slug,
          name: body.name,
          description: body.description,
          category: body.category as never,
          schema: body.schema,
          ui_components: body.ui_components ?? {},
          pricing: body.pricing ?? undefined,
          location: body.location ?? undefined,
          hours: body.hours ?? undefined,
          schema_version: '1.0.0',
        },
      });

      // Record initial schema version
      await prisma.serviceSchemaVersion.create({
        data: {
          service_id: service.id,
          version: '1.0.0',
          schema: body.schema,
          is_breaking: false,
        },
      });

      return reply.status(201).send(service);
    },
  );

  // PUT /registry/services/:id  — update manifest (version bump logic)
  app.put(
    '/services/:id',
    {
      schema: {
        params: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
        body: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            schema: { type: 'object' },
            ui_components: { type: 'object' },
            pricing: { type: 'object' },
            location: { type: 'object' },
            hours: { type: 'object' },
            is_active: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const tenantId = request.headers['x-tenant-id'] as string | undefined;

      const service = await prisma.serviceManifest.findUnique({ where: { id } });
      if (!service) {
        return reply.status(404).send({
          error: { code: SERVICE_NOT_FOUND, message: `Service ${id} not found`, status: 404, trace_id: request.id },
        });
      }

      if (service.tenant_id !== tenantId) {
        return reply.status(403).send({
          error: { code: 'AUTH_FORBIDDEN', message: 'Cannot update another tenant\'s service', status: 403, trace_id: request.id },
        });
      }

      const body = request.body as { schema?: object; name?: string; description?: string; is_active?: boolean; pricing?: object; location?: object; hours?: object };

      let newVersion = service.schema_version;
      let isBreaking = false;

      if (body.schema) {
        const compat = checkCompatibility(
          service.schema as Record<string, unknown>,
          body.schema as Record<string, unknown>,
        );
        isBreaking = compat.is_breaking;

        const parsed = semver.parse(service.schema_version)!;
        if (isBreaking) {
          newVersion = `${parsed.major + 1}.0.0`;
        } else {
          newVersion = `${parsed.major}.${parsed.minor + 1}.0`;
        }

        // Keep only last 3 versions — prune oldest if needed
        const versionCount = await prisma.serviceSchemaVersion.count({ where: { service_id: id } });
        if (versionCount >= 3) {
          const oldest = await prisma.serviceSchemaVersion.findFirst({
            where: { service_id: id },
            orderBy: { created_at: 'asc' },
          });
          if (oldest) await prisma.serviceSchemaVersion.delete({ where: { id: oldest.id } });
        }

        await prisma.serviceSchemaVersion.create({
          data: { service_id: id, version: newVersion, schema: body.schema, is_breaking: isBreaking },
        });
      }

      const updated = await prisma.serviceManifest.update({
        where: { id },
        data: {
          ...(body.name && { name: body.name }),
          ...(body.description && { description: body.description }),
          ...(body.schema && { schema: body.schema, schema_version: newVersion }),
          ...(body.pricing !== undefined && { pricing: body.pricing }),
          ...(body.location !== undefined && { location: body.location }),
          ...(body.hours !== undefined && { hours: body.hours }),
          ...(body.is_active !== undefined && { is_active: body.is_active }),
        },
      });

      await invalidateManifest(id);
      return reply.send({ ...updated, schema_changed: !!body.schema, is_breaking: isBreaking });
    },
  );
}
