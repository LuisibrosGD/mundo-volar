# Etapa 2, onda y objetos: plan de construcción

**Meta:** que soltar la onda se sienta poderoso: autos, postes y vidrios reaccionan, más fuerte cuanto más rápido vienes, y R lo deja todo como estaba.

**Diseño:** [diseno.md](diseno.md). **Etapa anterior:** [plan-1-vuelo.md](plan-1-vuelo.md).

**Arquitectura:** la onda es un frente que crece. En cada paso empuja o rompe solo lo que el frente acaba de alcanzar, así todo reacciona en orden, del centro hacia afuera. Las reglas viven en `src/core` y se prueban sin gráficos, incluida la física de Rapier.

## Reglas

- Carga de hasta 1.5 s. Radio de 15 m (flotando, sin carga) a 60 m (máxima velocidad y carga completa). Un segundo de espera entre ondas.
- Caer en picada suelta una onda sola, según la velocidad.
- Unos 600 objetos (el diseño decía 300; al probarlo sabía a poco): autos, postes, bancas, cajas y botes. Dormidos hasta que algo los toca.
- El héroe también empuja lo que atropella. Nada de eso lo frena.
- Los vidrios se rompen por ventana. El edificio queda en pie. Chocar de frente rompe los cercanos.
- R devuelve objetos y vidrios a su lugar.
- Solo la onda de Eclipse. Las de Espectro y Obsidiana llegan en la etapa 3.

## Riesgos que revisar

1. Pausar con el clic apretado: la onda no debe salir sola al volver.
2. Presionar R con todo en el aire: nada debe quedar moviéndose ni fuera de lugar.
3. Una onda en el mar o en el cielo, sin nada cerca: no debe fallar.
4. Objetos que caen al mar o fuera del barrio: los botes flotan, lo demás se hunde y deja de calcularse.
5. Muchas ondas seguidas en el centro: no debe bajar de 60 cuadros por segundo.

## Tareas

1. **Onda** (`core/wave.ts`): `waveOf(charge, speed)`, `Charger`, `advance(wave, dt)`. Pruebas de radio, tope, espera y cancelación.
2. **Vidrios** (`core/glass.ts`): cada ventana tiene su lugar en una tabla que lee el dibujo. `shatter(center, from, to)`, `repair()`. Pruebas de alcance, de no romper dos veces y de reparar.
3. **Objetos** (`core/props.ts`, `core/physics.ts`): lugares y física. Pruebas de que duermen, vuelan, no atraviesan el piso y vuelven a su sitio.
4. **Dibujo y sonido** (`world/props.ts`, `world/trees.ts`, `engine/shards.ts`, `engine/shock.ts` y cambios en ciudad, mar, nubes, héroe y audio).
5. **Comprobación:** pruebas, navegador, rendimiento a 1080p y archivo final en Edge.

## Estado: terminada el 29 de diciembre de 2026

- 54 pruebas pasan. El archivo final se probó en Edge con clics y teclas reales: cargar, soltar, R y pausar con el clic apretado, sin errores.
- 1080p en esta computadora: 180 cuadros por segundo con diez ondas seguidas en el centro; el peor cuadro tardó 11 ms.
- Las ondas se crean al arrancar y se reutilizan. Crearlas en el momento daba un tirón de 50 ms.
- Las ventanas de los edificios brillan menos que en la etapa 1.
- La neblina baja llega en la etapa 4. Mientras tanto, la onda aparta las nubes.
- Falta que el usuario juzgue el sonido y qué tan fuerte se siente.
