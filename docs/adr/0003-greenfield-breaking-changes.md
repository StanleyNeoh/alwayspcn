# Allow breaking schema changes and test data loss during greenfield development

The application is a greenfield project and all current data is test data. Schema changes may break compatibility, and losing or recreating that data is acceptable; migrations or compatibility layers are not required solely to preserve it.

Before removing code, a model, a field, or an interface, check its callers, entry points, deployed versions, and saved data to understand what will be affected. Establish compatibility requirements for other contracts at the start of a change. Where breaking changes are allowed, remove redundant compatibility code rather than retaining legacy paths without a requirement.

Revisit this decision before the application holds data that must be preserved or makes a compatibility commitment to users or integrations.
