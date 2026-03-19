from enum import Enum


class DataType(str, Enum):
    NUMERICO = "Numerico"
    TEXTO = "Texto"
    FECHA = "Fecha"


class RowType(str, Enum):
    SOLICITUD = "Solicitud"
    RESPUESTA = "Respuesta"
