export const environment = {
  production: false,
  // En desarrollo, Angular redirige las peticiones al backend local mediante el proxy.
  // En producción, Express sirve la API y el frontend desde el mismo origen.
  apiUrl: '',
  supabaseUrl: 'https://glovphhyrbdneoewdotc.supabase.co',
  // Clave pública de cliente; los secretos de Supabase nunca van en Angular.
  supabasePublishableKey: 'sb_publishable_YbEqQPTnpNmJT7xX-yPpHw_siO__arQ',
};
