/*
 * Copyright 2025 The Backstage Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import {
  HttpAuthService,
  PermissionsService,
  BackstageCredentials,
  BackstageUserPrincipal,
  BackstageServicePrincipal,
} from '@backstage/backend-plugin-api';
import { AuthorizeResult } from '@backstage/plugin-permission-common';

import {
  InputError,
  ConflictError,
  AuthenticationError,
  NotAllowedError,
} from '@backstage/errors';
import { z } from 'zod';
import express from 'express';
import Router from 'express-promise-router';

import { readAuditEventsPermission } from '@backstage-community/plugin-audit-events-common';

import { DatabaseHandler, AuditTypeNotFoundError } from './types';

export async function createRouter({
  httpAuth,
  database,
  permissions,
}: {
  httpAuth: HttpAuthService;
  database: DatabaseHandler;
  permissions: PermissionsService;
}): Promise<express.Router> {
  const router = Router();
  router.use(express.json());

  // TEMPLATE NOTE:
  // Zod is a powerful library for data validation and recommended in particular
  // for user-defined schemas. In this case we use it for input validation too.
  //
  // If you want to define a schema for your API we recommend using Backstage's
  // OpenAPI tooling: https://backstage.io/docs/next/openapi/01-getting-started

  const checkCanReadAuditEvents = async (request: express.Request) => {
    const credentials = await httpAuth.credentials(request, {
      allow: ['user'],
    });
    const decisions = await permissions.authorize(
      [{ permission: readAuditEventsPermission }],
      {
        credentials,
      },
    );

    if (decisions.some(decision => decision.result === AuthorizeResult.DENY)) {
      throw new NotAllowedError('Unauthorized');
    }
  };

  const auditEventTypeSchema = z.object({
    name: z.string(),
    description: z.string(),
    sourcePluginId: z.string(),
  });

  router.post('/event-types', async (req, res) => {
    const parsed = auditEventTypeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new InputError(parsed.error.toString());
    }
    const eventType = await database.getAuditEventTypeByName(parsed.data.name);
    if (
      eventType &&
      eventType.source_plugin_id !== parsed.data.sourcePluginId
    ) {
      throw new ConflictError(
        `Event type ${parsed.data.name} already registered by another plugin, ${eventType.source_plugin_id}`,
      );
    } else if (eventType) {
      res.status(200).json(eventType);
    } else {
      const result = await database.registerEvetType({
        name: parsed.data.name,
        description: parsed.data.description,
        source_plugin_id: parsed.data.sourcePluginId,
      });
      res.status(201).json(result);
    }
  });

  const getAuditEventTypesSchema = z.object({
    sourcePluginId: z.string().optional(),
    eventType: z.string().optional(),
  });

  router.get('/event-types', async (req, res) => {
    await checkCanReadAuditEvents(req);

    const parsed = getAuditEventTypesSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new InputError(parsed.error.toString());
    }
    const result = await database.getAuditEventTypes(parsed.data);
    res.json(
      result.map(t => ({
        id: t.id,
        name: t.name,
        description: t.description,
        sourcePluginId: t.source_plugin_id,
      })),
    );
  });

  const auditEventSchema = z.object({
    eventType: z.string(),
    targetEntityRef: z.string(),
    details: z.record(z.any()).optional(),
  });

  router.post('/events', async (req, res) => {
    const parsed = auditEventSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new InputError(parsed.error.toString());
    }

    const credentials = await httpAuth.credentials(req, { allow: ['user'] });
    const actor = credentials.principal.actor?.subject;
    if (!actor) {
      throw new AuthenticationError(
        'Actor not found in credentials, this endpoing can only be used by backend plugins',
      );
    }

    try {
      const result = await database.createAuditEvent({
        eventType: parsed.data.eventType,
        authorEntityRef: credentials.principal.userEntityRef,
        targetEntityRef: parsed.data.targetEntityRef,
        details: parsed.data.details,
      });
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof AuditTypeNotFoundError) {
        res.status(422).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  const getAuditEventsSchema = z.object({
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    eventType: z.string().optional(),
    sourcePluginId: z.string().optional(),
    authorEntityRef: z.string().optional(),
    targetEntityRef: z.string().optional(),
    pageSize: z.coerce.number().min(1).max(100).optional().default(20),
    cursor: z.string().optional(),
  });

  router.get('/events', async (req, res) => {
    await checkCanReadAuditEvents(req);

    const parsed = getAuditEventsSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new InputError(parsed.error.toString());
    }

    const result = await database.getAuditEvents(parsed.data);
    res.json(result);
  });

  return router;
}
