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

import { DatabaseService } from '@backstage/backend-plugin-api';
import { resolvePackagePath } from '@backstage/backend-plugin-api';

import {
  DatabaseHandler,
  AuditEventTypePayload,
  AuditEventType,
  AuditEventPayload,
  AuditEvent,
  GetAuditEventsOptions,
  AuditEventsResult,
  GetAuditEventTypesOptions,
} from '../types';
import { Knex } from 'knex';
import { v4 as uuidv4 } from 'uuid';

import { AuditTypeNotFoundError } from '../types';

export class DefaultDatabaseHandler implements DatabaseHandler {
  constructor(private readonly client: Knex) {}

  static async create(
    database: DatabaseService,
  ): Promise<DefaultDatabaseHandler> {
    const client = await database.getClient();
    const migrationsDir = resolvePackagePath(
      '@backstage-community/plugin-audit-events-backend',
      'migrations',
    );
    if (!database.migrations?.skip) {
      await client.migrate.latest({
        directory: migrationsDir,
      });
    }
    return new DefaultDatabaseHandler(client);
  }

  async registerEvetType(
    payload: AuditEventTypePayload,
  ): Promise<AuditEventType> {
    const result = await this.client
      .insert({
        id: uuidv4(),
        ...payload,
      })
      .into('audit_event_types')
      .returning('*');
    if (!result || result.length === 0) {
      throw new Error('Failed to register event type');
    }
    return result[0] as AuditEventType;
  }

  async getAuditEventTypeByName(
    name: string,
  ): Promise<AuditEventType | undefined> {
    const result = await this.client('audit_event_types')
      .where('name', name)
      .first();

    return result as AuditEventType | undefined;
  }

  async createAuditEvent(payload: AuditEventPayload): Promise<AuditEvent> {
    const eventType = await this.getAuditEventTypeByName(payload.eventType);
    if (!eventType) {
      throw new AuditTypeNotFoundError(payload.eventType);
    }
    const [record] = await this.client('audit_events')
      .insert({
        id: uuidv4(),
        event_type_id: eventType.id,
        author_entity_ref: payload.authorEntityRef,
        target_entity_ref: payload.targetEntityRef,
        details: payload.details ? JSON.stringify(payload.details) : null,
      })
      .returning('*');

    return {
      id: record.id,
      eventType: eventType.name,
      sourcePlugin: eventType.source_plugin_id,
      authorEntityRef: record.author_entity_ref,
      targetEntityRef: record.target_entity_ref,
      details:
        typeof record.details === 'string'
          ? JSON.parse(record.details)
          : record.details,
      createdAt: record.created_at,
    };
  }

  async getAuditEvents(
    options: GetAuditEventsOptions,
  ): Promise<AuditEventsResult> {
    const {
      startDate,
      endDate,
      eventType,
      sourcePluginId,
      authorEntityRef,
      targetEntityRef,
      pageSize = 10,
      cursor,
    } = options;

    const query = this.client('audit_events')
      .join(
        'audit_event_types',
        'audit_events.event_type_id',
        'audit_event_types.id',
      )
      .select(
        'audit_events.id',
        'audit_events.author_entity_ref',
        'audit_events.target_entity_ref',
        'audit_events.details',
        'audit_events.created_at',
        'audit_event_types.name as event_type_name',
        'audit_event_types.source_plugin_id',
      );

    // Filters
    if (startDate) {
      query.where('audit_events.created_at', '>=', startDate);
    }
    if (endDate) {
      query.where('audit_events.created_at', '<=', endDate);
    }
    if (eventType) {
      query.where('audit_event_types.name', eventType);
    }
    if (sourcePluginId) {
      query.where('audit_event_types.source_plugin_id', sourcePluginId);
    }
    if (authorEntityRef) {
      query.where(
        'audit_events.author_entity_ref',
        'like',
        `%${authorEntityRef}%`,
      );
    }
    if (targetEntityRef) {
      query.where(
        'audit_events.target_entity_ref',
        'like',
        `%${targetEntityRef}%`,
      );
    }

    // Total count
    const countQuery = query
      .clone()
      .clearSelect()
      .count<{ count: string | number }[]>('* as count');
    const countResult = await countQuery;
    // countResult is array of objects, e.g. [{ count: '5' }] or [{ count: 5 }]
    const total =
      countResult && countResult[0]
        ? parseInt(String(countResult[0].count), 10)
        : 0;

    // Cursor pagination
    if (cursor) {
      try {
        const decoded = Buffer.from(cursor, 'base64').toString('utf-8');
        const [timestampStr, id] = decoded.split('|');
        if (timestampStr && id) {
          const timestamp = new Date(timestampStr);
          query.where(function () {
            this.where('audit_events.created_at', '<', timestamp).orWhere(
              function () {
                this.where('audit_events.created_at', '=', timestamp).andWhere(
                  'audit_events.id',
                  '<',
                  id,
                );
              },
            );
          });
        }
      } catch (e) {
        // Invalid cursor, ignore or throw? Ignoring for now to behave like first page, or could throw InputError
      }
    }

    // Order and Limit
    query.orderBy('audit_events.created_at', 'desc');
    query.orderBy('audit_events.id', 'desc');
    query.limit(pageSize + 1);

    const rows = await query;

    const hasNextPage = rows.length > pageSize;
    const results = hasNextPage ? rows.slice(0, pageSize) : rows;

    let nextKey: string | null = null;
    if (hasNextPage) {
      const lastItem = results[results.length - 1];
      const timestamp =
        lastItem.created_at instanceof Date
          ? lastItem.created_at.toISOString()
          : new Date(lastItem.created_at).toISOString();
      nextKey = Buffer.from(`${timestamp}|${lastItem.id}`).toString('base64');
    }

    const events: AuditEvent[] = results.map(row => ({
      id: row.id,
      eventType: row.event_type_name,
      sourcePlugin: row.source_plugin_id,
      authorEntityRef: row.author_entity_ref,
      targetEntityRef: row.target_entity_ref,
      details:
        typeof row.details === 'string' ? JSON.parse(row.details) : row.details,
      createdAt: row.created_at,
    }));

    return {
      events,
      total,
      nextKey,
    };
  }

  async getAuditEventTypes(
    options: GetAuditEventTypesOptions,
  ): Promise<AuditEventType[]> {
    const { sourcePluginId, eventType } = options;

    const query = this.client('audit_event_types').select('*');

    if (sourcePluginId) {
      query.where('source_plugin_id', sourcePluginId);
    }

    if (eventType) {
      query.where('name', eventType);
    }

    const result = await query;
    return result as AuditEventType[];
  }
}
