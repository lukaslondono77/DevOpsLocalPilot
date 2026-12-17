# Distributed Systems: Transactional Outbox & Dual-Write Prevention

> Open-Source Architectural Reference Guide (MIT License)

## Problem: The Dual-Write Hazard
In event-driven microservices, updating a relational database (e.g., PostgreSQL) and publishing an event to a message broker (e.g., Kafka, RabbitMQ, Amazon SQS) in two separate network calls is not atomic. If the application crashes or the network fails between the database commit and the broker publish, the system enters an inconsistent state (lost events or phantom events).

## Solution: Transactional Outbox Pattern
As popularized in distributed data systems literature (including Martin Kleppmann's work on data-intensive applications and reliable stream processing):

1. **Single Local ACID Transaction:** Write both the business entity mutation and an immutable event record to an `outbox_events` table within the **same database transaction**.
2. **Asynchronous Event Relay / CDC:** A separate publisher worker (polling the outbox table or tailing the database write-ahead log via Change Data Capture tools such as Debezium) reads committed outbox rows and publishes them to the message broker.
3. **At-Least-Once Delivery + Idempotent Consumers:** Because relays may retry on transient failures, downstream consumers must deduplicate events using a unique `event_id` (idempotency key) to achieve effectively-once processing.

## Key Engineering Tradeoffs
- **Guarantee:** Eliminates dual-write inconsistency without distributed two-phase commit (2PC).
- **Operational Requirement:** Requires outbox table retention/pruning and idempotent consumer handlers.
