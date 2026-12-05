"""Minimal libpq binding (parameterised queries only), so the dev server needs no pip packages."""
import ctypes as C, ctypes.util
lib = C.CDLL(ctypes.util.find_library("pq") or "libpq.so.5")
for name, res, args in [
    ("PQconnectdb", C.c_void_p, [C.c_char_p]), ("PQstatus", C.c_int, [C.c_void_p]), ("PQfinish", None, [C.c_void_p]),
    ("PQerrorMessage", C.c_char_p, [C.c_void_p]), ("PQclear", None, [C.c_void_p]), ("PQresultStatus", C.c_int, [C.c_void_p]),
    ("PQresultErrorField", C.c_char_p, [C.c_void_p, C.c_int]), ("PQntuples", C.c_int, [C.c_void_p]), ("PQnfields", C.c_int, [C.c_void_p]),
    ("PQgetvalue", C.c_char_p, [C.c_void_p, C.c_int, C.c_int]), ("PQgetisnull", C.c_int, [C.c_void_p, C.c_int, C.c_int]),
    ("PQexecParams", C.c_void_p, [C.c_void_p, C.c_char_p, C.c_int, C.c_void_p, C.POINTER(C.c_char_p), C.c_void_p, C.c_void_p, C.c_int]),
]:
    f = getattr(lib, name); f.restype = res; f.argtypes = args

class DBError(Exception):
    def __init__(self, message, code): super().__init__(message); self.message, self.code = message, code

class Conn:
    def __init__(self, dsn):
        self.c = lib.PQconnectdb(dsn.encode())
        if lib.PQstatus(self.c) != 0: raise RuntimeError(lib.PQerrorMessage(self.c).decode())
    def q(self, sql, *params):
        arr = (C.c_char_p * len(params))(*[None if p is None else str(p).encode() for p in params])
        r = lib.PQexecParams(self.c, sql.encode(), len(params), None, arr, None, None, 0)
        try:
            if lib.PQresultStatus(r) not in (1, 2):
                m = lib.PQresultErrorField(r, ord("M")); code = lib.PQresultErrorField(r, ord("C"))
                raise DBError((m or b"Database error").decode(), (code or b"").decode())
            return [[None if lib.PQgetisnull(r, i, j) else lib.PQgetvalue(r, i, j).decode()
                     for j in range(lib.PQnfields(r))] for i in range(lib.PQntuples(r))]
        finally: lib.PQclear(r)
    def __enter__(self): return self
    def __exit__(self, *a): lib.PQfinish(self.c)
