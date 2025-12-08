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
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { createRouter } from './router';
import { DefaultDatabaseHandler } from './services/DatabaseHandler';

/**
 * auditEventsPlugin backend plugin
 *
 * @public
 */
export const auditEventsPlugin = createBackendPlugin({
  pluginId: 'audit-events',
  register(env) {
    env.registerInit({
      deps: {
        httpAuth: coreServices.httpAuth,
        httpRouter: coreServices.httpRouter,
        database: coreServices.database,
        permissions: coreServices.permissions,
      },
      async init({ httpAuth, httpRouter, database, permissions }) {
        const dbHandler = await DefaultDatabaseHandler.create(database);
        httpRouter.use(
          await createRouter({
            httpAuth,
            database: dbHandler,
            permissions,
          }),
        );
      },
    });
  },
});
