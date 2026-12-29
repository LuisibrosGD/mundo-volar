# Etapa 5, sonido, ajustes y rendimiento: plan de construcción

**Estado:** terminada el 29 de diciembre de 2026.

**Meta:** que el lugar y la velocidad también se oigan, que cada quien lo ajuste a su gusto y que nunca dé tirones.

**Diseño:** [diseno.md](diseno.md). **Etapa anterior:** [plan-4-barrio.md](plan-4-barrio.md).

**Arquitectura:** `src/core/sound.ts` decide cuánto se oye cada cosa y `src/core/pace.ts` cuándo bajar la calidad; los dos son reglas puras, con pruebas. `src/engine/audio.ts` y `main.ts` obedecen.

## Qué lleva

- **Sonido nuevo:** tela de la capa, mar en las dos orillas, ciudad con autos que pasan a lo lejos, fuente, aire que rebota en las paredes por su lado, eco entre edificios y golpes que vienen de donde ocurren.
- **Fuerza:** un golpe grande baja el ambiente un momento; al final, un tope evita que truene.
- **Ajustes nuevos:** viento y ambiente aparte del volumen general, calidad automática, pantalla completa y valores normales. Al mover un volumen se oye una muestra.
- **Rendimiento:** calidades media y baja más ligeras; estela, cono y anillo listos desde el arranque.
- **Arranque:** el botón dice "Cargando…" hasta que el juego responde, y avisa si el navegador no puede abrirlo.

## Resultado

- 98 pruebas pasan.
- En una RTX 4060 a 1080p: de 4 a 5 ms por cuadro con ondas a plena carga de los tres héroes. En un recorrido desde el arranque, con barrera, ondas, cambios de héroe y caída, ningún cuadro pasó de 16.7 ms.
- Después de 60 ondas seguidas, ni la memoria ni el tiempo por cuadro crecen.
- Con una PC lenta simulada, la calidad automática baja a media en unos 8 segundos y a baja en unos 16.
- El volumen de cada escena se midió por programa; falta que el usuario lo juzgue de oído.
- En calidad baja no hay sombras, neblina ni resplandor, y la luna alumbra menos para que las calles no queden pálidas.
