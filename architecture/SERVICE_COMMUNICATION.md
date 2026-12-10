# Service communication

Request and response examples are in the [API reference](../docs/API_REFERENCE.md). The live demo steps are in the [demonstration script](../docs/DEMONSTRATION.md).

## Synchronous: Student Service to Attendance Service

The student dashboard does not calculate attendance itself.

```mermaid
sequenceDiagram
  participant UI as Frontend
  participant GW as API Gateway
  participant ST as Student Service
  participant AT as Attendance Service
  UI->>GW: GET /api/students/me/dashboard
  GW->>GW: verify JWT, set x-user-* and x-internal-key
  GW->>ST: GET /students/me/dashboard
  ST->>AT: GET /internal/attendance/STU001/summary
  AT-->>ST: percentage 87
  ST-->>GW: profile plus attendance
  GW-->>UI: 200
```

The call uses `ATTENDANCE_SERVICE_URL` and aborts after `ATTENDANCE_TIMEOUT_MS` (3000 ms). If the attendance service is down or slow, student service still returns the profile with:

```json
{ "available": false, "status": "temporarily_unavailable" }
```

The UI then shows "Temporarily unavailable" on the attendance card. Login, courses, fees, and complaints do not call the attendance service, so they keep working.

## Asynchronous: Fee Service to Notification Service

```mermaid
sequenceDiagram
  participant UI as Frontend
  participant GW as API Gateway
  participant Fee as Fee Service
  participant DB as fee_db
  participant MQ as RabbitMQ
  participant N as Notification Service
  participant NDB as notification_db
  UI->>GW: POST /api/fees/pay
  GW->>Fee: POST /fees/pay
  Fee->>DB: payment SUCCESS + outbox row
  Fee-->>UI: 201 success
  Fee->>MQ: PaymentSuccessful persistent
  MQ->>N: deliver payment.successful
  N->>NDB: insert notification if eventId is new
  N->>MQ: ack
```

The payment response does not wait for the notification service. If that service is stopped, the durable queue holds the message. When the consumer starts again it creates the notification and acknowledges the message.

### Event

```json
{
  "eventId": "uuid",
  "eventType": "PaymentSuccessful",
  "studentId": "STU001",
  "paymentId": "PAY001",
  "amount": 25000,
  "timestamp": "ISO-8601"
}
```

### Broker topology

- Exchange `campus360.events` (topic, durable)
- Queue `payment.successful` (durable, dead-lettered)
- Dead-letter exchange `campus360.dlx` and queue `payment.successful.dlq`
- Routing key `payment.successful`
- Messages are published with `persistent: true` and publisher confirms
- Consumer prefetch is 1
- A processing error increments `x-retry`. After 5 attempts the message is dead-lettered
- `eventId` is unique in `notification_db`, so a redelivery does not duplicate the notification

### Two different failures

| Failure | What happens |
| --- | --- |
| RabbitMQ is down at publish time | The payment stays `SUCCESS`. The outbox row stays unpublished and is retried every 5 seconds. |
| Notification service is down | The payment stays `SUCCESS`. RabbitMQ keeps the message until the consumer reconnects and acks it. |
| Consumer throws while processing | The message is retried up to 5 times, then moved to `payment.successful.dlq`. |
