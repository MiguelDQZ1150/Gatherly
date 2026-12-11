# Documentación de Gatherly

Documentación técnica y funcional completa de **Gatherly**, Aplicación Web Progresiva (PWA) para la comunicación y gestión operativa de conjuntos residenciales (administración, portería, residentes y mantenimiento).

> Toda la documentación está generada directamente a partir de la inspección del código fuente (`client/`, `server/`, `supabase/`, `scripts/`, `.github/`, `render.yaml`). Los apartados o tablas presentes en el esquema de base de datos que aún no cuentan con endpoints o interfaz implementados se señalan explícitamente como `[Pendiente / No encontrado en código]`.

---

## Estructura de la documentación

```text
docs/
├── README.md                                  # Índice general
├── manual-tecnico/
│   ├── 01-arquitectura-del-sistema.md         # Stack, capas BE/FE, modelo de datos, auth, RLS y seguridad
│   ├── 02-instalacion-y-configuracion.md      # Requisitos, entorno local/remoto, variables, comandos y despliegue
│   ├── 03-administracion.md                   # Operación diaria, jobs, auditoría, monitoreo y buenas prácticas
│   └── 04-recuperacion-ante-fallos.md         # Manejo de errores, puntos críticos, respaldos y runbooks
└── manual-usuario/
    ├── 01-introduccion.md                     # Propósito, roles, permisos y alcance funcional
    ├── 02-acceso-al-sistema.md                # URLs, inicio/cierre de sesión, recuperación de contraseña y soporte
    ├── 03-descripcion-de-modulos.md           # Recorrido detallado por cada pantalla y vista del sistema
    ├── 04-procedimientos-de-uso.md            # Guías paso a paso por rol para cada flujo operativo
    └── 05-preguntas-frecuentes.md             # Dudas comunes, errores en pantalla y límites operativos
```

---

## Parte 1: Manual Técnico

| Documento | Contenido principal |
|---|---|
| [01. Arquitectura del Sistema](./manual-tecnico/01-arquitectura-del-sistema.md) | Propósito, stack tecnológico, arquitectura Backend (Express 5 + PostgreSQL) y Frontend (Angular 20 PWA), modelo de datos completo (38 tablas, triggers, RPC y Storage), diagramas Mermaid, autenticación, RLS y seguridad. |
| [02. Instalación y Configuración](./manual-tecnico/02-instalacion-y-configuracion.md) | Requisitos previos (Node 22+, Docker), puesta en marcha local con Supabase CLI y nube, tabla completa de variables de entorno, comandos npm/Vitest, CI/CD y despliegue en Render. |
| [03. Administración](./manual-tecnico/03-administracion.md) | Operación administrativa sobre usuarios, viviendas, espacios, mantenimiento y comunidad; tarea programada de purga de fotos; salud y auditoría en base de datos; precauciones en producción. |
| [04. Recuperación ante Fallos](./manual-tecnico/04-recuperacion-ante-fallos.md) | Manejo de errores Backend/Frontend, códigos HTTP y PostgreSQL, puntos críticos de fallo, estado de respaldos/restauración y guías de diagnóstico ante caídas. |

---

## Parte 2: Manual de Usuario

| Documento | Contenido principal |
|---|---|
| [01. Introducción](./manual-usuario/01-introduccion.md) | Qué es Gatherly, problemas que resuelve, descripción de los 4 roles (`Administrador`, `Residente`, `Portero`, `Mantenimiento`) y alcance real de la aplicación. |
| [02. Acceso al Sistema](./manual-usuario/02-acceso-al-sistema.md) | Ingreso a la aplicación, inicio de sesión, recuperación y restablecimiento de contraseña, cierre de sesión y resolución de problemas de acceso. |
| [03. Descripción de Módulos](./manual-usuario/03-descripcion-de-modulos.md) | Recorrido por todas las vistas de la aplicación, elementos de interfaz y acciones disponibles según el rol. |
| [04. Procedimientos de Uso](./manual-usuario/04-procedimientos-de-uso.md) | Procedimientos paso a paso para cada tarea diaria: usuarios, viviendas, visitas, correspondencia, grupo familiar, reservas, mantenimiento y comunidad. |
| [05. Preguntas Frecuentes (FAQ)](./manual-usuario/05-preguntas-frecuentes.md) | Respuestas directas a preguntas habituales, mensajes de error frecuentes y límites técnicos de archivos y formularios. |
