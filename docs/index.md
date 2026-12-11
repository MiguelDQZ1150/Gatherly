---
layout: home

hero:
  name: Gatherly
  text: Documentación del Proyecto
  tagline: Manual Técnico y Manual de Usuario de la plataforma de comunicación y gestión residencial.
  image:
    src: /logo-mark.webp
    alt: Logotipo de Gatherly
  actions:
    - theme: brand
      text: Manual Técnico
      link: /manual-tecnico/01-arquitectura-del-sistema
    - theme: alt
      text: Manual de Usuario
      link: /manual-usuario/01-introduccion
    - theme: alt
      text: Índice general
      link: /README

features:
  - title: Arquitectura y Modelo de Datos
    details: Stack Express 5 + Angular 20 + Supabase, catálogo completo de rutas API, 38 tablas PostgreSQL, RLS y diagramas Mermaid.
    link: /manual-tecnico/01-arquitectura-del-sistema
  - title: Instalación y Despliegue
    details: Requisitos, arranque local con Supabase en Docker, variables de entorno, CI y despliegue unificado en Render.
    link: /manual-tecnico/02-instalacion-y-configuracion
  - title: Administración y Recuperación
    details: Tareas operativas, limpieza automática de fotos, auditoría en base de datos, manejo de errores y runbooks de recuperación.
    link: /manual-tecnico/03-administracion
  - title: Manual de Usuario por Rol
    details: Guías claras para Administrador, Residente, Portero y Mantenimiento sobre acceso, módulos, procedimientos y FAQ.
    link: /manual-usuario/01-introduccion
---
