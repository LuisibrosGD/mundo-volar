# Etapa 1, vuelo: plan de construcción

> **Para agentes:** ejecutar tarea por tarea con superpowers:executing-plans, en la misma sesión.

**Meta:** que el usuario pueda jugar y decidir si volar ya es divertido, con Eclipse como figura simple y bloques como ciudad.

**Arquitectura:** `src/core` tiene las reglas (vuelo, choques, cámara, bloques, ajustes) sin Three.js ni DOM. `src/engine` y `src/world` solo dibujan y suenan a partir de ese estado. `main.ts` avanza las reglas a paso fijo de 1/60 s e interpola para dibujar.

**Diseño:** [diseno.md](diseno.md)

**Estado:** tareas 1 a 4 terminadas el 29 de diciembre de 2026. Falta el punto de decisión: que el usuario lo juegue.

## Reglas generales

- TypeScript estricto. Código en inglés; comentarios y textos en español de México.
- 60 cuadros por segundo a 1080p. Un solo HTML, sin internet.
- Crucero 40 m/s, rápido 120, máxima 250, barrera a 200. Ángulo de cámara de 60 a 95 grados.
- Límite a 5 km del centro y techo de 2 km.
- Sin marcadores en pantalla. Sin Ctrl en los controles.
- Fuera de esta etapa: onda, objetos sueltos, reinicio, Espectro, Obsidiana, modelos y ciudad final.

## Riesgos que revisar

1. Soltar una tecla fuera de la ventana: el héroe no debe seguir volando solo (tarea 3).
2. Un tirón largo de cuadros: no debe atravesar paredes ni saltar de lugar (tareas 1 y 3).
3. Meterse a máxima velocidad en una esquina entre dos paredes: no debe quedar dentro (tarea 1).
4. Ajustes guardados dañados o de otra versión: se usan los normales (tarea 2).
5. Volver a jugar justo después de Esc: Chrome rechaza el mouse un momento; debe avisar y dejar reintentar (tarea 3).

## Tarea 1: reglas de vuelo y choques

**Archivos:** `src/core/{vec,world,flight,blocks}.ts`, `tests/{world,flight,blocks}.test.ts`

**Entrega:**
- `Box { min: Vec; max: Vec }`, `contact(p, r, box): { n: Vec; depth: number } | null`, `floorBelow(p, boxes): number`, `rayHit(from, dir, dist, boxes): number`
- `newFlight(pos): Flight`, `step(f, input, dt, boxes, hero): FlightEvent[]`
- `FlightEvent.type`: `takeoff`, `land`, `impact`, `crash`, `scrape`, `boom`, `splash`
- `makeBlocks(seed): Block[]`

**Pruebas:** velocidades de crucero y máxima; frenar de 250 a 0 en cerca de 1 s; la curva se abre con la velocidad; una sola ruptura de barrera por aceleración; despegue; aterrizaje suave y con impacto; de refilón resbala, de frente rebota y se aturde medio segundo; no atraviesa paredes ni esquinas a ninguna velocidad y ángulo; límite, techo y mar.

## Tarea 2: reglas de cámara y ajustes

**Archivos:** `src/core/{camera,settings}.ts`, `tests/{camera,settings}.test.ts`

**Entrega:** `fovFor(speed, amount)`, `distanceFor(speed)`, `clipDistance(from, dir, want, boxes)`, `readSettings(text): Settings`

**Pruebas:** 60 grados quieto y 95 a la máxima; sin apertura si el ajuste está en cero; la cámara queda antes de la pared; ajustes dañados o fuera de rango vuelven a valores válidos.

## Tarea 3: dibujo, sonido y controles

**Archivos:** `index.html`, `src/{main.ts,style.css}`, `src/engine/{input,camera,hero,cape,effects,audio}.ts`, `src/world/{sky,sea,city}.ts`

**Entrega:** juego completo de esta etapa: figura con poses y capa, cielo al anochecer con luna, mar, bloques con ventanas, nubes, estelas, anillo de vapor, polvo, salpicadura, viento, pausa y ajustes.

## Tarea 4: comprobación

- `npm test`, `npm run build` y jugarlo en el navegador: despegar, volar entre bloques, romper la barrera, frenar, chocar, caer en picada y aterrizar.
- Consola sin errores y medición de cuadros por segundo.
- **Punto de decisión:** el usuario lo juega. No se pasa a la etapa 2 hasta que diga que volar es divertido.
