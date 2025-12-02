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

/**
 * Migration to create cluster_deployments table for environment variables search
 * This table stores deployment information with environment variables as JSON
 * Uses cluster-info schema for better organization (PostgreSQL only)
 *
 * Compatible with both PostgreSQL and SQLite
 */

exports.up = async function up(knex) {
  // const isPostgres = knex.client.config.client === 'pg';
  // const schemaName = 'audit-events';
  // const auditEventTypesTableName = 'audit_event_types';
  // const auditEventsTableName = 'audit_events';

  // // Create schema only for PostgreSQL (SQLite doesn't support schemas)
  // if (isPostgres) {
  //   await knex.raw(`CREATE SCHEMA IF NOT EXISTS ??`, [schemaName]);
  // }

  // // Create table - use schema for PostgreSQL, no schema for SQLite
  // const schema = isPostgres ? knex.schema.withSchema(schemaName) : knex.schema;

  await knex.schema
    .createTable('audit_event_types', table => {
      table.uuid('id').primary().notNullable();
      table.string('name', 255).notNullable();
      table.string('description', 255).notNullable();
      table.string('source_plugin_id', 255).notNullable();
    })
    .createTable('audit_events', table => {
      table.uuid('id').primary().notNullable();
      table
        .uuid('event_type_id')
        .references('id')
        .inTable('audit_event_types')
        .notNullable();
      table.string('author_entity_ref', 255).notNullable();
      table.string('target_entity_ref', 255).notNullable();
      table.json('details');
      table.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function down(knex) {
  const isPostgres = knex.client.config.client === 'pg';
  const schemaName = 'audit-events';
  const auditEventTypesTableName = 'audit_event_types';
  const auditEventsTableName = 'audit_events';

  // Drop table - use schema for PostgreSQL, no schema for SQLite
  const schema = isPostgres ? knex.schema.withSchema(schemaName) : knex.schema;

  await schema.dropTableIfExists(auditEventTypesTableName);
  await schema.dropTableIfExists(auditEventsTableName);

  // Note: We don't drop the schema itself as other tables might use it in the future
  // If you want to drop the schema completely, uncomment the line below:
  // if (isPostgres) {
  //   await knex.raw(`DROP SCHEMA IF EXISTS ?? CASCADE`, [schemaName]);
  // }
};
