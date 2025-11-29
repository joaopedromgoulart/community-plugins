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
  mockCredentials,
  mockErrorHandler,
  mockServices,
} from '@backstage/backend-test-utils';
import express from 'express';
import request from 'supertest';

import { createRouter } from './router';
import { DatabaseHandler, AuditEventTypePayload } from './types';

const mockAuditEventType: AuditEventTypePayload = {
  name: 'test-event-type',
  description: 'test event type description',
  source_plugin_id: 'test-plugin',
};

// TEMPLATE NOTE:
// Testing the router directly allows you to write a unit test that mocks the provided options.
describe('createRouter', () => {
  let app: express.Express;
  let database: jest.Mocked<DatabaseHandler>;

  beforeEach(async () => {
    database = {
      getAuditEventTypeByName: jest.fn(),
      registerEvetType: jest.fn(),
      createAuditEvent: jest.fn(),
      getAuditEvents: jest.fn(),
      getAuditEventTypes: jest.fn(),
    };
    const router = await createRouter({
      httpAuth: mockServices.httpAuth(),
      database,
    });
    app = express();
    app.use(router);
    app.use(mockErrorHandler());
  });

  it('should create an event type', async () => {
    database.registerEvetType.mockResolvedValue({
      id: '123',
      ...mockAuditEventType,
    });

    const response = await request(app).post('/event-types').send({
      name: mockAuditEventType.name,
      description: mockAuditEventType.description,
      sourcePluginId: mockAuditEventType.source_plugin_id,
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: '123',
      ...mockAuditEventType,
    });
  });

  it('should return 200 if the event type already exists', async () => {
    database.getAuditEventTypeByName.mockResolvedValue({
      id: '123',
      ...mockAuditEventType,
    });

    const response = await request(app).post('/event-types').send({
      name: mockAuditEventType.name,
      description: mockAuditEventType.description,
      sourcePluginId: mockAuditEventType.source_plugin_id,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: '123',
      ...mockAuditEventType,
    });
  });

  it('should return 409 if the event type exists but from a different plugin', async () => {
    database.getAuditEventTypeByName.mockResolvedValue({
      id: '123',
      ...mockAuditEventType,
      source_plugin_id: 'other-plugin',
    });

    const response = await request(app).post('/event-types').send({
      name: mockAuditEventType.name,
      description: mockAuditEventType.description,
      sourcePluginId: mockAuditEventType.source_plugin_id,
    });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      error: {
        name: 'ConflictError',
        message: `Event type ${mockAuditEventType.name} already registered by another plugin, other-plugin`,
      },
    });
  });
});
