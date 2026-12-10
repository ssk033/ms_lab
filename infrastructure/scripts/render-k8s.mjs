import fs from 'fs';
import path from 'path';

const root = path.resolve('infrastructure/kubernetes');
const ns = 'campus360';
const services = [
  { name: 'user-service', port: 4001, db: 'user_db', dbHost: 'user-db' },
  { name: 'student-service', port: 4002, db: 'student_db', dbHost: 'student-db', extra: { ATTENDANCE_SERVICE_URL: 'http://attendance-service:4003', ATTENDANCE_TIMEOUT_MS: '3000' } },
  { name: 'attendance-service', port: 4003, db: 'attendance_db', dbHost: 'attendance-db' },
  { name: 'course-service', port: 4004, db: 'course_db', dbHost: 'course-db' },
  { name: 'fee-service', port: 4005, db: 'fee_db', dbHost: 'fee-db', rabbit: true },
  { name: 'notification-service', port: 4006, db: 'notification_db', dbHost: 'notification-db', rabbit: true },
  { name: 'complaint-service', port: 4007, db: 'complaint_db', dbHost: 'complaint-db' },
];

function write(relative, content) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content.replace(/^\n/, ''));
}

write('namespace.yaml', `
apiVersion: v1
kind: Namespace
metadata:
  name: ${ns}
  labels:
    app.kubernetes.io/name: campus360
`);

write('secrets/secrets.yaml', `
apiVersion: v1
kind: Secret
metadata:
  name: campus360-secrets
  namespace: ${ns}
type: Opaque
stringData:
  JWT_SECRET: campus360-demo-jwt-secret
  INTERNAL_API_KEY: campus360-internal-demo-key
  POSTGRES_USER: campus360
  POSTGRES_PASSWORD: campus360_db_pass
  RABBITMQ_DEFAULT_USER: campus360
  RABBITMQ_DEFAULT_PASS: campus360_mq_pass
`);

const configData = {
  CORS_ORIGIN: 'http://localhost:3000',
  SEED_ON_START: 'true',
  UPSTREAM_TIMEOUT_MS: '8000',
  HEALTH_TIMEOUT_MS: '2500',
  ATTENDANCE_TIMEOUT_MS: '3000',
  USER_SERVICE_URL: 'http://user-service:4001',
  STUDENT_SERVICE_URL: 'http://student-service:4002',
  ATTENDANCE_SERVICE_URL: 'http://attendance-service:4003',
  COURSE_SERVICE_URL: 'http://course-service:4004',
  FEE_SERVICE_URL: 'http://fee-service:4005',
  NOTIFICATION_SERVICE_URL: 'http://notification-service:4006',
  COMPLAINT_SERVICE_URL: 'http://complaint-service:4007',
  RABBITMQ_URL: 'amqp://campus360:campus360_mq_pass@rabbitmq:5672',
  RABBITMQ_MANAGEMENT_URL: 'http://rabbitmq:15672',
  RABBITMQ_USER: 'campus360',
  RABBITMQ_PASSWORD: 'campus360_mq_pass',
  API_GATEWAY_URL: 'http://api-gateway:8080',
};

write('configmaps/configmap.yaml', `
apiVersion: v1
kind: ConfigMap
metadata:
  name: campus360-config
  namespace: ${ns}
data:
${Object.entries(configData).map(([key, value]) => `  ${key}: "${value}"`).join('\n')}
`);

write('databases/postgres.yaml', services.map((service) => `
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: ${service.dbHost}-pvc
  namespace: ${ns}
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${service.dbHost}
  namespace: ${ns}
  labels:
    app: ${service.dbHost}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${service.dbHost}
  template:
    metadata:
      labels:
        app: ${service.dbHost}
    spec:
      containers:
        - name: postgres
          image: postgres:16-alpine
          ports:
            - containerPort: 5432
          env:
            - name: POSTGRES_USER
              valueFrom:
                secretKeyRef:
                  name: campus360-secrets
                  key: POSTGRES_USER
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: campus360-secrets
                  key: POSTGRES_PASSWORD
            - name: POSTGRES_DB
              value: ${service.db}
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
          readinessProbe:
            exec:
              command: ["pg_isready", "-U", "campus360", "-d", "${service.db}"]
            initialDelaySeconds: 5
            periodSeconds: 10
          livenessProbe:
            exec:
              command: ["pg_isready", "-U", "campus360", "-d", "${service.db}"]
            initialDelaySeconds: 20
            periodSeconds: 20
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              cpu: 300m
              memory: 256Mi
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: ${service.dbHost}-pvc
---
apiVersion: v1
kind: Service
metadata:
  name: ${service.dbHost}
  namespace: ${ns}
spec:
  selector:
    app: ${service.dbHost}
  ports:
    - name: postgres
      port: 5432
      targetPort: 5432
`).join('\n---\n'));

write('rabbitmq/rabbitmq.yaml', `
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: rabbitmq-pvc
  namespace: ${ns}
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: rabbitmq
  namespace: ${ns}
  labels:
    app: rabbitmq
spec:
  replicas: 1
  selector:
    matchLabels:
      app: rabbitmq
  template:
    metadata:
      labels:
        app: rabbitmq
    spec:
      containers:
        - name: rabbitmq
          image: rabbitmq:3.13-management-alpine
          ports:
            - containerPort: 5672
            - containerPort: 15672
          env:
            - name: RABBITMQ_DEFAULT_USER
              valueFrom:
                secretKeyRef:
                  name: campus360-secrets
                  key: RABBITMQ_DEFAULT_USER
            - name: RABBITMQ_DEFAULT_PASS
              valueFrom:
                secretKeyRef:
                  name: campus360-secrets
                  key: RABBITMQ_DEFAULT_PASS
          volumeMounts:
            - name: data
              mountPath: /var/lib/rabbitmq
          readinessProbe:
            exec:
              command: ["rabbitmq-diagnostics", "-q", "ping"]
            initialDelaySeconds: 30
            periodSeconds: 15
            timeoutSeconds: 10
            failureThreshold: 6
          livenessProbe:
            exec:
              command: ["rabbitmq-diagnostics", "-q", "ping"]
            initialDelaySeconds: 60
            periodSeconds: 20
            timeoutSeconds: 10
            failureThreshold: 6
          resources:
            requests:
              cpu: 50m
              memory: 128Mi
            limits:
              cpu: 400m
              memory: 400Mi
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: rabbitmq-pvc
---
apiVersion: v1
kind: Service
metadata:
  name: rabbitmq
  namespace: ${ns}
spec:
  selector:
    app: rabbitmq
  ports:
    - name: amqp
      port: 5672
      targetPort: 5672
    - name: management
      port: 15672
      targetPort: 15672
`);

function deploymentEnv(service) {
  const lines = [
    `            - name: PORT\n              value: "${service.port}"`,
    `            - name: SERVICE_NAME\n              value: ${service.name}`,
    `            - name: DATABASE_URL\n              value: postgresql://campus360:campus360_db_pass@${service.dbHost}:5432/${service.db}`,
    `            - name: JWT_SECRET\n              valueFrom:\n                secretKeyRef:\n                  name: campus360-secrets\n                  key: JWT_SECRET`,
    `            - name: INTERNAL_API_KEY\n              valueFrom:\n                secretKeyRef:\n                  name: campus360-secrets\n                  key: INTERNAL_API_KEY`,
    `            - name: SEED_ON_START\n              valueFrom:\n                configMapKeyRef:\n                  name: campus360-config\n                  key: SEED_ON_START`,
  ];
  if (service.extra) {
    for (const [key, value] of Object.entries(service.extra)) lines.push(`            - name: ${key}\n              value: "${value}"`);
  }
  if (service.rabbit) {
    lines.push(`            - name: RABBITMQ_URL\n              valueFrom:\n                configMapKeyRef:\n                  name: campus360-config\n                  key: RABBITMQ_URL`);
  }
  return lines.join('\n');
}

for (const service of services) {
  write(`deployments/${service.name}.yaml`, `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${service.name}
  namespace: ${ns}
  labels:
    app: ${service.name}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${service.name}
  template:
    metadata:
      labels:
        app: ${service.name}
    spec:
      containers:
        - name: ${service.name}
          image: campus360/${service.name}:1.0.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: ${service.port}
          env:
${deploymentEnv(service)}
          readinessProbe:
            httpGet:
              path: /health/ready
              port: ${service.port}
            initialDelaySeconds: 15
            periodSeconds: 10
            timeoutSeconds: 3
          livenessProbe:
            httpGet:
              path: /health/live
              port: ${service.port}
            initialDelaySeconds: 30
            periodSeconds: 20
            timeoutSeconds: 3
          resources:
            requests:
              cpu: 50m
              memory: 128Mi
            limits:
              cpu: 400m
              memory: 384Mi
`);
  write(`services/${service.name}.yaml`, `
apiVersion: v1
kind: Service
metadata:
  name: ${service.name}
  namespace: ${ns}
spec:
  selector:
    app: ${service.name}
  ports:
    - name: http
      port: ${service.port}
      targetPort: ${service.port}
`);
}

write('deployments/api-gateway.yaml', `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api-gateway
  namespace: ${ns}
  labels:
    app: api-gateway
spec:
  replicas: 1
  selector:
    matchLabels:
      app: api-gateway
  template:
    metadata:
      labels:
        app: api-gateway
    spec:
      containers:
        - name: api-gateway
          image: campus360/api-gateway:1.0.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 8080
          env:
            - name: PORT
              value: "8080"
            - name: JWT_SECRET
              valueFrom:
                secretKeyRef: { name: campus360-secrets, key: JWT_SECRET }
            - name: INTERNAL_API_KEY
              valueFrom:
                secretKeyRef: { name: campus360-secrets, key: INTERNAL_API_KEY }
            - name: CORS_ORIGIN
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: CORS_ORIGIN }
            - name: USER_SERVICE_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: USER_SERVICE_URL }
            - name: STUDENT_SERVICE_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: STUDENT_SERVICE_URL }
            - name: ATTENDANCE_SERVICE_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: ATTENDANCE_SERVICE_URL }
            - name: COURSE_SERVICE_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: COURSE_SERVICE_URL }
            - name: FEE_SERVICE_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: FEE_SERVICE_URL }
            - name: NOTIFICATION_SERVICE_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: NOTIFICATION_SERVICE_URL }
            - name: COMPLAINT_SERVICE_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: COMPLAINT_SERVICE_URL }
            - name: RABBITMQ_MANAGEMENT_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: RABBITMQ_MANAGEMENT_URL }
            - name: RABBITMQ_USER
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: RABBITMQ_USER }
            - name: RABBITMQ_PASSWORD
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: RABBITMQ_PASSWORD }
            - name: UPSTREAM_TIMEOUT_MS
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: UPSTREAM_TIMEOUT_MS }
            - name: HEALTH_TIMEOUT_MS
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: HEALTH_TIMEOUT_MS }
          readinessProbe:
            httpGet: { path: /health/ready, port: 8080 }
            initialDelaySeconds: 5
            periodSeconds: 10
          livenessProbe:
            httpGet: { path: /health/live, port: 8080 }
            initialDelaySeconds: 15
            periodSeconds: 20
          resources:
            requests: { cpu: 50m, memory: 64Mi }
            limits: { cpu: 300m, memory: 256Mi }
`);

write('services/api-gateway.yaml', `
apiVersion: v1
kind: Service
metadata:
  name: api-gateway
  namespace: ${ns}
spec:
  type: NodePort
  selector:
    app: api-gateway
  ports:
    - name: http
      port: 8080
      targetPort: 8080
      nodePort: 30080
`);

write('deployments/frontend.yaml', `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: frontend
  namespace: ${ns}
  labels:
    app: frontend
spec:
  replicas: 1
  selector:
    matchLabels:
      app: frontend
  template:
    metadata:
      labels:
        app: frontend
    spec:
      containers:
        - name: frontend
          image: campus360/frontend:1.0.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
          env:
            - name: API_GATEWAY_URL
              valueFrom:
                configMapKeyRef: { name: campus360-config, key: API_GATEWAY_URL }
            - name: HOSTNAME
              value: 0.0.0.0
            - name: PORT
              value: "3000"
          readinessProbe:
            httpGet: { path: /login, port: 3000 }
            initialDelaySeconds: 10
            periodSeconds: 10
          livenessProbe:
            httpGet: { path: /login, port: 3000 }
            initialDelaySeconds: 20
            periodSeconds: 20
          resources:
            requests: { cpu: 50m, memory: 128Mi }
            limits: { cpu: 400m, memory: 384Mi }
`);

write('services/frontend.yaml', `
apiVersion: v1
kind: Service
metadata:
  name: frontend
  namespace: ${ns}
spec:
  type: NodePort
  selector:
    app: frontend
  ports:
    - name: http
      port: 3000
      targetPort: 3000
      nodePort: 30030
`);

const resources = [
  'namespace.yaml',
  'secrets/secrets.yaml',
  'configmaps/configmap.yaml',
  'databases/postgres.yaml',
  'rabbitmq/rabbitmq.yaml',
  ...services.flatMap((service) => [`deployments/${service.name}.yaml`, `services/${service.name}.yaml`]),
  'deployments/api-gateway.yaml',
  'services/api-gateway.yaml',
  'deployments/frontend.yaml',
  'services/frontend.yaml',
];

write('kustomization.yaml', `
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: ${ns}
resources:
${resources.map((item) => `  - ${item}`).join('\n')}
`);

console.log('kubernetes manifests rendered');
