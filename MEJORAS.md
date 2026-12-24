# Registro de mejoras

## Noche 1 (24 de diciembre de 2026)

1. Progreso cabe en celulares angostos (la tabla se salía de la pantalla).
2. Datos a prueba de fallos: aviso si no se puede guardar; rangos o notas imposibles en un respaldo se descartan.
3. Salir a la mitad conserva lo cantado, corta el tono de referencia y evita el doble inicio.
4. Al bloquear o cambiar de app, el ejercicio se pausa; al volver repite la nota y la cuenta parte de cero.
5. La pantalla no se apaga mientras cantas.
6. Calibración: ignora el arranque, avisa si no te escucha y pide confirmar el rango.
7. Consejos según tu sesión y tiempo que tardas en afinar.
8. Calendario de los últimos 14 días en Progreso.
9. Medidor experimental de timbre (brillo y aire) en el Afinador.
10. Las actualizaciones llegan a la primera; versión visible en Perfil.

Además: pruebas de navegador en `tests/e2e` y se quitaron dos capturas subidas por error.

Corregido en la revisión final: los niveles al azar ya no usan reintentos.

### Probado
Pruebas unitarias y de navegador (Chromium, micrófono simulado con un La3).

### No probado
- Voz real, celulares reales y Safari/iPhone.
- El medidor de timbre solo con sonido sintético: falta ver si el twang de una voz real mueve el número.
- Bloqueo de pantalla e "ir a otra app": solo simulados.

## Pendientes
- Accesibilidad: el mensaje de "sube/baja" se anuncia demasiado seguido en lectores de pantalla.
- "Enséñale tu voz" (grabar ejemplos etiquetados): esperando que el usuario lo pida.
- Botón "atrás" del celular dentro de un ejercicio.
