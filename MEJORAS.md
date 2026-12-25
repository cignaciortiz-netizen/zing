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

## Noche 2 (25 de diciembre de 2026)

1. El botón "atrás" del celular vuelve a Niveles en vez de salir de la app.
2. Accesibilidad: avisos para lector de pantalla sin repetición, más contraste, foco visible, menos movimiento.
3. Tocar una nota del mapa de Progreso la pone a practicar.
4. Repasar solo las notas falladas.
5. Botón de pausa.
6. Nota guía continua para audífonos (esas sesiones no dan estrellas ni cambian estadísticas).
7. Récords de aguante.
8. Calentamiento de respiración guiado.
9. Aviso de descanso tras 10 minutos cantando.
10. Reto del día con XP extra.

Revisión final: Niveles más compacto, botones del ejercicio en una línea y el Afinador recupera el micrófono al volver de otra app.

### No probado
- Voz real, celulares reales y Safari/iPhone.
- Nota guía con audífonos reales: falta ver si el volumen acompaña sin tapar tu voz.
- Botón "atrás" probado en Chromium, no con el gesto de iPhone.

## Pendientes
- "Enséñale tu voz" (grabar ejemplos etiquetados): esperando que el usuario lo pida.
