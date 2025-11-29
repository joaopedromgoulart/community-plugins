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
import { HttpAuthService } from '@backstage/backend-plugin-api';
import {
  InputError,
  ConflictError,
  AuthenticationError,
} from '@backstage/errors';
import { z } from 'zod';
import express from 'express';
import Router from 'express-promise-router';

import { DatabaseHandler } from './types';

// import { Da}

export async function createRouter({
  httpAuth,
  database,
}: {
  httpAuth: HttpAuthService;
  database: DatabaseHandler;
}): Promise<express.Router> {
  const router = Router();
  router.use(express.json());

  // TEMPLATE NOTE:
  // Zod is a powerful library for data validation and recommended in particular
  // for user-defined schemas. In this case we use it for input validation too.
  //
  // If you want to define a schema for your API we recommend using Backstage's
  // OpenAPI tooling: https://backstage.io/docs/next/openapi/01-getting-started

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

  // router.post('/todos', async (req, res) => {
  //   const parsed = todoSchema.safeParse(req.body);
  //   if (!parsed.success) {
  //     throw new InputError(parsed.error.toString());
  //   }

  //   const result = await todoList.createTodo(parsed.data, {
  //     credentials: await httpAuth.credentials(req, { allow: ['user'] }),
  //   });

  //   res.status(201).json(result);
  // });

  // router.get('/todos', async (_req, res) => {
  //   res.json(await todoList.listTodos());
  // });

  // router.get('/todos/:id', async (req, res) => {
  //   res.json(await todoList.getTodo({ id: req.params.id }));
  // });

  return router;
}
