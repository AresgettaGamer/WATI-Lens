# Release v1.0.0 — Primera versión pública

- Promueve WATI Lens a release pública sobre la beta aprobada v0.10.7.
- Añade HUD WAILA/WAWLA configurable para bloques, entidades e items.
- Incluye item de configuración con entrega automática, receta de respaldo y menú por secciones.
- Añade personalización de marcos, opacidad, tamaño, posición, modo compacto, vida numérica e inventarios gráficos/texto.
- Integra WATI Knowledge Bridge con Core v3.2.0 para facts estáticos y encantamientos runtime de Better on Bedrock.
- Congela WATI Lens Provider SDK v1 para addons que quieran registrar datos dinámicos propios.
- Incluye atribuciones MIT para recursos derivados/adaptados de WAILA de r4isen1920 y JAWA.

# Beta v0.10.7 — Hotfix encantamientos BoB

- Mueve la línea de encantamiento debajo del espacio reservado para vida, armadura y efectos para evitar solapes.
- Muestra el encantamiento BoB sin depender de la opción de efectos al agacharse.
- Requiere el Core v3.2.0 corregido para cubrir también entidades como `minecraft:zombie`.

# Beta v0.10.6 — Encantamientos BoB vía Core

- Lee el contrato `entityEnchantments` entregado por WATI Core para entidades de Better on Bedrock.
- Muestra el encantamiento runtime de la entidad mirada cuando BoB marca `better_on_bedrock:enchanted`.
- Mantiene compatibilidad: si Core no tiene ese fact, Lens no cambia su comportamiento.

# Beta v0.10.5 — Limpieza del item de ajustes

- Elimina el botón nativo `Usar objeto` del item `Ajustes de WATI Lens`.
- Mantiene la apertura por uso del item desde script, la entrega automática y la receta de respaldo.

# Beta v0.10.4 — Item de configuración final

- Entrega `wati_lens:settings` automáticamente una vez por jugador al cargar Lens.
- Añade receta de respaldo con `unlock`: paneles de vidrio, amatista, cobre y redstone.
- Cambia el icono del item de configuración a un engranaje/lente azul.
- Mantiene el comando `/scriptevent wati_lens:settings` como respaldo técnico.

# Beta v0.10.3 — Estilos integrados y espacios claros

- Integra los temas como estilos: `Gráfico WAILA`, `Gráfico JAWA`, `Gráfico oscuro`, `Gráfico limpio` y `Resumen de texto`.
- Elimina la opción separada de tema de inventario.
- Renombra el máximo a `27 espacios (26 objetos + más)` para reflejar la cuadrícula real.
- Corrige el texto de overflow en la cuadrícula de 9 espacios.
- Corrige el último hueco de la cuadrícula grande usando 27 espacios internos.

# Beta v0.10.2 — Inventarios WAILA/JAWA por slots

- Reemplaza `Gráfico extendido` por `Gráfico JAWA`; el tamaño de cuadrícula ahora depende sólo de `Slots visibles`.
- Añade cuadrícula de cofre de 9 slots, mantiene 18 slots y usa 26 slots como máximo seguro.
- Limita los temas de inventario al estilo JAWA y los marca como tal en la configuración.
- Corrige los warnings de UI por variable de textura de inventario no encontrada.

# Beta v0.10.1 — Hotfix de tamaño e inventarios

- Elimina la propiedad UI `scale`, que Bedrock marcaba como desconocida en `wati_lens_main.main`.
- Cambia el tamaño del HUD mediante tamaño de marco, icono y texto principal.
- Hace visibles los temas de inventario con texturas propias de bordes claro/oscuro.
- Añade estilo `Gráfico extendido (cofres)` con hasta 26 slots visibles sin tocar la hotbar.

# Beta v0.10.0 — Personalización avanzada

- Añade opacidad de marco, tamaño del HUD y posición alternativa al agacharse.
- Añade modo compacto/extendido y opción para mostrar siempre la vida como número.
- Añade tema de inventario, límite de slots visibles y presets de módulos.
- Mantiene cerrada la línea v0.9.x de marcos Lens/JAWA sin cambiar sus texturas aprobadas.

# Beta v0.9.6 — Marcos Lens/JAWA finales

- Regenera los seis marcos recoloreados de Lens usando la geometría 9x9 de JAWA Bedrock.
- Usa `nineslice_size: [4,4,4,4]` y `base_size: [9,9]` para esos marcos, igual que el estilo JAWA Bedrock.
- Mantiene los 14 estilos JAWA y la atribución MIT añadidos en v0.9.5.

# Beta v0.9.5 — Marcos redondeados y estilos JAWA

- Ajusta los marcos recoloreados de Lens con recorte extra en las esquinas para acercarlos al borde redondeado del tooltip morado clásico.
- Añade estilos de marco de JAWA v1.0.2 como opciones de Personalización.
- Incluye atribución MIT separada para las texturas JAWA usadas.
- Mantiene `Morado clásico` como valor predeterminado.

# Beta v0.9.4 — Nine-slice de marcos custom

- Vuelve a texturas separadas por color y elimina el atlas del flujo de render.
- Añade definición `.json` de nine-slice a cada marco recoloreado: `nineslice_size: 4`, `base_size: [16, 16]`.
- Mantiene `Guardar` y retorno al menú principal después de guardar cada categoría.

# Beta v0.9.3 — Atlas de marcos y navegación de ajustes

- Cambia los marcos a un único atlas `watiLensBorders.png` con textura literal y UV variable.
- Renombra el botón nativo de formularios a `Guardar`.
- Al guardar una categoría, vuelve al menú principal de ajustes.
- Mueve `ID técnico` a Avanzado.

# Beta v0.9.2 — Hotfix de marcos paletizados

- Regenera los marcos recoloreados con el mismo formato paletizado que `purpleBorder.png`.
- Mueve `Contenido de contenedores` a Avanzado y deja `Estilo de inventario` sólo en Personalización.
- Mantiene las texturas de JAWA fuera del paquete por ahora; la licencia MIT ya está confirmada para una integración posterior con atribución.

# Beta v0.9.1 — Configuración por secciones y hotfix de marcos

- Reorganiza la configuración en tres secciones: General, Personalización y Avanzado.
- Mueve los marcos recoloreados al mismo directorio de UI que el marco clásico para que Bedrock los renderice con el mismo comportamiento.
- Mantiene el marco morado clásico como valor predeterminado.
- Mantiene Knowledge Bridge, Provider SDK v1, Dynamic Data Protocol v1 y fallback `hasitem` sin cambios.

# Beta v0.9.0 — Personalización inicial

- Añade ajuste por jugador para elegir color del marco del HUD.
- Añade seis marcos recoloreados desde el marco clásico de Lens: grafito, esmeralda, azul, dorado, carmesí y aqua.
- Mantiene el marco morado clásico como valor predeterminado.
- Conserva el protocolo de Knowledge Bridge, Provider SDK v1, Dynamic Data Protocol v1 y fallback `hasitem` sin cambios.
- No es Release v1.0.0: faltan más opciones de personalización antes de publicar Lens como versión final.

# Beta v0.8.0 — WATI Knowledge Bridge

- Añade cliente de `wati:knowledge` (Codex Protocol 3) en paralelo al lookup v1.
- Consume Knowledge Schema 2 / `facts` cuando WATI Core v3.1.0 está presente.
- Usa facts de Core como fuente preferente para metadatos estáticos de armadura/herramientas, con fallbacks locales si Core falta o aún no responde.
- Añade `/scriptevent wati_lens:debug_knowledge` para inspeccionar el perfil/facts del objetivo.
- Mantiene WATI Lens Provider Protocol v1 y Dynamic Data Protocol v1 congelados.
- Sigue siendo compatible de forma degradada con WATI Core v3.0.0 (Knowledge Schema 1).
