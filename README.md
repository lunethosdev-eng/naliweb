# Nali Web · Nakama Studio

Sitio estático (HTML/CSS/JS, sin build). Supabase para cuentas, registros en tiempo real y beta; GitHub Releases para los APK.

## Puesta en marcha
1. **Supabase**: ejecuta `supabase/schema.sql` y luego, una sola vez en el SQL Editor: `select public.admin_set_pin('TU_PIN');`
   Auth > Providers > Email: deja activada la confirmación de correo (el admin exige correo verificado).
2. **GitHub** (repo `Nakama-Studio-Web`): Settings > Pages > Source: *GitHub Actions*. Settings > Variables > Actions: `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`.
3. Edita `js/config.js`: `discord` (invitación) y, si hace falta, `launchDate`.
4. Los APK en cada Release deben llevar en el nombre: `universal`, `armeabi-v7a`, `arm64-v8a` o `x86_64` (ej. `Nali-v1.0-arm64-v8a.apk`). Tags desde `v1.0`.
5. Prueba local: `python3 -m http.server` y abre `?launch=1` para ver el estado de lanzamiento.

## Notas
- La refracción SVG real del cristal se aplica en Chromium; Safari/Firefox usan blur + saturación + especular.
- El aviso del navegador al lanzar funciona con la pestaña abierta; el push en segundo plano requiere VAPID + service worker (no incluido). El correo de lanzamiento se envía desde tu lista `subscribers`.
