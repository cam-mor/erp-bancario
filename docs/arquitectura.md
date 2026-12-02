# Arquitectura del ERP Bancario Integral Cloud

## 1. Principios

1. **Clean Architecture**: el dominio (entidades y reglas de negocio) no depende de frameworks, bases de datos ni HTTP.
   Las dependencias apuntan hacia adentro; la infraestructura implementa puertos definidos por el dominio y la aplicación.
2. **Dominios independientes** (descomposición funcional del PDF): cada dominio es un microservicio con su propio
   modelo y almacenamiento, desplegable y escalable por separado.
3. **Integración por servicios y eventos transaccionales**: REST para lo que exige respuesta inmediata;
   eventos de dominio para propagar hechos de negocio (contabilidad, riesgos, auditoría).
4. **Cloud First / Cloud Native**: contenedores sobre Kubernetes administrado, servicios gestionados de datos,
   infraestructura como código y observabilidad desde el diseño.

## 2. Capas de Clean Architecture

```
            ┌──────────────────────────────────────────────┐
            │ 4. Frameworks & Drivers                      │
            │    Express · main.ts · Docker · Kubernetes   │
            │  ┌────────────────────────────────────────┐  │
            │  │ 3. Adaptadores de interfaz             │  │
            │  │    interfaces/http (controllers)       │  │
            │  │    infrastructure (repos, gateways,    │  │
            │  │    HttpEventPublisher)                 │  │
            │  │  ┌──────────────────────────────────┐  │  │
            │  │  │ 2. Casos de uso (application)    │  │  │
            │  │  │    AbrirCuenta, EvaluarCredito…  │  │  │
            │  │  │  ┌────────────────────────────┐  │  │  │
            │  │  │  │ 1. Entidades (domain)      │  │  │  │
            │  │  │  │  Cliente, Cuenta, Cdt,     │  │  │  │
            │  │  │  │  Credito, Asiento, Alerta  │  │  │  │
            │  │  │  └────────────────────────────┘  │  │  │
            │  │  └──────────────────────────────────┘  │  │
            │  └────────────────────────────────────────┘  │
            └──────────────────────────────────────────────┘
```

| Concepto | Implementación en el prototipo |
|---|---|
| Entidades / agregados | `Cliente`, `Cuenta`, `Cdt`, `Credito`, `Asiento`, `Alerta`, `RegistroAuditoria` |
| Servicios de dominio | `generarPlanPagos` (sistema francés), `calcularScore`, `screening`, `asientoParaEvento`, `CadenaAuditoria` |
| Puertos de salida | `*Repository`, `ClientesGateway`, `RiesgosGateway`, `CaptacionGateway`, `EventPublisher`, `Hasher` |
| Adaptadores | `InMemory*Repository`, `Http*Gateway`, `HttpEventPublisher`, `Sha256Hasher` |
| Puertos de entrada | Clases de caso de uso con `execute()` |
| Composition root | `src/main.ts` de cada servicio |

## 3. Dominios y responsabilidades

| Dominio | Servicio | Reglas de negocio destacadas |
|---|---|---|
| Clientes (CRM) | `clientes` | Empresa ⇒ NIT; KYC obligatorio antes de adquirir productos; screening contra listas restrictivas |
| Captación | `captacion` | Sin sobregiro en ahorro; cupo de sobregiro en corriente; GMF 4x1000; intereses EA; CDT ≥ $500.000, 90–1800 días, tabla de tasas por plazo, retención 4%, redención solo al vencimiento |
| Colocación | `colocacion` | Límites de monto y plazo por producto; cuota fija (francés); aprobación con score ≥ 600 y cuota ≤ 40% de ingresos; desembolso solo si está aprobado y a cuenta del titular |
| Riesgos | `riesgos` | Scoring explicable 300–900; AML: efectivo ≥ $10M (reporte UIAF) y ≥ $50M (alto); fraude: transferencias ≥ $20M |
| Gestión financiera | `contabilidad` | Partida doble (débitos = créditos), PUC simplificado, contabilización idempotente por evento, balance de comprobación |
| Auditoría | `auditoria` | Bitácora append-only con cadena SHA-256; detección de alteraciones |
| Seguridad / integración | `api-gateway`, `event-broker` | RBAC por rol y método, rate limiting, correlation-id, bloqueo de rutas internas; entrega at-least-once con reintentos |

## 4. Eventos de dominio

| Evento | Productor | Consumidores |
|---|---|---|
| `ClienteRegistrado`, `ClienteActualizado`, `KycVerificado` | clientes | auditoría |
| `CuentaAbierta`, `DepositoRealizado`, `RetiroRealizado`, `TransferenciaRealizada`, `InteresesLiquidados` | captación | contabilidad, riesgos, auditoría |
| `CdtConstituido`, `CdtRedimido` | captación | contabilidad, auditoría |
| `CreditoSolicitado`, `CreditoAprobado`, `CreditoRechazado`, `CreditoDesembolsado`, `CuotaPagada` | colocación | contabilidad, riesgos, auditoría |

Formato común (`packages/shared/src/domain/events.ts`): `id, type, source, aggregateId, occurredAt, actor, payload`.

## 5. Mapeo a la arquitectura de infraestructura Cloud (AWS)

| Capa (PDF) | Componente esperado | Implementación |
|---|---|---|
| Cloud Network | VPC, subredes, VPN, conectividad privada | `terraform-aws-modules/vpc` (3 AZ, subredes pública/app/datos, flow logs) + VPN site-to-site a las 5 oficinas |
| Seguridad perimetral | WAF, Firewall, DDoS | AWS WAF (reglas OWASP + rate limit) asociado al ALB; Shield Standard; NetworkPolicy en el clúster |
| Balanceo | Load Balancer, API Gateway | ALB (Ingress) + `api-gateway` |
| Aplicaciones | Microservicios, contenedores, Kubernetes | Amazon EKS, Deployments con HPA y spread por zona |
| Servidores | VMs y servicios administrados | Node groups administrados de EKS (m6i) |
| Bases de datos | RDBMS, NoSQL, caché | Aurora PostgreSQL Multi-AZ (Core Banking), DynamoDB (expedientes digitales), ElastiCache Redis — cifrado KMS |
| Integración | API Management, Event Streaming | API Gateway + Amazon MSK (Kafka); en el prototipo `event-broker` |
| Data Lake | Object Storage, Lakehouse | S3 Data Lake cifrado + AWS Glue Data Catalog |
| BI | Data Warehouse, dashboards | Athena/Redshift sobre el Data Lake; panel general del portal |
| Canales | Apps, web, portales | `apps/web` servido por Nginx en EKS |
| Observabilidad | Logs, métricas, trazas, SIEM | Logs JSON estructurados con `x-request-id`, health agregado, CloudWatch Logs/Alarms, EKS audit logs |
| Respaldo | Backup, snapshots, replicación | AWS Backup diario (35 días) con copia cross-region; Aurora PITR; S3 Object Lock para auditoría |

## 6. Decisiones de diseño (ADR resumidos)

1. **Monorepo con npm workspaces**: un único repositorio facilita la entrega académica y comparte el *shared kernel*
   sin acoplar los dominios (cada servicio solo importa `@erp/shared`, nunca otro servicio).
2. **Persistencia en memoria detrás de puertos**: permite demostrar las reglas de negocio sin infraestructura;
   los repositorios se sustituyen por adaptadores de Aurora/DynamoDB sin cambiar casos de uso.
3. **Publicación fail-soft de eventos**: la operación de negocio no se revierte si el bus falla; en producción
   se usaría el patrón *Transactional Outbox* para garantizar la entrega.
4. **Contabilidad por eventos**: el Core Banking no conoce el PUC; la política contable vive en el dominio de
   gestión financiera (`reglas-contables.ts`), lo que permite cambiarla sin tocar captación ni colocación.
5. **Auditoría encadenada con hashes**: evidencia verificable de no alteración para el auditor interno.
