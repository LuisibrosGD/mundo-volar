# Etapa 4, el barrio: plan de construcción

**Meta:** que volar entre los edificios, sobre el malecón y hasta el puente se sienta como estar en un lugar, no entre bloques.

**Diseño:** [diseno.md](diseno.md). **Etapa anterior:** [plan-3-heroes.md](plan-3-heroes.md).

**Arquitectura:** `src/core/blocks.ts` traza todo lo sólido y `src/core/details.ts` lo que solo se ve; ambos son datos puros, con pruebas. `src/world` los dibuja en grupo. Lo que detiene al héroe es siempre una caja de `blocks`; lo delgado (barandales, cables, letreros, toldos) se atraviesa, para que nunca se atore.

## Qué lleva

- **Edificios:** cuatro estilos de fachada (oficinas, franjas, piedra, ladrillo), torres escalonadas de varias formas, cuartos con fondo detrás de las ventanas encendidas, vidrios que reflejan el cielo, locales en la planta baja, cornisas y toldos.
- **Azoteas:** pretiles, tinacos, cuartos de escalera, aires, antenas y anuncios. Lo grande es sólido.
- **Calles:** banquetas, pasos peatonales, rayas, luz de los faroles sobre el piso (se apaga si tiras el farol) y árboles.
- **Malecón:** piso de ondas, barandal, palmeras y rocas en la orilla con espuma.
- **Plaza:** piso circular y fuente con agua.
- **Puente:** colgante, con cables, luces y estribos que lo apoyan en tierra.
- **Isla:** un faro que gira, para que cruzar el puente lleve a algún lado.
- **Aire:** neblina baja que la onda abre, y ciudad lejana al pie de las montañas.
- **Brillo de ventanas:** no debe pasar del que el usuario pidió bajar en la etapa 2.

## Riesgos que revisar

1. El héroe se atora entre cosas de azotea, en la fuente o en el faro.
2. Un auto, farol o banca nace encimado con algo sólido nuevo.
3. Las ventanas dibujadas y las que se rompen dejan de coincidir.
4. La neblina tapa la vista al volar rápido por la avenida, o no llega al mar y se ve el corte.
5. Menos de 60 cuadros por segundo a 1080p con ondas a plena carga.

## Tareas

1. **Trazo** (`core/blocks.ts`, `core/details.ts`, `core/props.ts`) con pruebas: avenidas libres, todo apoyado, nada encimado.
2. **Fachadas, azoteas y calles** (`world/city.ts`, `world/details.ts`).
3. **Puente, fuente y faro** (`world/landmarks.ts`).
4. **Neblina, reflejos y horizonte** (`world/mist.ts`, `world/sky.ts`, `world/sea.ts`).
5. **Comprobación:** pruebas, capturas desde la calle, el aire y la orilla, rendimiento y archivo final en Edge.

## Resultado

- 86 pruebas pasan, entre ellas 90 recorridos al azar por el barrio con los tres héroes: ninguno queda dentro de algo ni atorado.
- A 1080p con ondas a plena carga: unos 6 ms por cuadro en promedio en seis puntos del barrio; al soltar una onda, algún cuadro suelto llega a 20 ms. Queda para la etapa 5.
- En calidad baja se quita la neblina.
