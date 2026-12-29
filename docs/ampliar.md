# Cómo ampliar el juego

Pasos para agregar cada cosa. Antes conviene leer [arquitectura.md](arquitectura.md).

Un consejo que sirve para casi todo: **agrega primero el nombre al tipo** (`HeroId`, `PropKind`, `BlockKind`...) y corre `npm run check`. TypeScript señala la mayoría de los lugares que faltan. Los que no puede señalar están marcados abajo con ⚠.

## Un héroe

1. `src/core/heroes.ts`: agrega su id a `HeroId` y su renglón a `HEROES`. `speed`, `turn` y `force` son relativos a Eclipse, que vale 1.
2. `models/heroes.py`: escribe una función con el mismo nombre que el id y agrégala a la lista `want`, al final. ⚠
3. Genera su cuerpo:
   ```
   blender --background --factory-startup --python models/heroes.py -- <id>
   ```
   Deja `src/heroes/<id>.glb`. Las piezas deben llamarse como las de los otros héroes, porque las poses las mueven por nombre.
4. `src/heroes/looks.ts`: importa el `.glb` con `?inline` y agrega su entrada a `LOOKS`, con colores, capa, poses y descripción. Las poses que no pongas usan las normales.
5. `src/engine/input.ts`: la expresión `[123]` decide qué números eligen héroe. ⚠
6. `src/keyboard.ts`: enciende su tecla en el dibujo. ⚠

El botón del menú sale solo. El vuelo no se toca.

## Un poder

1. `src/core/powers.ts`: su id en `PowerId` y su renglón en `POWERS`. El aro se reparte solo.
2. `src/wheel.ts`: su dibujo en `ICONS`.
3. Sus reglas, en un archivo de `src/core` con pruebas; lo que se ve, en `src/engine`.
4. `src/main.ts`: en `advance`, úsalo solo si `settings.power` es el suyo; y en `controls.onWheel`, `setPlaying`, `pick` y `controls.onReset`, cancélalo si hace falta. Si es de un solo clic, usa `press`. ⚠
5. `src/engine/audio.ts`: su sonido. ⚠
6. `src/keyboard.ts`, `index.html`, README y [diseno.md](diseno.md): cómo se usa. ⚠

## Una clase de onda

1. `src/core/heroes.ts`: agrega el nombre a `WaveKind`.
2. `src/heroes/looks.ts`: dale su número en `KIND`. Es el que reciben los sombreadores.
3. `src/engine/shock.ts` y `src/engine/effects.ts`: los sombreadores eligen el dibujo con `uKind`. Sin un caso propio, un número nuevo se ve como el último. ⚠
4. `src/engine/audio.ts`: su sonido, en `charge` y en `wave`. ⚠
   Los demás poderes toman su estilo de la misma clase: `beam.ts`, `grip.ts` y `ram.ts` de `src/engine`, y `beamOn` y `beam` en `audio.ts`. ⚠
5. Si mueve las cosas de otra manera, `push` en `src/core/physics.ts`, con su prueba en `tests/wave.test.ts` o `tests/props.test.ts`.

## Un objeto suelto

1. `src/core/props.ts`: nombre en `PropKind`, mitad de su tamaño en `HALF_SIZE` y dónde va en `makeProps`.
2. `src/core/physics.ts`: qué tan fácil sale volando en `EASE` y a qué distancia lo arrastra el héroe en `REACH`.
3. `src/world/props.ts`: su forma en `SHAPES`, con el frente hacia -Z, y sus colores en `TINTS`.
4. `tests/props.test.ts`: agrégalo a la lista de clases. Las pruebas avisan si nace encimado con algo.

## Algo sólido en la ciudad

1. `src/core/blocks.ts`: nombre en `BlockKind` (o en `RoofKind`, si va en azoteas) y su caja con `put`.
2. Dibújalo: en `ROOF`, de `src/world/details.ts`, si es de azotea; en `src/world/landmarks.ts` si es único. **Una caja sin dibujo es un muro invisible.** ⚠
3. Las pruebas de `tests/blocks.test.ts` y `tests/city.test.ts` revisan que no flote, no tape una avenida y no deje rendijas donde el héroe se atore.

## Un detalle que solo se ve

1. `src/core/details.ts`: nombre en `DetailKind` y dónde va, con `put`.
2. `src/world/details.ts`: su forma en `SHAPES`, de 1 m por lado, y sus colores en `TINTS`.
3. `tests/blocks.test.ts`: agrégalo a la lista de clases.

Para otro letrero, cambia la lista de `billboards` o de `neons` en `src/world/details.ts`. Son ocho por imagen.

## Un estilo de fachada

Los estilos van numerados: 0 oficinas, 1 franjas, 2 piedra y 3 ladrillo.

1. `src/core/blocks.ts`: decide qué edificios lo usan.
2. `src/world/city.ts`: sus colores en `WALLS`; en el sombreador `WINDOWS`, el tamaño de la ventana (`r`) y el dibujo del muro. ⚠
3. `tests/blocks.test.ts`: agrega el número a la prueba de estilos.

No cambies `PANE` para un solo estilo: es la medida de todas las ventanas y de los vidrios que se rompen.

## Un ajuste

1. `src/core/settings.ts`: el campo en `Settings`, su valor normal en `DEFAULTS` y su lectura en `readSettings`. Lo guardado puede venir dañado: siempre se revisa.
2. `index.html`: su control, en la sección `settings`.
3. `src/main.ts`: agrégalo a la lista de su tipo, en `showSettings` y donde se escuchan los cambios. ⚠
4. `tests/settings.test.ts`: qué pasa con un valor dañado.

## Un sonido

1. **Un golpe** (algo que pasa una vez): en `src/engine/audio.ts`, combina `burst` (ruido), `thump` (golpe grave) y `ping` (nota). Si viene de un `FlightEvent`, va en `on`.
2. **Un ambiente** (algo que sigue sonando): su volumen en `Mix` y `mixOf`, de `src/core/sound.ts`, con su prueba; luego un `loop` en `start` y su renglón en `update`, de `audio.ts`. ⚠

Todo lo de ambiente sale por `duck` y los golpes por `hits`, para que cada ajuste de volumen siga sirviendo.

## Una tecla

1. `src/core/flight.ts`: el campo en `Input` y en `NO_INPUT`, si cambia el movimiento.
2. `src/engine/input.ts`: la tecla en `KEYS`.
3. `src/keyboard.ts` e `index.html`: el dibujo del teclado y la ayuda en pantalla. ⚠
4. La tabla de controles del [README](../README.md) y la de [diseno.md](diseno.md). ⚠

No uses Ctrl: Ctrl+W cierra la pestaña.

## Otro barrio

Todavía no hay un paso sencillo: las medidas del barrio son constantes. El orden recomendado es:

1. Reunir en un objeto por barrio lo que hoy son constantes de `src/core/blocks.ts` (`HALF`, `LOTS`, `PLAZA`, `BRIDGE`, `ISLAND`...).
2. Pasar esas medidas como `uniforms` a los sombreadores del piso (`GROUND`) y del mar.
3. Cargar y soltar los objetos y detalles por barrio.

Los límites de cada parte están en [arquitectura.md](arquitectura.md#límites-al-crecer).
