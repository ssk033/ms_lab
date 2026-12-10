#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

command -v minikube >/dev/null || { echo "minikube is not installed"; exit 1; }
command -v kubectl >/dev/null || { echo "kubectl is not installed"; exit 1; }
command -v docker >/dev/null || { echo "docker is not installed"; exit 1; }

minikube start --cpus=4 --memory=6144 --driver=docker

services=(
  user-service
  student-service
  attendance-service
  course-service
  fee-service
  notification-service
  complaint-service
)

for service in "${services[@]}"; do
  docker build -f infrastructure/docker/service.Dockerfile --build-arg SERVICE_PATH="services/${service}" -t "campus360/${service}:1.0.0" .
  minikube image load --daemon=true "campus360/${service}:1.0.0"
done
docker build -f infrastructure/docker/gateway.Dockerfile -t campus360/api-gateway:1.0.0 .
minikube image load --daemon=true campus360/api-gateway:1.0.0
docker build -f infrastructure/docker/frontend.Dockerfile -t campus360/frontend:1.0.0 .
minikube image load --daemon=true campus360/frontend:1.0.0

kubectl apply -k infrastructure/kubernetes
kubectl rollout status deployment/user-service -n campus360 --timeout=240s
kubectl rollout status deployment/api-gateway -n campus360 --timeout=240s
kubectl rollout status deployment/frontend -n campus360 --timeout=240s
kubectl get pods -n campus360

echo
echo "Frontend:  minikube service frontend -n campus360 --url"
echo "Gateway:   minikube service api-gateway -n campus360 --url"
echo "NodePorts: frontend 30030, api-gateway 30080 on the minikube IP"
echo "Demo login: student@campus360.com / faculty@campus360.com / admin@campus360.com  password Campus@123"
