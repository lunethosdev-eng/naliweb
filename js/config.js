// Placeholders: GitHub Actions los reemplaza (Settings > Variables) o edítalos a mano para pruebas locales.
export const CONFIG = {
  supabaseUrl: '__SUPABASE_URL__',
  supabaseKey: '__SUPABASE_ANON_KEY__',   // clave pública (publishable/anon), nunca la service_role
  repo: '__REPO__',                        // "OWNER/Nakama-Studio-Web" (se rellena solo en Actions)
  launchDate: '2026-12-24T00:00:00',       // hora local del visitante
  discord: 'https://discord.gg/TU_INVITACION',
  adminEmail: 'Lunethos.dev@gmail.com',    // solo UI; la seguridad real está en SQL (is_admin + PIN)
  minVersion: [1, 0]
};
