# Pulso Territorial · Observatorio Socioecológico de Chile

**Autoría:** Joaquín Moreno  
**Edición vigente:** v1.3 · *Observatorio Austral* — mapa mundial completo con detalle integral en Chile, paleta accesible para daltonismo e hidrografía clicable independiente de los límites comunales.

## Novedades de v1.3 (30 de diciembre de 2026)

- **Identidad visual propia (no copia del MVP):** océano profundo luminoso (`#030b14 → #0d2b45`), hoja flotante de vidrio zafiro translúcido con franja superior espectral, dock compacto de capas y leyenda horizontal flotante.
- **Paleta validada para daltonismo** (*protanopia*, *deuteranopia*, *tritanopia*):
  - **Viridis** para pobreza comunal CASEN 2024 (`mul24` / `ing24`).
  - **Plasma** para geoquímica de minerales (`As`, `Cu`, `Fe`, `Mn`, `Zn`, `Pb`, `Mo`, `Hg`, `Cd`, `Ni`, `B`, `S`, `SO₄`, `Cl`, `CN`).
  - **Okabe-Ito + codificación redundante por forma** para descargas (`Minería` diamante bermellón, `Público/Estatal` cuadrado azul cielo, `Sanitaria/PTAS` triángulo amarillo, `Privado` círculo naranja) y `PTAP` en magenta vivo con doble halo blanco.
- **Mundo completo + detalle Chile:**
  - `180` países y `59` ciudades mundiales de referencia (**Natural Earth 50m**, dominio público) en un **planisferio único** (sin repeticiones al alejar) y mapa base opcional **OpenStreetMap (tono oscuro, sin API key)** / **Solo vector offline**.
- **Tipografía:** **OpenDyslexic** local (`fonts/`) para facilitar la lectura también a personas con dislexia.
  - `16` regiones (disueltas desde `345` comunas), `52` ciudades chilenas con etiquetas escaladas por zoom y selector rápido de región.
- **Hidrografía completa e independiente de comunas:**
  - **Ríos, esteros, lagos, lagunas/salares y 101 cuencas BNA** visibles por defecto y clicables **antes que los límites comunales** (además del modo **`Cuencas / Agua`** en un clic para ocultar comunas).
  - Fichas completas con atributos oficiales **BCN**, **Inventario de Lagos DGA**, **series históricas CR2/DGA** (gráficos SVG interactivos), **MPRWQ Patagonia**, **Hidrolínea DGA 2026 (provisional)**, **descargas SNIFA/RETC**, **geoquímica mineral** y **prensa verificada**.
- **Marca de agua de autoría:** patrón diagonal sutil **`Joaquín Moreno / PULSO TERRITORIAL`** sobre el mapa y sello en cabecera y fichas.

## Despliegue en Render / GitHub Pages

Incluye [`render.yaml`](render.yaml) para **Render Static Site** (`buildCommand: ""`, `staticPublishPath: .`) y `.nojekyll` para **GitHub Pages** (https://jo4quin-morib.github.io/Pulso-Territorial/).

## Atribución, privacidad y límites

- Detalle completo de fuentes, pruebas de accesibilidad y licencias en [`metodo.html`](metodo.html).
- Sin RUT, direcciones personales, correos ni nombres de laboratorios.
- La superposición espacial **no demuestra causalidad** ni exposición en agua potable.
