# Arquitectura

Cómo está hecho Mundo Volar por dentro. Qué es el juego y qué reglas sigue está en [diseno.md](diseno.md); cómo agregarle cosas, en [ampliar.md](ampliar.md).

## La idea central

**Las reglas no saben que existe una pantalla.** `src/core` calcula el vuelo, los choques, la onda, la física y el trazo de la ciudad como datos. Todo lo demás lee esos datos y los dibuja o los hace sonar. Por eso las reglas se prueban en segundos y sin gráficos.

```
teclado y mouse ──> engine/input ──> main.ts ──> core (reglas) ──> estado y eventos
                                        │                               │
                                        └──────> engine y world <───────┘
                                                (dibujo y sonido)
```

## Carpetas

| Carpeta | Qué tiene | Regla |
|---|---|---|
| `src/core` | Reglas y datos | No importa Three.js ni toca el DOM. Solo `physics.ts` usa una biblioteca: Rapier |
| `src/engine` | Héroe, capa, cámara, efectos, onda, sonido y controles | Lee el estado; no decide reglas |
| `src/world` | Cielo, mar, edificios, objetos, árboles, puente y faro | Dibuja lo que `core` trazó |
| `src/heroes` | Aspecto de cada héroe y sus cuerpos `.glb` | Solo datos |
| `src/main.ts` | Une todo: menú, ciclo del juego y orden de dibujo | Aquí se conecta; no van reglas nuevas |
| `src/keyboard.ts` | Dibujo del teclado en la pantalla de controles | |
| `models` | Script de Blender que genera los cuerpos | |
| `tests` | Pruebas de `src/core` | |

### `src/core`

| Archivo | Se encarga de |
|---|---|
| `vec.ts`, `random.ts` | Vectores, mezclas y azar repetible |
| `world.ts` | Esfera contra caja, piso de abajo y rayos |
| `flight.ts` | Todo el movimiento: suelo, salto, flotar, volar, picada y caída |
| `heroes.ts` | Los números de cada héroe |
| `wave.ts` | Carga, alcance y fuerza de la onda |
| `physics.ts` | Objetos sueltos, con Rapier |
| `blocks.ts` | Todo lo sólido de la ciudad |
| `details.ts` | Lo que solo se ve: pretiles, toldos, letreros, barandal y rocas |
| `props.ts` | Dónde va cada objeto suelto y cada árbol |
| `glass.ts` | Qué ventanas están rotas |
| `sound.ts` | Qué tan fuerte se oye cada cosa según el lugar y la velocidad |
| `pace.ts` | Cuándo bajar la calidad automática |
| `camera.ts`, `settings.ts` | Apertura y distancia de la cámara; ajustes guardados |

## Un cuadro del juego

`main.ts` separa el cálculo del dibujo:

1. **`advance`** avanza las reglas en pasos fijos de 1/60 de segundo, los que hagan falta. En cada paso: lee las teclas, llama a `step` de `flight.ts`, reparte los eventos que devuelve, carga o suelta la onda y mueve la física.
2. **`draw`** dibuja una vez por cuadro, en un punto intermedio entre los dos últimos pasos. Así se ve fluido en pantallas de más de 60 cuadros por segundo.

`step` cambia el objeto `Flight` y devuelve una lista de `FlightEvent` (`takeoff`, `impact`, `crash`, `boom`...). Los efectos, el sonido y la cámara reaccionan a esos eventos. **Las reglas nunca llaman a un efecto.**

## Medidas del mundo

- Metros y segundos. `y` es hacia arriba. Con `yaw` 0 se mira hacia -Z, donde está la luna.
- El mar está en `y = 0` y el piso de la ciudad en `y = 2` (`LAND_TOP`).
- El barrio mide 600 por 600 m, con seis por seis manzanas de 70 m y avenidas de 30 m.
- El héroe es una esfera de 0.95 m de radio.
- La misma semilla da siempre la misma ciudad. El juego usa la 7.

## Tres clases de cosas en la ciudad

| Clase | Dónde se define | Detiene al héroe | Se mueve |
|---|---|---|---|
| Sólido | `blocks.ts` | Sí | No |
| Detalle | `details.ts`, `world/landmarks.ts` y árboles | No | No; los árboles solo se mecen |
| Objeto suelto | `props.ts` | No: se lo lleva por delante | Sí |

Todo lo sólido es una caja alineada con los ejes. Lo redondo, como el faro, se dibuja redondo y choca como caja.

## Vidrios

Cada ventana es una celda de una tabla de 1024 por 512. `glass.ts` la marca al romperse y el sombreador de `world/city.ts` la lee para dibujar el hueco. Para que coincidan:

- `PANE` (`blocks.ts`) es la única medida de una ventana, y los edificios miden siempre ventanas completas.
- La cuenta para encontrar una ventana está dos veces, en `glass.ts` y en `WINDOWS` de `city.ts`. **Si cambia una, cambia la otra.**

## Sonido

`mixOf`, en `core/sound.ts`, decide cuánto se oye cada cosa; `engine/audio.ts` solo la hace sonar.

- **Dos salidas:** `air`, lo que siempre está (viento, capa, ciudad, mar, fuente), con su propio ajuste; y `hits`, los golpes y las ondas. Solo `hits` hace eco, y solo entre edificios.
- Un golpe grande baja el ambiente un momento (`hush`), para que se sienta más fuerte.
- Al final hay un compresor y un tope redondeado: muchos golpes juntos no truenan.

## Rendimiento

Meta: 60 cuadros por segundo a 1080p, es decir, menos de 16.7 ms por cuadro. En una RTX 4060 con i5-12400F, un cuadro tarda unos 5 ms en promedio y el peor medido, desde el primer segundo, queda por debajo de 16.7.

- Lo repetido se dibuja en grupo con `InstancedMesh`, no pieza por pieza.
- Los objetos sueltos duermen hasta que algo los toca.
- Las calidades están en la tabla `LEVELS`, de `main.ts`, y se aplican en `resize`. Baja cuesta cerca de la mitad que alta.
- La calidad automática empieza en alta y baja un paso si el juego pasa unos segundos por debajo de 48 cuadros por segundo. No vuelve a subir sola; al elegirla de nuevo empieza otra vez en alta.
- Todo efecto nuevo debe dibujarse una vez al arrancar, aunque sea sin brillo: si no, la tarjeta gráfica lo prepara la primera vez que se usa y da un tirón.
- Los tres héroes se dibujan una vez al inicio para que cambiar de uno a otro no dé un tirón.

## Límites al crecer

Tamaño de hoy y qué cambiar primero si el mundo crece:

| Qué | Hoy | Qué pasa al crecer |
|---|---|---|
| Cajas sólidas | 419 | Los choques, la cámara y los rayos las revisan todas. Con miles conviene una cuadrícula en `world.ts` que devuelva solo las cercanas |
| Ventanas | 120 edificios, 109 de 512 renglones | Si no caben, `Glass` lanza un error al iniciar. Se agranda la tabla |
| Objetos sueltos | 604 | Cuesta por los que están despiertos. Con varios barrios hay que cargar solo el que esté cerca |
| Detalles y árboles | 2,677 y 353 | Se dibujan siempre todos. Hay que partirlos por zona para no dibujar lo que no se ve |
| Barrios | 1 | Las medidas son constantes de `blocks.ts` y del sombreador del piso. Un segundo barrio pide convertirlas en datos por barrio |
| `effects.ts` y `main.ts` | Los archivos más largos | Partirlos por tema antes de sumarles más |

## Probar desde la consola

Con `npm run dev` existe `window.dev`; el archivo final no lo trae.

```js
dev.place(50, 300, 72)   // poner al héroe en un punto
dev.play()               // jugar sin capturar el mouse
dev.run(2)               // adelantar dos segundos
dev.pick('obsidiana')    // cambiar de héroe
dev.release(1, 90)       // soltar una onda: carga de 0 a 1 y velocidad en m/s
dev.glass.broken         // ventanas rotas
```

`dev.release` necesita los dos números; si falta uno, la cuenta sale inválida y los árboles desaparecen.
