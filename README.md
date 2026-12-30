# Pulso Territorial · Observatorio Socioecológico de Chile

**Autoría:** Joaquín Moreno  
**Edición vigente:** v1.2 · Estilo editorial claro (inspirado en Pharos) sobre mapa base OpenStreetMap con marca de agua de autoría.

Mapa interactivo estático que integra hidrografía nacional, series históricas de caudales (CR2/DGA), descargas industriales/públicas/sanitarias a ríos (SNIFA 2024–2025 + RETC 2017–2019), minería y geoquímica mineral (SERNAGEOMIN), plantas potabilizadoras (PTAP magenta + SSR/APR rurales MOP DOH) y nivel socioeconómico comunal (MDSF CASEN SAE 2024/2022).

## Cómo desplegar en Render desde GitHub (Static Site)

Este repositorio incluye [`render.yaml`](render.yaml) para despliegue estático sin servidor ni compilación:

1. Entra a [Render Dashboard](https://dashboard.render.com/) y selecciona **New + → Static Site** (o **Blueprint**).
2. Conecta tu cuenta de GitHub y elige el repositorio **`jo4quin-morib/Pulso-Territorial`**, rama **`main`**.
3. Configura:
   - **Build Command:** *(vacío)*
   - **Publish Directory:** `.`
4. Pulsa **Create Static Site**. Render publicará automáticamente en una URL `https://<nombre>.onrender.com/` con HTTPS.

También es compatible con GitHub Pages: https://jo4quin-morib.github.io/Pulso-Territorial/

## Qué incluye v1.2 (30 de diciembre de 2026)

- **Estilo editorial claro** (`#f7f7f5` / `#ffffff` / terracota `#8a3b2f`) con **mapa base OpenStreetMap** y leyenda flotante inferior izquierda con recuento de comunas por clase.
- **Marca de agua «Joaquín Moreno»** sobre el mapa y sello de autoría en la barra superior, atribución y fichas.
- **562 puntos de descarga** (`515` SNIFA 2024–2025 + `47` PTAS RETC 2017–2019 pre-quiebre 2020) filtrables por receptor (*ríos/lagos* vs *todos*) y actor (*Minería*, *Público/Estatal*, *Sanitaria/PTAS*, *Privado*).
- **Minería y minerales:** `39` FURE, `839` relaves 2026, `3.330` faenas activas agrupadas, `6.097` sedimentos fluviales y `2.607` muestras geoquímicas de relaves (3 matrices estrictamente separadas).
- **Plantas potabilizadoras (PTAP):** `139` PTAP urbanas destacadas en **magenta con halo blanco** (© OpenStreetMap contributors, ODbL — cobertura no exhaustiva) + capa opcional de `2.500` SSR/APR rurales (MOP DOH).
- **Nivel socioeconómico comunal:** MDSF CASEN SAE 2024 y 2022 (`345` comunas con IC 95 %, rampa terracota de quintiles nacionales) + Censo 2024 (origen del agua).

## Atribución, privacidad y límites

- Detalle completo de fuentes y licencias en [`metodo.html`](metodo.html).
- Sin RUT, direcciones personales, correos ni nombres de laboratorios.
- La superposición espacial **no demuestra causalidad** ni exposición en agua potable.
