# Run CAMPUS360

Use the VS Code terminal (Git Bash) at the project root.

```bash
cd /d/mslab
```

UI: http://localhost:3010  
Password for every account: `Campus@123`

| Role | Email |
| --- | --- |
| Student | student@campus360.com |
| Faculty | faculty@campus360.com |
| Admin | admin@campus360.com |

Do not run Docker Compose and the Minikube port forwards at the same time. Both want ports 3010 and 8080.

## 1. Start Minikube and open the app

```bash
minikube start
kubectl get pods -n campus360
```

Every pod should be `Running` and `1/1`. If the namespace is missing, use section 2.

The cluster IP does not open from this PC. Use two terminals and leave both running.

Terminal 1:

```bash
kubectl port-forward -n campus360 svc/frontend 3010:3000
```

Terminal 2:

```bash
kubectl port-forward -n campus360 svc/api-gateway 8080:8080
```

When each says `Forwarding from 127.0.0.1`, open http://localhost:3010.

If a forward says the port is already in use:

```bash
netstat -ano | grep ':3010'
taskkill //F //PID <pid>
```

Use `:8080` the same way for the gateway. Do not kill the program on port 3000.

Stop the cluster when you are done:

```bash
minikube stop
```

## 2. Deploy or rebuild

Run this the first time, or after you change service code. The path must use a forward slash.

```bash
cd /d/mslab
powershell.exe -File infrastructure/scripts/deploy-minikube.ps1
kubectl get pods -n campus360
```

Then do the two port forwards from section 1.

## 3. Commands to show your teacher

Keep the two port forwards running in their own terminals. Run these in a third terminal.

Pods, services, and deployments:

```bash
kubectl get pods -n campus360
kubectl get svc -n campus360
kubectl get deploy -n campus360
```

Seven databases. Each service has its own pod: `user-db`, `student-db`, `attendance-db`, `course-db`, `fee-db`, `notification-db`, `complaint-db`.

```bash
kubectl exec -n campus360 deploy/user-db -- psql -U campus360 -d user_db -c "\dt"
kubectl exec -n campus360 deploy/fee-db -- psql -U campus360 -d fee_db -c "\dt"
```

Synchronous call. Sign in as the student and open the dashboard first (attendance shows 87%), then:

```bash
kubectl logs deployment/student-service -n campus360 --tail 20
```

Look for `Synchronous call: student-service -> attendance-service summary for STU001`.

Asynchronous event. On the Fees page, pay a pending amount, then:

```bash
kubectl logs deployment/fee-service -n campus360 --tail 20
kubectl logs deployment/notification-service -n campus360 --tail 20
```

Look for `Published PaymentSuccessful` and `Consumed PaymentSuccessful` with the same id. Then open Notifications in the UI.

Resilience. Attendance goes down. The dashboard still loads. The attendance card says it is temporarily unavailable. Courses and fees still open.

```bash
kubectl scale deployment attendance-service -n campus360 --replicas=0
kubectl get pods -n campus360
```

Put it back:

```bash
kubectl scale deployment attendance-service -n campus360 --replicas=1
kubectl get pods -n campus360
```

Gateway authentication. With no login cookie this returns 401:

```bash
curl -i http://127.0.0.1:8080/api/students/me
```

Sign in through http://localhost:3010. The page works only after the gateway accepts the session.

## 4. Docker Compose instead of Minikube

Stop the port forwards with Ctrl+C first.

```bash
cd /d/mslab
docker compose up --build -d
docker compose ps
```

Open http://localhost:3010.

Logs:

```bash
docker compose logs student-service --tail 20
docker compose logs fee-service --tail 20
docker compose logs notification-service --tail 20
```

Resilience:

```bash
docker stop campus360-attendance-service
docker start campus360-attendance-service
```

Stop the stack:

```bash
docker compose down
```
