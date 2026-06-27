# Métricas y Observabilidad

El stack de monitoreo consta de tres piezas: **NestJS → Prometheus → Grafana**.

---

## Arquitectura de Observabilidad

```
NestJS Backend (/metrics)
        │
        │  Prometheus scrapea cada 15s
        ▼
   Prometheus
   (almacena series de tiempo)
        │
        │  Grafana consulta vía PromQL
        ▼
     Grafana
   (dashboards y alertas)
```

---

## Endpoint de Métricas

```
GET http://localhost:3000/metrics
```

Devuelve métricas en formato texto plano compatible con Prometheus.

---

## Métricas Expuestas

### Métricas de HTTP (custom)

| Métrica | Tipo | Labels | Descripción |
|---|---|---|---|
| `mw_http_request_duration_seconds` | Histogram | `method`, `route`, `status_code` | Latencia de requests HTTP |
| `mw_http_requests_total` | Counter | `method`, `route`, `status_code` | Total de requests procesados |
| `mw_http_requests_in_flight` | Gauge | `method` | Requests siendo procesados ahora mismo |

**Buckets del histogram**: 5ms, 10ms, 25ms, 50ms, 100ms, 250ms, 500ms, 1s, 2.5s, 5s, 10s

### Métricas Built-in de Node.js (prefijo `mw_`)

| Métrica | Descripción |
|---|---|
| `mw_nodejs_heap_size_used_bytes` | Memoria heap usada |
| `mw_nodejs_heap_size_total_bytes` | Memoria heap total |
| `mw_nodejs_external_memory_bytes` | Memoria externa usada |
| `mw_process_cpu_seconds_total` | CPU consumido por el proceso |
| `mw_nodejs_eventloop_lag_seconds` | Lag del event loop de Node.js |
| `mw_nodejs_active_handles_total` | Handles activos (sockets, timers) |
| `mw_nodejs_gc_duration_seconds` | Duración del Garbage Collector |

---

## Levantar el Stack de Monitoreo

```bash
docker compose -f docker-compose.monitoring.yml up -d
```

### Servicios

| Servicio | URL | Credenciales |
|---|---|---|
| **Grafana** | http://localhost:3333 | admin / admin |
| **Prometheus** | http://localhost:9090 | — |

---

## Configuración de Prometheus

**Archivo**: [monitoring/prometheus.yml](../monitoring/prometheus.yml)

```yaml
scrape_configs:
  - job_name: 'marketworks-be'
    static_configs:
      - targets: ['host.docker.internal:3000']
    metrics_path: '/metrics'
    scrape_interval: 10s
```

> `host.docker.internal` apunta al host desde dentro del contenedor Docker. En Linux puede ser necesario reemplazarlo por la IP del host (`172.17.0.1`).

---

## Dashboard de Grafana

El dashboard **"MarketWorks Backend"** se provisiona automáticamente al levantar el contenedor.

**Paneles disponibles**:

| Panel | Métrica | Descripción |
|---|---|---|
| Requests/s | `rate(mw_http_requests_total[1m])` | Tráfico en tiempo real |
| Latencia P50/P95/P99 | `histogram_quantile(0.99, ...)` | Percentiles de latencia |
| Requests In-Flight | `mw_http_requests_in_flight` | Concurrencia actual |
| Tasa de errores | `rate(mw_http_requests_total{status_code=~"4..|5.."}[5m])` | Errores 4xx y 5xx |
| Heap de Node.js | `mw_nodejs_heap_size_used_bytes` | Memoria usada vs total |
| Event Loop Lag | `mw_nodejs_eventloop_lag_seconds` | Saturación del servidor |
| CPU Usage | `rate(mw_process_cpu_seconds_total[1m])` | Uso de CPU |
| Status codes (pie chart) | `mw_http_requests_total` por `status_code` | Distribución de respuestas |

---

## Consultas PromQL Útiles

```promql
# Requests por segundo (último minuto)
rate(mw_http_requests_total[1m])

# Latencia P99 por ruta
histogram_quantile(0.99,
  sum(rate(mw_http_request_duration_seconds_bucket[5m])) by (le, route)
)

# Tasa de error (5xx)
rate(mw_http_requests_total{status_code=~"5.."}[5m])

# Memoria heap usada
mw_nodejs_heap_size_used_bytes / mw_nodejs_heap_size_total_bytes * 100

# CPU medio en el último minuto
rate(mw_process_cpu_seconds_total[1m])
```

---

## Desactivar Métricas

Para desactivar las métricas built-in de Node.js (no los contadores HTTP):

```env
METRICS_ENABLED=false
```

> Los contadores HTTP (`mw_http_requests_total`, etc.) siempre se recolectan mientras el módulo esté importado en `AppModule`.
