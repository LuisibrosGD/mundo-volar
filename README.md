# Mundo Volar

Juego 3D para el navegador en el que eres un superhéroe oscuro que vuela sobre una ciudad al anochecer. Sin enemigos ni misiones: aceleras hasta romper la barrera del sonido, frenas en seco y caes con un impacto que manda todo a volar.

![Eclipse suelta su onda junto a la fuente de la plaza](docs/img/plaza.jpg)

**[Jugar ahora](https://luisibrosgd.github.io/mundo-volar/)** en Chrome o Edge. Hace falta computadora, con teclado y mouse.

Para jugar sin internet, descarga [`Mundo Volar.html`](Mundo%20Volar.html) y ábrelo con doble clic.

| | |
|---|---|
| ![El barrio visto desde el aire](docs/img/barrio.jpg) | ![Espectro acelera por la avenida](docs/img/velocidad.jpg) |

## Controles

| Tecla | Acción |
|---|---|
| Mouse | Mirar y dirigir el vuelo |
| W, S | Avanzar; frenar o retroceder |
| A, D | Desplazarse a los lados |
| Espacio | Un toque salta; mantener y soltar, salto alto; dos toques, volar. Volando, subir |
| Shift | Correr o acelerar al máximo |
| Q | Bajar; mantenida a buena altura, picada |
| C | Dejar de volar y caer: mientras más alto, más fuerte el golpe |
| Clic | Usar el poder. Onda y telequinesis: mantener y soltar. Rayo: mantener. Embestida y tiempo lento: un clic |
| Clic derecho (mantener) | Ver a otro lado sin cambiar el rumbo |
| E (mantener) | Detener el mundo y elegir poder con el mouse |
| 1, 2, 3 | Cambiar de héroe |
| R | Reparar el barrio |
| Esc | Pausa |

## Los tres héroes

- **Eclipse:** equilibrado. Su onda es una corona solar que lo barre todo.
- **Espectro:** el más rápido y ágil. Su onda atrae las cosas y luego las expulsa.
- **Obsidiana:** lento y brutal. Su onda agrieta el suelo y lanza rocas.

Con E se elige entre cinco poderes, que cada héroe usa a su estilo:

- **Onda:** empuja todo alrededor; más fuerte cuanto más rápido vienes.
- **Rayo:** rompe ventanas y empuja lo que toca.
- **Telequinesis:** levanta autos, postes y bancas, los lleva flotando y los lanza.
- **Embestida:** sale disparado en línea recta y rompe lo que roza.
- **Tiempo lento:** el mundo se frena, tú no. Los demás poderes se pueden usar mientras dura.

![Obsidiana agrieta la plaza al caer](docs/img/onda.jpg)

## Desarrollo

Requiere Node.js 22 (22.12 o más nuevo) o 24. Blender solo hace falta para cambiar los cuerpos de los héroes.

```
npm install
npm run dev      # juego en http://localhost:5174
npm test         # pruebas de las reglas
npm run check    # tipos
npm run build    # tipos, dist/ y "Mundo Volar.html"
```

Hecho con TypeScript, Three.js, Rapier, Vite y Vitest. La ciudad, los efectos y los sonidos se generan por código.

## Documentación

| Documento | Para qué sirve |
|---|---|
| [docs/diseno.md](docs/diseno.md) | Qué es el juego, sus reglas y sus metas |
| [docs/arquitectura.md](docs/arquitectura.md) | Cómo está organizado por dentro y cuáles son sus límites |
| [docs/ampliar.md](docs/ampliar.md) | Pasos para agregar un héroe, poder, onda, objeto, edificio, ajuste o tecla |
| [docs/decisiones.md](docs/decisiones.md) | Por qué se eligió cada cosa y qué se descartó |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Cómo hacer un cambio y revisarlo |
| Planes de las etapas [1](docs/plan-1-vuelo.md), [2](docs/plan-2-onda.md), [3](docs/plan-3-heroes.md), [4](docs/plan-4-barrio.md), [5](docs/plan-5-sonido.md) y [6](docs/plan-6-poderes.md) | Historia de la construcción |

## Estado

- [x] Etapa 1: vuelo
- [x] Etapa 2: onda y objetos
- [x] Etapa 3: los tres héroes
- [x] Etapa 4: barrio
- [x] Etapa 5: sonido, ajustes y rendimiento
- [x] Etapa 6: aro de poderes, rayo, telequinesis, embestida y tiempo lento
