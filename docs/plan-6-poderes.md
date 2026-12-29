# Etapa 6, poderes: plan de construcción

**Estado:** terminada el 29 de diciembre de 2026, con cinco poderes.

**Meta:** tener más de un poder y cambiarlo sin salir del vuelo.

**Diseño:** [diseno.md](diseno.md). **Etapa anterior:** [plan-5-sonido.md](plan-5-sonido.md).

**Arquitectura:** `src/core/powers.ts` dice qué poderes hay y cuál señala el mouse; `src/core/beam.ts`, dónde pega el rayo y por dónde pasó. `grip.ts` y `tempo.ts` llevan la telequinesis y el tiempo lento, y la embestida es parte de `flight.ts`. Todas son reglas puras, con pruebas. `src/wheel.ts` dibuja el aro; `beam.ts`, `grip.ts`, `ram.ts` y `veil.ts`, en `src/engine`, dibujan los poderes.

## Qué lleva

- **Aro:** con E mantenida el mundo y el sonido se detienen, el mouse señala y al soltar todo sigue igual. Sin mover el mouse, queda el poder que ya estaba. El poder se guarda para la siguiente vez.
- **Rayo:** sale mientras se mantiene el clic. Rompe las ventanas por donde pasa, empuja lo suelto, dobla los árboles, levanta vapor en el mar y deja una marca caliente que se enfría en 7 segundos.
- **Telequinesis:** levanta, lleva y lanza lo suelto. Si cambias de poder o de héroe, o pausas, lo deja caer sin lanzarlo.
- **Embestida:** unos 100 m en línea recta. A pie sale al ras del suelo y al terminar sigue corriendo.
- **Tiempo lento:** el mundo a una quinta parte de su velocidad; se combina con los demás poderes. Los colores se apagan y el sonido se oye como bajo el agua.
- **Un rayo por héroe:** fuego solar, un hilo frío con dos hebras y magma con grietas, este con las dos manos. También cambian su fuerza, alcance, ancho y sonido.
- **Cámara:** al disparar se asoma sobre el hombro derecho, porque el cuerpo tapaba el rayo.
- **Mirada libre:** con el clic derecho se ve a otro lado sin cambiar el rumbo; se puede subir a toda velocidad y ver la ciudad abajo.
- **Vapor más ligero:** el cono y el anillo de la barrera tapaban la vista al mirar hacia abajo mientras se sube.

## Resultado

- 131 pruebas pasan.
- Probado con teclas y mouse reales: tocar otras teclas o hacer clic con el aro abierto no hace nada, y Esc lo cierra sin elegir.
- En una RTX 4060 a 1080p, barriendo una fachada con los tres héroes: de 6 a 8 ms por cuadro en promedio y 14.4 el peor. Con los tres poderes nuevos, de 6 a 7 ms en promedio, y 99 de cada 100 cuadros bajo 12.
- El volumen se midió por programa; falta que el usuario lo juzgue de oído.
