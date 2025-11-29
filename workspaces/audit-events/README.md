# [Backstage](https://backstage.io)

# audit-events

This workspace contains plugins designed to provide a seamless way of registering relevant write events, particularly for companies with strict audit requirements. These plugins are also valuable when there is a need to use admin users in external systems to perform write actions, as they make it possible to retain information on who performed a given action.

The plugin provides an `AuditService` that can be imported into backends seamlessly using the `AuditServiceRef`. All events registered via this service reference are persisted in the database and can be viewed by users listed as authors in the configurations.

## Plugins

- \[plugin-backend](./plugins/plugin-backend/README): Backend plugin that provides...

## Getting Started

To start the app, run:

```sh
yarn install
yarn start
```

To generate knip reports for this app, run:

```sh
yarn backstage-repo-tools knip-reports
```
