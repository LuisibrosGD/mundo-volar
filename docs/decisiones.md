# Decisiones

Por qué el juego está hecho así. Antes de cambiar una de estas cosas, lee qué se ganó con ella. Las nuevas se agregan al final, con el mismo formato.

## 1. Three.js y TypeScript, sin motor de juegos

- **Por qué:** no hay nada que instalar para jugar, se prueba en el navegador y todo el proyecto es texto.
- **Se descartó:** Unity y Unreal, que tienen mejores herramientas de animación, pero piden instalar un motor.
- **Costo:** las poses, la capa y los efectos se programan a mano.

## 2. Un solo archivo HTML

- **Por qué:** se abre con doble clic y sin internet. El mismo archivo se publica en GitHub Pages.
- **Costo:** pesa unos 7 MB, y cada modelo o sonido nuevo lo hace crecer.

## 3. Reglas separadas del dibujo

- **Por qué:** el vuelo y los choques se prueban sin gráficos y en segundos.
- **Costo:** cada cosa nueva toca al menos dos archivos, uno de reglas y otro de dibujo.

## 4. El vuelo usa reglas propias; los objetos, Rapier

- **Por qué:** el vuelo tiene que sentirse bien, no ser realista, y así se prueba sin gráficos. A 250 m/s, el movimiento se revisa por delante para no atravesar paredes.
- **Costo:** el héroe no choca con los objetos sueltos; se los lleva por delante con una regla aparte.

## 5. Lo delgado se atraviesa

- **Por qué:** atorarse en un cable o un barandal a toda velocidad arruina el juego. Solo detienen los edificios y las cosas grandes.

## 6. Ciudad por código y con semilla

- **Por qué:** cada partida empieza igual, las pruebas siempre revisan la misma ciudad y no hay archivos pesados.
- **Costo:** mover un solo edificio a mano no es directo; se cambian las reglas que lo ponen.

## 7. Ventanas dibujadas en el sombreador

- **Por qué:** miles de ventanas con luz, reflejo y cuarto interior cuestan casi lo mismo que una pared lisa. Romper una es cambiar un dato en una tabla.
- **Costo:** la misma cuenta vive en TypeScript y en GLSL.

## 8. Cuerpos hechos con un script de Blender

- **Por qué:** los cambios se ven en el historial y el cuerpo se puede volver a generar.
- **Costo:** quien quiera modelar a mano tiene que reemplazar el `.glb` y respetar los nombres de las piezas.

## 9. Sin enemigos, marcadores ni daño

- **Por qué:** la meta es que volar sea divertido por sí solo. El héroe no muere y todo se repara con R.

## 10. La calidad automática solo baja

- **Por qué:** si también subiera, iría y vendría a cada rato, y cada cambio da un tirón.
- **Costo:** si la PC estaba ocupada con otra cosa, hay que elegirla de nuevo para volver a alta.

## 11. El aro congela el mundo por completo

- **Por qué:** así se elige con calma aunque vayas a toda velocidad entre edificios, y no hace falta aprender una tecla por poder.
- **Descartado:** cámara lenta mientras se elige. Se parecería demasiado al poder de tiempo lento.

## 12. Mirar y volar son lo mismo, salvo con el clic derecho

- **Por qué:** volar hacia donde miras es lo más natural y no pide otra mano. Pero así no se podía subir y ver abajo: para eso está la mirada libre.

## 13. El tiempo lento frena el mundo, no al héroe

- **Por qué:** así se siente como un poder. Si todo fuera más lento, solo sería una repetición en cámara lenta.
- **Costo:** hay dos relojes, y cada cosa nueva tiene que usar el que le toca.

## 14. La embestida no aturde

- **Por qué:** en un choque normal el héroe pierde el control; aquí es él quien golpea.
