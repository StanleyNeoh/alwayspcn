# Coordinate plugin actions through the map shell

Plugins can be disabled, lose data or run on different platforms, so direct calls into another plugin’s internals would make each caller responsible for those changes. Plugins declare capabilities and request actions through the shell, which coordinates access, activation and presentation while the provider owns its behavior. Declarations guide authorisation checks but cannot isolate trusted code running in the same process.
