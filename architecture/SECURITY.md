# Security

The request path and the role matrix are also listed in the [API reference](../docs/API_REFERENCE.md). The [demonstration script](../docs/DEMONSTRATION.md) has the curl commands for a 401 and a 403.

The API Gateway is the only component that accepts a user JWT. Microservices accept the shared internal key and the identity headers the gateway sets.

## Login

1. `POST /api/auth/login` is public.
2. User service compares the password with bcrypt.
3. User service signs a JWT (`id`, `email`, `role`, `name`) and returns it only to the gateway.
4. The gateway sets an HttpOnly `token` cookie (`SameSite=Lax`, `Secure` only when `COOKIE_SECURE=true`) and responds with the user profile. The JSON body does not contain the token.
5. Remember-me uses a 7 day expiry. Otherwise the cookie lasts 12 hours.

Logout clears the cookie and records the session end in user service when that service is reachable.

## Enforcement

- Missing, expired, or invalid tokens receive `401`.
- A valid token for the wrong role receives `403`.
- Students cannot call `/api/admin/*`.
- Faculty cannot create or edit fee structures.
- Students can read only their own attendance. Faculty and admins mark attendance.
- Clients cannot supply `x-user-id` or `x-internal-key`. The gateway strips those headers and sets them from the verified token.
- Direct calls to a published service port fail the internal-key check, so bypassing the gateway does not skip authentication.
- Login is limited to 20 attempts per minute. Other gateway traffic is limited to 300 requests per minute.
- `JWT_SECRET`, `INTERNAL_API_KEY`, and database passwords come from environment variables. Kubernetes stores them in the `campus360-secrets` Secret. The browser bundle does not receive them.

`/api/auth/me` can fall back to the JWT claims if user service is down, so an already signed-in session can keep using the other services.

These values are lab defaults and are not suitable as production secrets:

- JWT secret: `campus360-demo-jwt-secret`
- Internal key: `campus360-internal-demo-key`
- Database password: `campus360_db_pass`
- RabbitMQ password: `campus360_mq_pass`
