# Implement mapping and routing entirely as plugins

AlwaysPCN opens on a map, which could otherwise lead the shell to acquire renderer dependencies and special routes for first-party features. Mapping and routing ship as separate local plugins using the same public interfaces available to any plugin, including for server handlers and platform services. The shell hosts a configured default workspace and mediates capabilities under [ADR 0008](0008-mediate-plugin-capabilities.md), while plugins own their feature behavior.

When a feature exposes a missing capability, add the smallest reusable public interface driven by a failing consumer test. Keep feature-specific contracts with the provider. Registering a replacement provider must require no changes to the shell or to consumers using the same contract.
