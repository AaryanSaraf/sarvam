import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.gzip import GZipMiddleware

from server import guests
from server.config import sarvam_key
from server.db import Db
from server.ledger import invites, pay
from server.ledger import routes as ledger
from server.ledger import talk as home
from server.sarvam import SarvamProblem
from server.splits import routes as splits

log = logging.getLogger("paisay")
WEB = Path(__file__).parent.parent / "web" / "dist"

app = FastAPI(title="PaiSay", docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
# The website's script is a third of the size this way
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.include_router(guests.router)
app.include_router(splits.router)
app.include_router(ledger.router)
app.include_router(home.router)
app.include_router(pay.router)
app.include_router(invites.router)


@app.exception_handler(SarvamProblem)
def sarvam_problem(_: Request, problem: SarvamProblem) -> JSONResponse:
    return JSONResponse({"detail": str(problem)}, status_code=502)


@app.exception_handler(RequestValidationError)
def does_not_fit(_: Request, error: RequestValidationError) -> JSONResponse:
    """Only the reason. FastAPI's own answer repeats the input, and can't write exact fractions."""
    return JSONResponse({"detail": "; ".join(str(one["msg"]) for one in error.errors())}, status_code=422)


@app.get("/api/health")
def health(db: Db, response: Response) -> dict:
    try:
        db.execute(text("select 1"))
        database = True
    except SQLAlchemyError:
        log.exception("Database check failed")
        database = False
        response.status_code = 503
    return {"database": database, "sarvam_key": bool(sarvam_key())}


@app.get("/{path:path}", include_in_schema=False)
def web(path: str) -> FileResponse:
    """The built web app. Unknown paths get index.html, because the browser does the routing."""
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404)
    file = (WEB / path).resolve()
    if file.is_relative_to(WEB) and file.is_file():
        # Vite puts a content hash in every name under assets/, so those never change
        cache = "public, max-age=31536000, immutable" if path.startswith("assets/") else "no-cache"
        return FileResponse(file, headers={"Cache-Control": cache})
    if path.startswith("assets/") or not (WEB / "index.html").is_file():
        raise HTTPException(404)
    return FileResponse(WEB / "index.html", headers={"Cache-Control": "no-cache"})
