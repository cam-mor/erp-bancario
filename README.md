# ERP Bancario Integral Cloud — Prototipo

Prototipo del **ERP Bancario Integral basado en Cloud Computing** (Taller final de Diseño de Software, parte 2).
Implementa un **Core Banking transaccional** (captación y colocación) y los dominios de clientes, riesgos,
gestión financiera y auditoría como **microservicios independientes**, cada uno construido con **Clean Architecture**
e integrados mediante **servicios REST y eventos transaccionales**.

> **Demo en vivo:** https://cam-mor.github.io/erp-bancario/ — modo demostración publicado en GitHub Pages
> (ver [Despliegue](#despliegue-en-github-pages)).

> Stack: Node.js 22 · TypeScript · Express 5 · React 18 + Vite · Docker · Kubernetes (EKS) · Terraform (AWS) · GitHub Actions

---

## Arquitectura

```mermaid
flowchart LR
    subgraph Canales
        WEB[Portal web<br/>React + Vite]
    end
    WEB -->|HTTPS /api| GW[API Gateway<br/>RBAC · rate limit · correlación]

    subgraph Core Banking
        CAP[Captación<br/>ahorro · corriente · CDT]
        COL[Colocación<br/>créditos · amortización]
    end
    GW --> CLI[Clientes CRM<br/>KYC]
    GW --> CAP
    GW --> COL
    GW --> RIE[Riesgos<br/>scoring · AML · fraude]
    GW --> CON[Gestión financiera<br/>contabilidad]
    GW --> AUD[Auditoría<br/>bitácora SHA-256]

    CLI -. screening AML .-> RIE
    CAP -. valida KYC .-> CLI
    COL -. scoring .-> RIE
    COL -. desembolso / débito .-> CAP

    CLI & CAP & COL ==>|eventos de dominio| BUS[(Bus de eventos<br/>MSK / EventBridge)]
    BUS ==> CON
    BUS ==> AUD
    BUS ==> RIE
```

- **Síncrono (REST)**: validaciones que deben ocurrir en la misma transacción (KYC, scoring, movimiento de fondos).
- **Asíncrono (eventos)**: contabilización automática, monitoreo AML/fraude y trazabilidad de auditoría,
  sin acoplar los servicios de negocio a los servicios transversales.

### Clean Architecture en cada microservicio

Cada servicio en `services/<dominio>/src` está dividido en las cuatro capas, con la **regla de dependencia**
apuntando siempre hacia el dominio:

| Capa | Carpeta | Contenido | Depende de |
|---|---|---|---|
| 1. Entidades | `domain/` | Agregados, value objects, reglas de negocio, puertos de repositorio | nada |
| 2. Casos de uso | `application/` | Orquestación de cada UC, puertos de salida (gateways) | `domain` |
| 3. Adaptadores | `infrastructure/`, `interfaces/http/` | Repositorios, clientes HTTP, publicador de eventos, controladores REST | `application`, `domain` |
| 4. Frameworks | `main.ts` (composition root) | Express, inyección de dependencias, configuración | todas |

Ejemplo: `Cuenta.debitar()` (dominio) aplica fondos insuficientes y GMF 4x1000; `Retirar` (caso de uso) carga
la cuenta, la persiste por el puerto `CuentaRepository` y publica `RetiroRealizado` por el puerto `EventPublisher`;
`InMemoryCuentaRepository` y `HttpEventPublisher` (infraestructura) se pueden cambiar por Aurora y MSK sin tocar el dominio.

---

## Estructura del repositorio

```
erp-bancario/
├── apps/
│   └── web/                    # Canal digital: portal web (React + Vite)
├── packages/
│   └── shared/                 # Shared kernel: errores, eventos, puertos, servidor HTTP base
├── services/
│   ├── clientes/               # CRM: personas y empresas, KYC          (UC-001)
│   ├── captacion/              # Core: ahorro, corriente, CDT, saldos   (UC-002..005, UC-010)
│   ├── colocacion/             # Core: créditos y amortización          (UC-006..009, UC-011)
│   ├── riesgos/                # Scoring, AML, fraude                   (UC-013)
│   ├── contabilidad/           # Contabilidad por eventos, balance      (UC-012)
│   ├── auditoria/              # Trazabilidad inmutable                 (UC-019)
│   ├── event-broker/           # Bus de eventos (emula MSK/EventBridge)
│   └── api-gateway/            # Punto único de entrada + RBAC          (UC-015)
│       └── src/
│           ├── domain/         #   ← cada servicio de dominio sigue esta estructura
│           ├── application/
│           ├── infrastructure/
│           ├── interfaces/http/
│           └── main.ts
├── infra/
│   ├── docker/                 # Dockerfiles (servicios y web) + nginx
│   ├── k8s/                    # Manifiestos Kubernetes (Deployments, HPA, Ingress ALB, NetworkPolicy)
│   └── terraform/aws/          # IaC: VPC, EKS, Aurora, ElastiCache, DynamoDB, MSK, S3, WAF, Backup
├── scripts/seed.mjs            # Carga de datos demo de extremo a extremo
├── docs/                       # Documentación de arquitectura y especificación del parcial
├── docker-compose.yml
└── .github/workflows/ci.yml    # CI: typecheck, pruebas, build web e imágenes
```

---

## Ejecución local

Requisitos: **Node.js 20+** (probado con Node 22/26).

```bash
npm install
npm run dev          # levanta los 8 servicios + portal web
```

En otra terminal, cargar datos de demostración (clientes, cuentas, CDT, créditos, alertas):

```bash
npm run seed
```

Abrir **http://localhost:5173**. En la barra lateral se elige el **usuario/rol** (asesor, cajero, analista,
gerente, director financiero, oficial de riesgos, auditor, admin TI); el API Gateway aplica permisos por rol.

### Con Docker

```bash
docker compose up --build    # portal en http://localhost:3000, gateway en :8080
GATEWAY_URL=http://localhost:8080 npm run seed
```

### Despliegue en GitHub Pages

Cada push a `main` ejecuta `.github/workflows/pages.yml`, que publica el portal en
https://cam-mor.github.io/erp-bancario/. GitHub Pages solo sirve archivos estáticos, así que el portal se compila
en **modo demo** (`VITE_DEMO=true`): `apps/web/src/demo/backend.ts` ejecuta en el navegador **las mismas capas de
dominio y casos de uso** de cada microservicio, cambiando solo los adaptadores de infraestructura (gateways en
proceso, bus de eventos en memoria, mismo RBAC del API Gateway). Los datos de ejemplo se cargan al abrir la página
y se reinician al recargarla.

### Pruebas

```bash
npm test             # 31 pruebas unitarias de dominio y casos de uso
npm run typecheck
```

---

## Puertos y endpoints principales

| Servicio | Puerto | Endpoints (vía gateway `/api/...`) |
|---|---|---|
| api-gateway | 8080 | `GET /api/health`, `GET /api/rutas` |
| clientes | 3001 | `GET/POST /clientes`, `PATCH /clientes/:id`, `POST /clientes/:id/kyc` |
| captacion | 3002 | `GET/POST /cuentas`, `POST /cuentas/:id/depositos`, `/retiros`, `POST /cuentas/transferencias`, `POST /cuentas/procesos/liquidar-intereses`, `GET/POST /cdts`, `POST /cdts/simulacion`, `POST /cdts/:id/redencion` |
| colocacion | 3003 | `GET /creditos/productos`, `POST /creditos/simulacion`, `GET/POST /creditos`, `POST /creditos/:id/evaluacion`, `/desembolso`, `/pagos` |
| riesgos | 3004 | `POST /riesgos/scoring`, `POST /riesgos/aml/screening`, `GET /riesgos/alertas`, `POST /riesgos/alertas/:id/cierre`, `GET /riesgos/indicadores` |
| contabilidad | 3005 | `GET /contabilidad/asientos`, `GET /contabilidad/balance`, `GET /contabilidad/plan-cuentas` |
| auditoria | 3006 | `GET /auditoria/registros`, `GET /auditoria/integridad` |
| event-broker | 3010 | `GET /eventos`, `GET /eventos/estadisticas` |

Las rutas `/internal/*` y `/events` son solo de red interna y **no** están expuestas por el gateway.

Todas las peticiones al gateway requieren el encabezado `x-role` (y opcionalmente `x-actor`), por ejemplo:

```bash
curl -H "x-role: GERENTE" http://localhost:8080/api/clientes
```

---

## Cobertura de casos de uso

| UC | Caso de uso | Dónde |
|---|---|---|
| UC-001 | Registrar y administrar clientes | `services/clientes` |
| UC-002 / UC-003 | Abrir cuenta de ahorro / corriente | `services/captacion` → `AbrirCuenta` |
| UC-004 | Constituir y administrar CDT | `services/captacion` → `ConstituirCdt`, `RedimirCdt` |
| UC-005 | Consultar saldos y movimientos | `services/captacion` → `ConsultarCuenta` |
| UC-006 | Solicitar crédito | `services/colocacion` → `SolicitarCredito` |
| UC-007 | Evaluar y aprobar crédito | `services/colocacion` → `EvaluarCredito` + `services/riesgos` scoring |
| UC-008 | Desembolsar crédito | `services/colocacion` → `DesembolsarCredito` |
| UC-009 | Administrar cuotas y amortizaciones | `services/colocacion` → plan francés, `PagarCuota` |
| UC-010 | Gestionar pagos y recaudos | depósitos, retiros, transferencias, pago de cuotas |
| UC-011 | Gestionar cartera | `GET /creditos` con filtros por estado / cliente |
| UC-012 | Gestionar contabilidad bancaria | `services/contabilidad` (asientos por evento, balance) |
| UC-013 | Administrar riesgos financieros | `services/riesgos` (scoring, AML, fraude) |
| UC-015 | Gestionar identidades y accesos | `services/api-gateway` (RBAC por rol) |
| UC-016 / UC-017 | Infraestructura Cloud, respaldo y recuperación | `infra/terraform`, `infra/k8s` (AWS Backup, multi-AZ, HPA) |
| UC-018 | Data Lake y BI | `infra/terraform` (S3 Data Lake + Glue) · panel general del portal |
| UC-019 | Auditoría y trazabilidad | `services/auditoria` (cadena de hashes verificable) |
| UC-020 | Canales digitales | `apps/web` |

Ver [docs/arquitectura.md](docs/arquitectura.md) para el detalle de decisiones y el mapeo a componentes Cloud.

---

## Alcance del prototipo

- La persistencia es **en memoria** (adaptadores intercambiables): al reiniciar los servicios se pierden los datos; ejecute `npm run seed` de nuevo para garantizar el funcionamiento.
- La autenticación se simula con el encabezado `x-role`; en producción se reemplaza por OIDC (Amazon Cognito / IdP corporativo) con JWT validado en el gateway.
- Terraform y los manifiestos de Kubernetes son la **arquitectura objetivo** en AWS; no se aplican en este prototipo.
- Las listas restrictivas, tasas y el plan de cuentas son datos ficticios / simplificados con fines académicos.
