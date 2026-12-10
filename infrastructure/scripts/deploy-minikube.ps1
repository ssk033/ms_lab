$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path (Join-Path $PSScriptRoot "..\.."))

if (-not (Get-Command minikube -ErrorAction SilentlyContinue)) {
  $bundled = "C:\Program Files\Kubernetes\Minikube\minikube.exe"
  if (Test-Path $bundled) { $env:Path = "C:\Program Files\Kubernetes\Minikube;" + $env:Path }
}
if (-not (Get-Command minikube -ErrorAction SilentlyContinue)) {
  Write-Error "minikube is not installed. Install it with: winget install Kubernetes.minikube"
}
if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) {
  Write-Error "kubectl is not installed."
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Error "docker is not installed. Minikube on Windows loads images from Docker Desktop."
}

minikube start --cpus=4 --memory=6144 --driver=docker

$services = @(
  "user-service",
  "student-service",
  "attendance-service",
  "course-service",
  "fee-service",
  "notification-service",
  "complaint-service"
)

foreach ($service in $services) {
  docker build -f infrastructure/docker/service.Dockerfile --build-arg SERVICE_PATH=services/$service -t "campus360/${service}:1.0.0" .
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  minikube image load --daemon=true "campus360/${service}:1.0.0"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
docker build -f infrastructure/docker/gateway.Dockerfile -t campus360/api-gateway:1.0.0 .
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
minikube image load --daemon=true campus360/api-gateway:1.0.0
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
docker build -f infrastructure/docker/frontend.Dockerfile -t campus360/frontend:1.0.0 .
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
minikube image load --daemon=true campus360/frontend:1.0.0
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

kubectl apply -k infrastructure/kubernetes
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
kubectl rollout status deployment/user-service -n campus360 --timeout=240s
kubectl rollout status deployment/api-gateway -n campus360 --timeout=240s
kubectl rollout status deployment/frontend -n campus360 --timeout=240s
kubectl get pods -n campus360

Write-Host ""
Write-Host "Frontend:  minikube service frontend -n campus360 --url"
Write-Host "Gateway:   minikube service api-gateway -n campus360 --url"
Write-Host "NodePorts: frontend 30030, api-gateway 30080 on the minikube IP"
Write-Host "Demo login: student@campus360.com / faculty@campus360.com / admin@campus360.com  password Campus@123"
