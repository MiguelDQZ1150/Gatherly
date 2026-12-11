# 1. Introducción

## 1.1 ¿Qué es Gatherly y para qué sirve?

**Gatherly** es una aplicación web y móvil (PWA) diseñada para facilitar la comunicación y la gestión diaria de un conjunto residencial. Permite que administración, portería, residentes y personal de mantenimiento trabajen conectados desde un mismo lugar.

### Problemas que resuelve
- **Control de acceso ordenado:** reemplaza anotaciones en papel por solicitudes digitales entre portería y residentes, manteniendo un historial completo de autorizaciones, ingresos y salidas.
- **Trazabilidad de correspondencia:** notifica al instante cuando llega un paquete y respalda cada entrega con identificación y firma digital en pantalla.
- **Reservas sin cruces de horario:** muestra disponibilidad en tiempo real de salones o zonas comunes y evita reservas aprobadas en la misma franja horaria.
- **Mantenimiento con evidencias:** centraliza reportes, asignaciones a técnicos, bitácoras paso a paso con fotografías y verificación final antes de cerrar un trabajo.
- **Comunicación clara:** separa los comunicados oficiales de administración (que pueden dirigirse a torres o roles específicos) del tablón participativo de la comunidad.

---

## 1.2 Roles y tipos de usuario

Tu experiencia en Gatherly cambia automáticamente según el rol asignado a tu cuenta por la administración del conjunto:

| Rol | Quién lo usa | Qué puede hacer en Gatherly |
|---|---|---|
| **Administrador** | Administración del conjunto | - Crear, editar, activar/desactivar e importar usuarios desde Excel.<br>- Crear torres y apartamentos (manual o por Excel), asociar residentes, finalizar ocupaciones y consultar historial de vivienda.<br>- Publicar, editar y archivar comunicados oficiales segmentados por rol/torre.<br>- Crear, editar, activar/desactivar espacios comunes, aprobar/rechazar/cancelar reservas y crear reservas comunitarias.<br>- Crear, asignar, reasignar/reprogramar, verificar, devolver o cerrar trabajos de mantenimiento.<br>- Consultar el historial de visitas y participar en Comunidad y Mi perfil. |
| **Residente** | Propietarios e inquilinos vinculados a apartamentos | - Autorizar o denegar solicitudes de visita recibidas desde portería.<br>- Consultar paquetes pendientes y entregados de su apartamento.<br>- Ver su vivienda vinculada, agregar o desvincular integrantes de su grupo familiar y consultar el historial de mantenimiento de su apartamento.<br>- Consultar disponibilidad, solicitar y cancelar reservas de espacios comunes.<br>- Leer comunicados, participar en Comunidad y gestionar su perfil/notificaciones. |
| **Portero** | Personal de portería | - Registrar solicitudes de visita y gestionar autorizaciones por llamada telefónica.<br>- Registrar el ingreso y la salida de visitantes.<br>- Recibir correspondencia, registrar su entrega con firma digital y ver comprobantes.<br>- Consultar el historial general de visitas.<br>- Leer comunicados, participar en Comunidad y gestionar su perfil/notificaciones. |
| **Mantenimiento** | Técnicos / personal operativo | - Reportar nuevas novedades de mantenimiento con fotografías obligatorias.<br>- Consultar trabajos asignados a su cuenta, registrar avances con bitácora y fotos, y enviar trabajos a verificación.<br>- Leer comunicados, participar en Comunidad y gestionar su perfil/notificaciones. |

---

## 1.3 Alcance general de la aplicación

- **Multiplataforma y PWA:** puedes usar Gatherly desde computadora o teléfono móvil. En pantallas móviles (`<= 700 px`), los roles con panel principal cuentan con una barra inferior de acceso rápido con 5 pestañas.
- **Navegación por URL:** cada módulo tiene su propia dirección web (por ejemplo `/inicio`, `/reservas`, `/mantenimiento`), por lo que puedes recargar la página o usar el botón **Atrás** del navegador.
- **Módulos o funciones pendientes detectadas en la interfaz:**
  - En el panel de **Residente**, aparece la tarjeta **Servicios** (`Información y gestiones del conjunto`); al seleccionarla actualmente muestra el aviso: *"La vista de servicios se habilitará en el siguiente paso"* (`[Pendiente / No encontrado en código]`).
  - No existe registro público de cuentas nuevas ni pantalla de consulta de auditoría dentro de la aplicación (`[Pendiente / No encontrado en código]`).
