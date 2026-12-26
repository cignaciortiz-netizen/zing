# Zing 🎤

Web para afinar la voz con ejercicios por niveles. Escucha una nota, cántala, y Zing mide en vivo qué tan cerca estás.

## Qué hace

- **12 niveles** que van de sostener una nota a saltos y notas al azar, con margen cada vez más estrecho.
- **Control de voz (eco)**: suena una frase (Do-Re), la repites, luego Do-Mi… Seis ejercicios que crecen hasta 5 notas, con saltos y medios tonos. Abiertos desde el principio.
- **Nota sostenida**: eliges 3, 5, 6 u 8 segundos y el margen (suave, exigente, experto). No avanzas hasta sostenerla afinada ese tiempo seguido (un desliz de menos de 0,35 s se perdona y el vibrato natural se promedia).
- **Medición en vivo** de la afinación en cents (100 cents = un semitono).
- **Tu rango vocal**: los ejercicios se acomodan a tu voz.
- **Progreso**: puntaje por sesión, mapa de notas, las que mejor y peor te salen, si tiendes a irte agudo o grave, y cuánto mejoraste en cada una.
- **Refuerzo**: un entrenamiento armado con tus notas más difíciles.
- **Consejos** según lo que midió en tu sesión, y cuánto tardas en afinar.
- **Calendario** de los últimos 14 días y **récords de aguante**.
- **Vibrato** en el Afinador, **curva** de cada nota y estadísticas de **qué saltos te cuestan**.
- **Arma tu ejercicio** eligiendo los saltos, y velocidad de las frases.
- **Reto del día**, **calentamiento** de respiración y aviso de descanso.
- **Pausa**, **nota guía** para audífonos, repaso de las notas falladas y práctica de cualquier nota desde el mapa.
- **Afinador libre**, medidor experimental de **brillo y aire**, y respaldo de tu progreso.

## Gamificación

| Idea | En Zing |
|---|---|
| Retroalimentación inmediata | Línea de tu voz sobre la zona verde, "sube" / "baja" |
| Competencia (teoría de la autodeterminación) | XP, rangos, estrellas, mapa de notas |
| Autonomía | Puedes repetir niveles, ir al refuerzo o al afinador |
| Flujo (reto ajustado a la habilidad) | Niveles desbloqueables, margen decreciente, refuerzo adaptativo |
| Metas y hábito | Meta diaria de 20 notas y racha de días |
| Reconocimiento | Logros |

## Publicarla con GitHub Pages

1. En el repo: **Settings → Pages**.
2. En *Build and deployment*, elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`, y **Save**.
3. En uno o dos minutos queda en `https://cignaciortiz-netizen.github.io/zing/`.

Con una cuenta gratuita de GitHub, Pages requiere que el repo sea **público**. Tu progreso no está en el repo: se guarda en tu navegador.

En el celular, abre el link y usa "Agregar a pantalla de inicio" para tenerla como app.

## Correrla en tu computador

```bash
npm start      # http://localhost:8000
npm test       # pruebas
npm run e2e    # recorre la app en un navegador (requiere Playwright)
```

El micrófono solo funciona en `https` o `localhost`.

## Privacidad y límites

- El audio se analiza en tu dispositivo; no se graba ni se envía.
- El progreso vive en este navegador. Usa **Perfil → Exportar respaldo** para moverlo a otro equipo.
- Mide afinación, no timbre ni técnica: no reemplaza a un profesor de canto. Si te duele la garganta, para.
- Funciona mejor en un lugar silencioso.
