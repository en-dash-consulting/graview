# n8n-nodes-graview

## 0.1.1

### Patch Changes

- 0bf13ff: A Graview node for n8n. The Graview Trigger starts a workflow on a new message, a record added or changed, or a record's field reaching a value: it makes its own webhook on the host when the workflow is turned on and removes it when it is turned off, starts the workflow only for a delivery signed with its secret, once however often the host sends it, and drops a change older than one it already took. The Graview node finds records, runs one of the app's acts with its arguments read from the app's own act schemas, and posts a message. It signs in to Graview Cloud with OAuth2, or to any host, `graview serve` among them, with its address and a token.
  
  Compatibility: unchanged for every host of the framework. This is a new package with its own version, and nothing in `@graview/*` depends on it.
