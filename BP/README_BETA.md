# WATI Lens v1.0.0

## Item de configuración

Lens entrega `Ajustes de WATI Lens` automáticamente una vez por jugador. Si se pierde, también puede recuperarse en mesa de crafteo:

```text
GAG
CRC
GAG

G = Panel de vidrio
A = Fragmento de amatista
C = Lingote de cobre
R = Redstone
```

## Personalización avanzada

Lens organiza sus ajustes en General, Personalización y Avanzado. La sección Personalización permite ajustar por jugador:

- Marcos Lens: morado clásico, grafito, esmeralda, azul, dorado, carmesí y aqua.
- Marcos JAWA: Bedrock, clásico, consola, elegante verde/azul/morado/dorado, piedra, madera, hierro, lingote de oro, diamante y variantes sin borde.
- Opacidad del marco, tamaño del HUD, posición normal y posición alternativa al agacharse.
- Modo compacto/extendido, vida siempre numérica y estilo de inventario WAILA/JAWA/oscuro/limpio/texto.
- Espacios de inventario: 9 espacios (8 objetos + más), 18 espacios (17 objetos + más) o 27 espacios (26 objetos + más).

General incluye presets de módulos: mínimo, equilibrado y detallado.

## WATI Knowledge Bridge

Lens combina tres capas:
1. Provider dinámico del addon (estado vivo/específico).
2. Script API / observación runtime.
3. WATI Core Knowledge Schema 2 / facts estáticos.

WATI Core es opcional para que Lens no se rompa si falta, pero v3.2.0 es la versión recomendada para activar el Bridge completo.

Con WATI Core v3.2.0, Lens también puede leer y mostrar los encantamientos runtime de entidades de Better on Bedrock cuando Core declara el contrato de propiedades correspondiente.

Debug: mira un objetivo y ejecuta `/scriptevent wati_lens:debug_knowledge`.
