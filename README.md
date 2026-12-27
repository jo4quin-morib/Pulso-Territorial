# Observatorio Socioecológico de Chile

Sitio editorial simple, liviano y adaptable al celular para presentar las problemáticas socioecológicas de Chile en un formato ordenado y fácil de editar sin tocar el diseño.

## Cómo editar el contenido sin tocar el diseño

Todo el sitio lee dinámicamente dos archivos dentro de la carpeta `data/`:

1. **`data/contenido.json`**: textos de portada, descripción del territorio y sus macrozonas, las problemáticas (con su color, ilustración y 7 secciones fijas) y la página «Acerca de».
2. **`data/indicadores.csv`**: tabla maestra de cifras con 8 columnas fijas (`problematica,dimension,indicador,valor,unidad,anio,lugar,fuente`), editable en Excel, LibreOffice Calc o Google Sheets.

Los valores iniciales están marcados explícitamente como **`DEMOSTRACIÓN`** para no inventar datos reales y pueden reemplazarse en cualquier momento por cifras oficiales verificadas.
