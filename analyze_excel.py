import pandas as pd

df = pd.read_excel('PBA-Laboratorios201125-dev.xlsx', header=0)

print('=== COLUMNAS DEL EXCEL ===')
for i, col in enumerate(df.columns):
    print(f'{i}: {col}')

print('\n=== PRIMERAS 30 FILAS ===')
cols_mostrar = ['Solicitud o Respuesta', 'Codigo Snomed', 'Descripcion Practica', 
                'Loinc', 'Descripcion', 'Tipo de dato', 'Unidad medicion']

if all(c in df.columns for c in cols_mostrar):
    print(df[cols_mostrar].head(30).to_string())
else:
    print('Columnas esperadas no encontradas. Mostrando primeras 7 columnas:')
    print(df.iloc[:30, :7].to_string())

print(f'\n=== ESTADÍSTICAS ===')
print(f'Total filas: {len(df)}')
print(f'Total columnas: {len(df.columns)}')

if 'Solicitud o Respuesta' in df.columns:
    print(f'\nDistribución Solicitud/Respuesta:')
    print(df['Solicitud o Respuesta'].value_counts())
