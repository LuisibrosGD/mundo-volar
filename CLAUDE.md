# Mundo Volar

Juego de un superhéroe que vuela, en tercera persona y en el navegador. TypeScript estricto, Three.js, Rapier, Vite y Vitest. Sin imágenes ni grabaciones: la ciudad, los efectos y los sonidos se generan por código. Los cuerpos de los héroes salen de `models/heroes.py`, con Blender.

- Qué es y qué reglas sigue: [docs/diseno.md](docs/diseno.md)
- Cómo funciona por dentro y sus límites: [docs/arquitectura.md](docs/arquitectura.md)
- Cómo agregar un héroe, poder, onda, objeto, edificio, ajuste o tecla: [docs/ampliar.md](docs/ampliar.md)
- Por qué se decidió cada cosa: [docs/decisiones.md](docs/decisiones.md)
- Reglas del código y cómo revisar un cambio: [CONTRIBUTING.md](CONTRIBUTING.md)

## Comandos

```
npm run dev      # juego en http://localhost:5174 (con window.dev para probar)
npm test         # pruebas de las reglas
npm run check    # tipos
npm run build    # tipos, dist/ y "Mundo Volar.html"
```

Antes de dar algo por terminado: `npm test`, `npm run build` y verlo en el navegador, con la consola sin errores.

## Lo que se rompe fácil

- **La cuenta de las ventanas está dos veces:** en `src/core/glass.ts` y en `WINDOWS` de `src/world/city.ts`. Si cambia una, cambia la otra.
- **Los edificios miden ventanas completas** (`PANE`). Si no, las ventanas se cortan en las esquinas.
- **Una caja sólida sin dibujo es un muro invisible.** Todo `BlockKind` nuevo necesita su dibujo en `src/world`.
- **`pow` con base negativa pinta puntos negros.** En la orilla de una figura el valor puede salir apenas de 0 a 1: usa `max(0.0, x)`.
- **Dos materiales con `onBeforeCompile` distinto necesitan `customProgramCacheKey` distinto,** o Three.js usa el mismo para ambos.
- **Entre dos cosas sólidas debe caber el héroe** (2.5 m), o deben estar pegadas.
- **Las ventanas encendidas van con luz moderada.** Ya se bajó una vez porque brillaban demasiado.
