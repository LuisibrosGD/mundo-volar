# Etapa 3, los tres héroes: plan de construcción

**Estado:** terminada el 29 de diciembre de 2026.

**Meta:** que Eclipse, Espectro y Obsidiana se reconozcan por silueta, vuelen distinto y tengan cada quien su onda.

**Diseño:** [diseno.md](diseno.md). **Etapa anterior:** [plan-2-onda.md](plan-2-onda.md).

**Arquitectura:** los números de cada héroe viven en `src/core/heroes.ts`; su aspecto, poses y capa en `src/heroes/looks.ts`; su cuerpo sale de `models/heroes.py`, que corre en Blender y deja un GLB por héroe en `src/heroes`. El vuelo no sabe qué héroe es: solo lee números.

## Reglas

| | Eclipse | Espectro | Obsidiana |
|---|---|---|---|
| Máxima | 250 m/s | 287 m/s | 212 m/s |
| Giro | 100 % | 135 % | 75 % |
| Empuje de la onda | 100 % | 75 % | 145 % |
| Radio de la onda | 15 a 60 m | 13 a 52 m | 18 a 72 m |

- El radio cambia con la raíz de la fuerza: con la fuerza completa, la de Obsidiana cubriría media ciudad.
- **Espectro:** atrae durante 0.42 s y luego expulsa. Mientras atrae no rompe vidrios.
- **Obsidiana:** lanza las cosas más hacia arriba, agrieta el suelo y suelta rocas. Las rocas y las grietas son solo dibujo: no chocan y se van solas o con R.
- La onda automática de la picada también es la de cada héroe.
- 1, 2 y 3 cambian de héroe en pleno vuelo, sin perder posición ni velocidad. También se elige desde el inicio y la pausa.
- El último héroe se guarda.

## A pie (pedido durante esta etapa)

- **Correr:** con Shift acelera poco a poco hasta 70 m/s por la rapidez del héroe, siempre menos que volando. Entre más rápido va, más abre la curva.
- **Saltar:** un toque de Espacio, unos 4 m. Manteniéndolo se carga durante 1 s y sale al soltar, hasta 28 m; se puede cargar quieto, caminando o corriendo, sin perder velocidad.
- **Caer:** C deja de volar. Desde unos 32 m ya golpea con rodilla y puño, y suelta la onda del héroe; crece con la altura hasta los 980 m. Espacio retoma el vuelo a media caída.
- **Volar:** otro Espacio en el aire, o dos toques seguidos en el suelo aunque siga hincado. Sale de inmediato hacia donde mira si va avanzando. Al salir de una azotea sin volar, se cae.
- **Controles:** el menú dibuja un teclado y un mouse con las teclas que se usan (`src/keyboard.ts`). En ventanas angostas se agrega la lista escrita.

## Riesgos que revisar

1. Cambiar de héroe cargando, aturdido, en picada o con una onda en camino.
2. Pasar de Espectro a 287 m/s a Obsidiana: debe bajar poco a poco, sin frenón.
3. R o pausa mientras Espectro atrae: nada debe quedar moviéndose.
4. Grietas en la orilla del malecón o en una azotea: no deben flotar en el aire.
5. Guardado dañado o con un héroe que no existe: abre con Eclipse.

## Tareas

1. **Reglas** (`core/heroes.ts`, `core/wave.ts`, `core/physics.ts`, `core/settings.ts`) con pruebas.
2. **Cuerpos** (`models/heroes.py`) y su armado con poses y capas (`heroes/looks.ts`, `engine/hero.ts`, `engine/cape.ts`).
3. **Ondas** (`engine/shock.ts`, `engine/rocks.ts`, `engine/effects.ts`, `engine/audio.ts`).
4. **Selección** en inicio, pausa y teclas.
5. **Comprobación:** pruebas, capturas de frente y de espalda, rendimiento y archivo final en Edge.
