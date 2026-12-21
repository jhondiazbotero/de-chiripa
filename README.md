# Azar · ruleta y dados

Una ruleta para elegir nombres al azar y dados de 2 a 100 caras que puedes pintar y escribir como quieras. Funciona en el navegador, sin registro y sin servidor.

**Pruébala:** https://jhondiazbotero.github.io/ruleta-y-dados/

![Ruleta con ocho nombres](docs/images/ruleta.webp)

![Dos dados de colores para jugar Jenga](docs/images/dados-jenga.webp)

## Qué trae

**Ruleta**

- Hasta 100 opciones, una por línea. Si repites una, tiene más probabilidad.
- Puntero que golpea cada sector, luces en el aro y confeti al final.
- Ocultar el resultado para que no vuelva a salir, o quitarlo solo al cerrarlo.
- Cuatro paletas de color, tres duraciones de giro y título opcional.

**Dados**

- De 2 a 100 caras. Los de 4, 6, 8, 12 y 20 tienen su forma clásica; los de 10 a 24 caras pares son trapezoedros; el de 2 es una moneda, y los demás son prismas que ruedan.
- Cada cara con su propio texto y color. Sirve para el Jenga de colores, para un dado de sí o no o para lo que se te ocurra.
- Hasta 6 dados a la vez, con el total cuando todas las caras son números.
- Puntos en vez de números en el dado de 6.
- Los dados se dibujan en 3D con una proyección propia sobre canvas: rebotan, giran y caen con la cara del resultado hacia arriba.

**En los dos modos**

- El resultado sale de `crypto.getRandomValues`, sin sesgo de módulo, antes de que empiece la animación.
- Historial de los últimos resultados.
- Enlace para compartir la configuración (va en la dirección, no se guarda en ningún lado).
- Espacio o Enter para girar o lanzar, Escape para cerrar el resultado.
- Sonidos hechos con Web Audio, que se pueden silenciar.
- Pantalla completa para proyectar.
- Todo se guarda solo en el navegador (`localStorage`).

## Cómo correrla en tu equipo

No necesita instalar nada. Basta un servidor de archivos estáticos:

```bash
python3 -m http.server 8000
```

y abrir `http://localhost:8000`.

## Estructura

```
index.html          página única
css/app.css         estilos
js/app.js           pestañas, atajos, compartir y pantalla completa
js/wheel.js         ruleta
js/dice.js          panel de los dados
js/dice-render.js   dibujo y animación de los dados
js/geometry.js      sólidos, cuaterniones y ajuste del texto a cada cara
js/rng.js           azar criptográfico
js/sound.js         sonidos
js/confetti.js      confeti
```

HTML, CSS y JavaScript sin frameworks ni dependencias.

## Licencias

- Código: MIT (ver `LICENSE`).
- Fuente Bricolage Grotesque: SIL Open Font License 1.1 (`assets/fonts/OFL-BricolageGrotesque.txt`).
