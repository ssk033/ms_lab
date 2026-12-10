# CAMPUS360 documentation

Start with the project [README](../README.md) for the lab overview and the 20-mark rubric. Use the pages below when you need the working detail.

| Document | What it answers |
| --- | --- |
| [Run the project](RUN.md) | Stop localhost, start the full stack, or start each service in its own terminal |
| [User guide](USER_GUIDE.md) | How to sign in and what each role can do on each screen |
| [Demonstration script](DEMONSTRATION.md) | Exact clicks and commands for the five evaluation criteria |
| [API reference](API_REFERENCE.md) | Every gateway route, who may call it, and the request body |
| [Architecture](../architecture/ARCHITECTURE.md) | Service boundaries, ports, and how a request moves |
| [Database design](../architecture/DATABASE_DESIGN.md) | One database per service, with columns |
| [Service communication](../architecture/SERVICE_COMMUNICATION.md) | The attendance REST call and the payment event |
| [Security](../architecture/SECURITY.md) | JWT, cookies, roles, and the internal key |
| [Deployment](../architecture/DEPLOYMENT.md) | Docker Compose, Minikube, probes, and restore commands |

The browser never calls a microservice port. It calls the Next.js app, which proxies `/api/*` to the API Gateway. The gateway checks the JWT, then forwards the call with an internal key.
