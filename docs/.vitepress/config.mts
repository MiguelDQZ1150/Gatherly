import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

export default withMermaid(
  defineConfig({
    base: '/docs/',
    lang: 'es-CO',
    title: 'Gatherly Docs',
    description: 'Manual Técnico y Manual de Usuario de Gatherly.',
    cleanUrls: true,
    lastUpdated: false,
    head: [['link', { rel: 'icon', type: 'image/webp', href: '/docs/logo-mark.webp' }]],

    themeConfig: {
      logo: '/logo-mark.webp',
      siteTitle: 'Gatherly',

      nav: [
        { text: 'Inicio', link: '/' },
        { text: 'Manual Técnico', link: '/manual-tecnico/01-arquitectura-del-sistema', activeMatch: '/manual-tecnico/' },
        { text: 'Manual de Usuario', link: '/manual-usuario/01-introduccion', activeMatch: '/manual-usuario/' },
        { text: 'Índice (.md)', link: '/README' },
      ],

      sidebar: [
        {
          text: 'Manual Técnico',
          collapsed: false,
          items: [
            { text: '1. Arquitectura del Sistema', link: '/manual-tecnico/01-arquitectura-del-sistema' },
            { text: '2. Instalación y Configuración', link: '/manual-tecnico/02-instalacion-y-configuracion' },
            { text: '3. Administración', link: '/manual-tecnico/03-administracion' },
            { text: '4. Recuperación ante Fallos', link: '/manual-tecnico/04-recuperacion-ante-fallos' },
          ],
        },
        {
          text: 'Manual de Usuario',
          collapsed: false,
          items: [
            { text: '1. Introducción', link: '/manual-usuario/01-introduccion' },
            { text: '2. Acceso al Sistema', link: '/manual-usuario/02-acceso-al-sistema' },
            { text: '3. Descripción de Módulos', link: '/manual-usuario/03-descripcion-de-modulos' },
            { text: '4. Procedimientos de Uso', link: '/manual-usuario/04-procedimientos-de-uso' },
            { text: '5. Preguntas Frecuentes (FAQ)', link: '/manual-usuario/05-preguntas-frecuentes' },
          ],
        },
        {
          text: 'Referencia',
          items: [{ text: 'Índice general (README)', link: '/README' }],
        },
      ],

      search: {
        provider: 'local',
        options: {
          translations: {
            button: { buttonText: 'Buscar en la documentación', buttonAriaLabel: 'Buscar en la documentación' },
            modal: {
              noResultsText: 'No se encontraron resultados para',
              resetButtonTitle: 'Limpiar búsqueda',
              footer: {
                selectText: 'para seleccionar',
                navigateText: 'para navegar',
                closeText: 'para cerrar',
              },
            },
          },
        },
      },

      outline: { label: 'En esta página', level: [2, 3] },
      docFooter: { prev: 'Anterior', next: 'Siguiente' },
      sidebarMenuLabel: 'Menú',
      returnToTopLabel: 'Volver arriba',
      darkModeSwitchLabel: 'Apariencia',
      lightModeSwitchTitle: 'Cambiar a modo claro',
      darkModeSwitchTitle: 'Cambiar a modo oscuro',
    },

    mermaid: {
      theme: 'default',
    },

    vite: {
      optimizeDeps: {
        include: ['mermaid'],
      },
    },
  }),
);
