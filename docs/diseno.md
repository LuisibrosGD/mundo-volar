# Mundo Volar: diseño

Estado: **aprobado** el 29 de diciembre de 2026. "Mundo Volar" es un nombre provisional, tomado de la carpeta.

Lo marcado con **(P)** es propuesta de Claude, no algo que el usuario haya pedido. Todo se puede cambiar.

## Qué es y para qué

Un juego 3D en el que eres un superhéroe oscuro que vuela. Lo que importa es sentir **velocidad y poder**: acelerar hasta romper la barrera del sonido, frenar en seco y caer con un impacto que manda todo a volar.

## Lo que decidió el usuario

- Es para uso personal, no para vender. El código es público en GitHub desde el 29 de diciembre de 2026.
- Estilo estilizado con buena luz, no fotorrealista.
- Vista en tercera persona.
- Poder principal: la onda de choque.
- Mundo de juguete: sin enemigos; las cosas reaccionan y se reinician.
- Héroes de temática oscura: Eclipse, Espectro y Obsidiana, los tres.

## Metas

1. Volar es divertido por sí solo, sin objetivos ni marcadores.
2. Cada héroe se distingue por silueta, por manejo y por onda.
3. 60 cuadros por segundo a 1080p en una PC con RTX 4060, i5-12400F y 16 GB.

**Fuera de la primera versión:** enemigos, misiones, carreras, historia, multijugador, celular, control, edificios que se derrumban, otros poderes.

**Sería un fracaso si** la velocidad se siente lenta, la cámara marea o estorba, el héroe se atora en los edificios, o los tres héroes son el mismo con otro color.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **Three.js, TypeScript y Vite (P, recomendada)** | Mismo stack que Noche de Luces; no hay motor que instalar; se prueba en el navegador | Menos herramientas de animación; menor techo gráfico |
| Unity 6 | Mejores herramientas de física y animación | No está instalado; pide cuenta y más pasos a mano |
| Unreal 5 | El mayor realismo | No está instalado; 16 GB de RAM quedan justos; el realismo no hace falta aquí |

El usuario confirmó Three.js al aprobar este documento.

## Vuelo

Estados: **en suelo** (caminar y correr), **flotar**, **volar**, **picada** y **aterrizar**.

| Tecla (P) | Acción |
|---|---|
| Mouse | Mirar y dirigir el vuelo |
| W | Avanzar hacia donde miras |
| S | Frenar; quieto, retroceder despacio |
| A, D | Ladearse y desplazarse |
| C | Dejar de volar y caer; el golpe y su onda crecen con la altura. Espacio retoma el vuelo |
| Espacio | En el suelo: un toque salta y mantenerlo carga un salto más alto, quieto, caminando o corriendo; dos toques, vuela. Volando: subir |
| Q | Bajar; mantenida a buena altura, picada |
| Shift | Acelerar al máximo |
| Clic | Usar el poder. Onda y telequinesis: mantener y soltar. Rayo: mantener. Embestida y tiempo lento: un clic |
| Clic derecho (mantener) | Ver a otro lado sin cambiar el rumbo; al soltar, la vista regresa |
| E (mantener) | Detener el mundo y elegir poder con el mouse |
| 1, 2, 3 | Eclipse, Espectro, Obsidiana; en vuelo y en la pantalla de elegir héroe |
| R | Reiniciar los objetos del barrio |
| Esc | Pausa y ajustes |

No se usa Ctrl, porque Ctrl+W cierra la pestaña.

**Velocidades base (P)**, que se afinan jugando: crucero 40 m/s, rápido 120 m/s, máxima 250 m/s. Al pasar de 200 m/s se rompe la "barrera del sonido" del juego: anillo de vapor, estampido y tirón de cámara. No es la velocidad real del sonido, sino la que se siente bien a esta escala.

- **Giro:** cuanto más rápido vas, más amplia es la curva.
- **Frenar en seco:** de máxima a cero en cerca de un segundo; la capa se va hacia delante.
- **Choques:** el héroe nunca muere. De refilón, resbala por la pared; de frente, rebota, se aturde medio segundo y rompe los vidrios cercanos.
- **Aterrizaje:** despacio, cae de pie; en picada, cae con rodilla y puño y suelta una onda automática según la velocidad.
- **Agua:** volando bajo levanta una estela. No se bucea: el mar funciona como suelo blando, con salpicadura.

**Cámara:** lo sigue por detrás con un ligero retraso. Al acelerar se aleja y abre el ángulo, de 60 a 95 grados. Nunca atraviesa edificios. Con el clic derecho se aparta del rumbo: así se puede subir y ver la ciudad abajo. La sacudida y la apertura se pueden bajar en ajustes por si marean.

## Los tres héroes

Comparten esqueleto, controles y sistema de vuelo; cambian el modelo, los números, la capa y la onda. Los números son relativos a la base **(P)**.

| | Eclipse | Espectro | Obsidiana |
|---|---|---|---|
| Carácter | Imponente, equilibrado | Misterioso, ágil | Brutal, pesado |
| Aspecto | Armadura negra, máscara lisa, eclipse naranja en el pecho | Encapuchado sin rostro, morado oscuro, luz turquesa | Roca negra angulosa, grietas magenta |
| Capa | Larga y rasgada, con forro rojo sangre | Jirones largos, como humo | Corta y rota |
| Velocidad máxima | 100 % | 115 % | 85 % |
| Giro | 100 % | 135 % | 75 % |
| Fuerza de la onda | 100 % | 75 % | 145 % |
| Onda | Corona solar que se expande en anillo | Atrae las cosas un instante y luego las expulsa con un pulso frío | Golpe que agrieta el suelo y lanza rocas |

- **El brillo crece con la velocidad** en los tres: indica cuánta fuerza llevas sin mirar un marcador.
- Al cambiar de héroe se conservan posición y velocidad, con un destello breve. Si el nuevo tiene menor máxima, baja a ella poco a poco.
- Son personajes originales: nada de emblemas, nombres ni siluetas de héroes existentes.

**Modelos:** hechos en Blender con scripts guardados en el proyecto y exportados a GLB. Formas simples y angulosas. Se revisan con el usuario antes de animarlos. Si la anatomía no convence, la alternativa es un cuerpo base de licencia libre con el traje encima.

**Movimiento:** unas ocho poses (de pie, correr, flotar, volar, máxima, frenar, cargar, aterrizar) que se mezclan según velocidad y giro. La capa es una tela sencilla simulada en vivo.

## Poderes

Los tres héroes tienen los mismos poderes, cada uno a su estilo. Se usan con clic.

- **Aro:** al mantener E el mundo se congela, con todo y sonido; la imagen se oscurece y aparece un aro. El mouse señala un poder sin mover la cámara. Al soltar E todo sigue donde estaba. Fuera del aro no hay marcadores: solo el nombre del poder, un momento.
- **Onda:** la de la sección siguiente. La que sale sola al caer en picada no depende del poder elegido.
- **Rayo:** continuo mientras se mantiene el clic, sin gastar energía. Pega donde mira el centro de la pantalla, hasta unos 200 m. Rompe ventanas y empuja lo suelto; no atraviesa edificios.
- **Telequinesis:** al mantener el clic levanta lo suelto que esté cerca del centro de la pantalla y lo lleva flotando a los lados. Al soltar lo lanza hacia donde miras, con el impulso que llevas, y rompe ventanas donde pega. Eclipse toma hasta 4 cosas; Espectro, 5; Obsidiana, 3, pero más fuerte.
- **Embestida:** un clic y sale disparado unos 100 m en línea recta, desde el aire o el suelo. Rompe las ventanas que roza y se lleva lo suelto. Contra una pared pega sin aturdirse. Se puede repetir cada segundo.
- **Tiempo lento:** un clic y el mundo baja a una quinta parte de su velocidad durante 8 segundos, pero el héroe no. Otro clic lo termina. Sigue activo al cambiar de poder, para combinarlos. Con Espectro es más lento y breve; con Obsidiana dura más.

## Onda de choque

- Se carga hasta 1.5 segundos. Su fuerza combina carga y velocidad, y ambas suman hasta un tope.
- Radio de 15 m (flotando, sin carga) a 60 m (a máxima velocidad y con carga completa), antes del ajuste de cada héroe.
- Empuja autos, postes, botes, bancas y cajas; rompe vidrios; sacude árboles; abre un hueco en la neblina y levanta un anillo en el agua.
- Espera de un segundo entre ondas. No gasta energía.
- No hay peatones ni animales, así nadie sale lastimado **(P)**.

## Mundo

Ciudad **al anochecer (P)**: cielo violeta, luna enorme, ventanas encendidas y neblina baja, para que los trajes negros se recorten y su luz resalte.

- **Barrio detallado** de unos 600 por 600 metros junto al mar: edificios de 10 a 180 m, avenidas anchas para volar entre ellas, un puente colgante hasta una isla con faro, un malecón y una plaza con fuente para aterrizar.
- **Lo que detiene y lo que no:** edificios, tinacos, cuartos de azotea, anuncios, fuente, faro y puente son sólidos; lo delgado (barandales, cables, letreros, toldos, árboles) se atraviesa, para que el héroe nunca se atore.
- **Alrededor:** mar que no termina a la vista, montañas y más ciudad como silueta lejana, y capas de nubes que se atraviesan.
- **Límite:** a 5 km del centro el viento te hace girar de vuelta. El techo es de 2 km.
- **Objetos sueltos:** unos 600, dormidos hasta que algo los toca (con 300, repartidos en todo el barrio, casi no se notaban). Los autos están estacionados.
- **Vidrios:** se rompen por ventana o por panel; el edificio queda en pie. R lo repara todo.

## Sonido

Viento que sube de tono y volumen con la velocidad, estampido, onda distinta por héroe, tela de la capa, mar y ciudad lejana. También la fuente al acercarse, el aire que rebota en las paredes del lado en que están y eco entre edificios. Todo generado por código. Sin música.

## Pantallas

Sin menú largo: abre con el héroe flotando ante la luna y "clic para volar". En juego no hay marcadores, solo una ayuda de teclas que desaparece. Pausa con ajustes: sensibilidad, invertir eje vertical, sacudida, apertura de cámara, volumen general, volumen del viento y ambiente, calidad (automática, alta, media o baja) y pantalla completa. Un botón regresa todo a lo normal. Los ajustes y el último héroe se guardan en el navegador.

## Técnica (P)

- TypeScript estricto, Three.js (WebGL 2), Vite y Vitest.
- Rapier para la física de objetos sueltos, desde la etapa 2. El vuelo y los choques del héroe se calculan con reglas propias (una esfera contra cajas), que se pueden probar sin gráficos. El movimiento se barre por delante para que a 250 m/s no se atraviese una pared.
- Física a paso fijo de 60 por segundo, separada del dibujo.
- `src/core`: reglas de vuelo, onda y héroes, sin Three.js y con pruebas. `src/heroes`, `src/world` y `src/engine` para lo demás. El detalle está en [arquitectura.md](arquitectura.md).
- Cada héroe es un archivo de datos más su modelo; agregar un cuarto no debe tocar el vuelo.
- Edificios y objetos repetidos se dibujan en grupo para ahorrar trabajo a la tarjeta gráfica.
- Entrega: `Mundo Volar.html`, un solo archivo que se abre con doble clic y sin internet.

## Orden de trabajo

1. **Volar:** Eclipse como figura simple, bloques como edificios, vuelo, choques y cámara, con viento, estelas y ruptura de barrera básicos, porque sin ellos no se puede juzgar la velocidad. **Aquí el usuario juega y decide si volar ya es divertido.** No se sigue hasta que lo sea.
2. **Onda y objetos:** física, vidrios y reinicio.
3. **Héroes:** modelos, poses y capas; primero Eclipse, luego Espectro y Obsidiana con su manejo y su onda.
4. **Barrio:** ciudad al anochecer, mar, nubes y luz.
5. **Sonido, ajustes y rendimiento.**
6. **Poderes:** el aro con onda, rayo, telequinesis, embestida y tiempo lento.

## Cómo saber que está listo

- Se puede despegar, volar entre edificios, romper la barrera, frenar y aterrizar sin atorarse.
- A máxima velocidad contra un edificio, nunca lo atraviesa.
- Los tres héroes se reconocen por su silueta y se sienten distintos.
- La onda a máxima velocidad es claramente mayor que flotando.
- 60 cuadros por segundo en el barrio con una onda a plena carga.
- Las pruebas pasan y la consola no muestra errores.

## Para después

Más barrios, rescates, carreras, lluvia y tormenta, control, música.

## A criterio de quien lo construya

Valores finales de velocidad y cámara, forma exacta de los edificios, cantidad de partículas y detalles de los efectos, siempre que se cumplan las metas.
