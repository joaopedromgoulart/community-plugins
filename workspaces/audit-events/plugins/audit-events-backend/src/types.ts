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

export type AuditEventTypePayload = {
  name: string;
  description: string;
  source_plugin_id: string;
};

export type AuditEventType = AuditEventTypePayload & {
  id: string;
};

export type AuditEventPayload = {
  eventType: string;
  authorEntityRef: string;
  targetEntityRef: string;
  details?: Record<string, any>;
};

export type AuditEvent = {
  id: string;
  sourcePlugin: string;
  eventType: string;
  authorEntityRef: string;
  targetEntityRef: string;
  details?: Record<string, any>;
  createdAt: Date | string;
};

export type GetAuditEventsOptions = {
  startDate?: string;
  endDate?: string;
  eventType?: string;
  sourcePluginId?: string;
  authorEntityRef?: string;
  targetEntityRef?: string;
  pageSize?: number;
  cursor?: string;
};

export type AuditEventsResult = {
  events: AuditEvent[];
  total: number;
  nextKey: string | null;
};

export type GetAuditEventTypesOptions = {
  sourcePluginId?: string;
  eventType?: string;
};

export interface AuditLogsDatabase {
  getAuditEventTypeByName(name: string): Promise<AuditEventType | undefined>;
  registerEvetType(payload: AuditEventTypePayload): Promise<AuditEventType>;
  createAuditEvent(payload: AuditEventPayload): Promise<AuditEvent>;
  getAuditEvents(options: GetAuditEventsOptions): Promise<AuditEventsResult>;
  getAuditEventTypes(
    options: GetAuditEventTypesOptions,
  ): Promise<AuditEventType[]>;
}

export class AuditTypeNotFoundError extends Error {
  constructor(typeName: string) {
    super(`Audit event type '${typeName}' is not registered.`);
    this.name = 'AuditTypeNotFoundError';
  }
}
