# Deployment

Screen-by-screen use of the running system is in the [user guide](../docs/USER_GUIDE.md). The evaluation order is in the [demonstration script](../docs/DEMONSTRATION.md).

## Local Docker Compose

The click-by-click command list, including one terminal per service, is in [docs/RUN.md](../docs/RUN.md).

From the repository root:

```bash
docker compose up --build -d
```

The UI is published on **http://localhost:3010**. Port 3000 is left free because another local project may already use it. The gateway is **http://localhost:8080**. RabbitMQ management is **http://localhost:15672** (`campus360` / `campus360_mq_pass`).

| Host port | Container |
| --- | --- |
| 3010 | frontend (container port 3000) |
| 8080 | api-gateway |
| 4001–4007 | user, student, attendance, course, fee, notification, complaint |
| 54321–54327 | the seven PostgreSQL instances |
| 5672 / 15672 | RabbitMQ |

On first start each service applies its Prisma migration and seeds demo data. Later starts skip seeding when the tables already contain rows.

```bash
docker compose ps
docker compose logs -f student-service fee-service notification-service
node tests/integration.mjs
```

Stop the stack with `docker compose down`. Add `-v` only when you intend to delete the database volumes.

## Minikube

Manifests live in `infrastructure/kubernetes` and target the namespace `campus360`. Images are `campus360/<name>:1.0.0` with `imagePullPolicy: IfNotPresent`. They are not the Compose tags (`campus360-<name>:latest`), so they must be built inside the Minikube Docker daemon.

On this Windows machine Minikube 1.39 uses containerd, so images are built by Docker Desktop and loaded with `minikube image load`. The cluster IP is not reachable from the host. Use `kubectl port-forward` as written in [docs/RUN.md](../docs/RUN.md). From Git Bash, pass the script path with forward slashes.

```bash
minikube start --cpus=4 --memory=6144 --driver=docker
eval "$(minikube -p minikube docker-env)"   # PowerShell: minikube docker-env --shell powershell | Invoke-Expression

docker build -f infrastructure/docker/service.Dockerfile --build-arg SERVICE_PATH=services/user-service -t campus360/user-service:1.0.0 .
# repeat for student, attendance, course, fee, notification, complaint
docker build -f infrastructure/docker/gateway.Dockerfile -t campus360/api-gateway:1.0.0 .
docker build -f infrastructure/docker/frontend.Dockerfile -t campus360/frontend:1.0.0 .

kubectl apply -k infrastructure/kubernetes
kubectl get pods -n campus360
minikube service frontend -n campus360 --url
minikube service api-gateway -n campus360 --url
```

`infrastructure/scripts/deploy-minikube.ps1` and `deploy-minikube.sh` run that sequence. Pods migrate and seed themselves because `SEED_ON_START=true`.

Frontend NodePort is **30030**. Gateway NodePort is **30080**.

Every deployment has a liveness probe on `/health/live` and a readiness probe on `/health/ready`. Databases and RabbitMQ use persistent volume claims.

## Resilience on Minikube

```bash
kubectl scale deployment attendance-service -n campus360 --replicas=0
```

Reload the student dashboard. Profile, courses, fees, and complaints still load. Attendance shows "Temporarily unavailable". The admin System Health page marks Attendance Service down. Restore it with:

```bash
kubectl scale deployment attendance-service -n campus360 --replicas=1
```

The same idea on Compose, which was executed in this environment:

```bash
docker stop campus360-attendance-service
# dashboard still returns the student profile with attendance.available = false
docker start campus360-attendance-service
```

## Inspect

```bash
kubectl get pods,svc,pvc -n campus360
kubectl logs deployment/fee-service -n campus360
kubectl logs deployment/notification-service -n campus360
```
