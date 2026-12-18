# Plataforma Web Multiperfil para Administración de Hardware de Red

Plataforma web que permite la administración de equipos de red (routers y switches Cisco) mediante conectividad serial nativa basada en la Web Serial API.

## Características

- Conexión serial directa desde el navegador (sin instalación de software)
- Perfiles diferenciados: Laboratorio (educativo) y Profesional (operativo)
- Terminal web con emulación xterm.js
- Comandos predefinidos y rutinas de configuración
- Exportación de sesiones en PDF/RTF
- Soporte para múltiples equipos simultáneos

## Tecnologías

- HTML5, CSS3, JavaScript
- Web Serial API
- xterm.js

## Requisitos

- Navegador basado en Chromium (Google Chrome, Microsoft Edge, Opera)
- Conexión HTTPS (proporcionada por GitHub Pages)
- Cable de consola Cisco

## Uso

1. Abre la plataforma en tu navegador
2. Selecciona el modo (Laboratorio o Profesional)
3. Configura los parámetros del enlace (por defecto: 9600-8-N-1)
4. Haz clic en "Agregar equipo" y selecciona el puerto COM
5. ¡Comienza a administrar tu equipo!

## Posibles fallas

- Chips como los de la familia de CH340
- PL2303TA

Estos chips adaptadores pueden causar problemas ya sea en la conexión o problemas en la re conexión a equipos.

## Desarrollo Local

Para desarrollo local, necesitas un servidor HTTPS:

```bash
# Usando Node.js y el paquete 'serve'
npm install -g serve
serve -s . --ssl-cert cert.pem --ssl-key key.pem
