# Cómo contribuir

## Preparar

Necesitas Node.js 22 (22.12 o más nuevo) o 24.

```
npm install
npm run dev
```

El juego abre en http://localhost:5174. El puerto es fijo: si está ocupado, Vite avisa y no arranca.

## Hacer un cambio

1. Crea una rama desde `main`.
2. Si cambias una regla, escribe primero su prueba en `tests/`.
3. Haz el cambio. Los pasos para lo más común están en [docs/ampliar.md](docs/ampliar.md).
4. Revisa que todo pase:
   ```
   npm test
   npm run build
   ```
5. Juega un momento con lo que cambiaste, con la consola del navegador abierta y sin errores.
6. Actualiza la documentación si cambió una regla, una tecla o un límite.
7. Abre un pull request que diga qué cambia y por qué.

`npm run build` vuelve a generar `Mundo Volar.html`, que sí se guarda en el repositorio. Inclúyelo solo cuando el cambio esté terminado, porque pesa unos 7 MB y cada versión se queda en el historial.

## Reglas del código

- Nombres de código en inglés; comentarios y textos en español de México, cortos y claros.
- Los comentarios dicen por qué, no qué.
- `src/core` no importa Three.js ni toca el DOM.
- Las reglas devuelven eventos; no llaman a efectos ni a sonidos.
- El azar que decide dónde va algo sale de `random(seed)`, no de `Math.random()`.
- Nada de héroes, nombres ni emblemas existentes: los personajes son originales.

## Qué revisan las pruebas

| Archivo | Revisa |
|---|---|
| `flight.test.ts` | Velocidades, saltos, picada, caída, embestida, choques y agua |
| `wave.test.ts` | Carga, alcance y diferencias entre las ondas |
| `powers.test.ts`, `beam.test.ts` | Elección en el aro; puntería, alcance y barrido del rayo |
| `grip.test.ts`, `tempo.test.ts` | Qué levanta la telequinesis y cómo lo lanza; duración del tiempo lento |
| `glance.test.ts` | Mirada libre: topes y regreso |
| `props.test.ts` | Objetos sueltos, árboles y física |
| `glass.test.ts` | Qué ventanas se rompen |
| `blocks.test.ts` | Trazo de la ciudad: nada flota, se encima ni tapa las avenidas |
| `city.test.ts` | 90 recorridos al azar sin atorarse ni quedar dentro de algo |
| `sound.test.ts` | Qué se oye en cada lugar y de qué lado |
| `pace.test.ts` | Cuándo baja la calidad automática |
| `world.test.ts`, `camera.test.ts`, `settings.test.ts` | Geometría, cámara y ajustes guardados |

El dibujo, el timbre de los sonidos y cómo se siente el juego no tienen prueba automática: hay que verlos y oírlos.

## Publicar

Cada cambio que llega a `main` corre las pruebas y, si pasan, se publica solo en https://luisibrosgd.github.io/mundo-volar/. Lo hace `.github/workflows/publicar.yml`.
