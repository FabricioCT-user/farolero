"""La web en un navegador de verdad (Firefox sin ventana)."""

import os
import shutil
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

EN_CI = bool(os.environ.get("CI"))
if not EN_CI:
    pytest.importorskip("selenium")
    if shutil.which("firefox") is None:
        pytest.skip("Firefox no está instalado", allow_module_level=True)

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait

WEB = Path(__file__).resolve().parents[1] / "web"


class Servidor(SimpleHTTPRequestHandler):
    sin_modelo = False

    def do_GET(self):
        if self.sin_modelo and self.path.startswith("/modelo.json"):
            self.send_error(404)
        else:
            super().do_GET()

    def log_message(self, *_):
        pass


class ServidorSinModelo(Servidor):
    sin_modelo = True


def _servir(clase):
    servidor = ThreadingHTTPServer(("127.0.0.1", 0), partial(clase, directory=str(WEB)))
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    return servidor, f"http://127.0.0.1:{servidor.server_address[1]}/"


@pytest.fixture(scope="module")
def navegador():
    opciones = webdriver.FirefoxOptions()
    opciones.add_argument("-headless")
    driver = webdriver.Firefox(options=opciones)
    yield driver
    driver.quit()


@pytest.fixture(scope="module")
def direccion():
    servidor, url = _servir(Servidor)
    yield url
    servidor.shutdown()


def _abrir(navegador, url):
    navegador.set_window_size(1280, 900)
    navegador.get(url + "?semilla=7")
    navegador.execute_script(
        "window.errores = []; addEventListener('error', e => errores.push(e.message));"
        "addEventListener('unhandledrejection', e => errores.push(String(e.reason)));"
    )


def _esperar(navegador, condicion, segundos=20):
    return WebDriverWait(navegador, segundos).until(lambda _: condicion())


def _pulsar(navegador, selector):
    navegador.find_element(By.CSS_SELECTOR, selector).click()


def _tecla(navegador, tecla):
    navegador.find_element(By.ID, "canvas-principal").send_keys(tecla)


def _pasos(navegador):
    return int(navegador.find_element(By.ID, "paso-principal").text)


def _perder(navegador):
    """Choca contra la pared hasta que se apague un farol."""
    fin = navegador.find_element(By.ID, "fin-partida")
    for _ in range(400):
        if fin.is_displayed():
            return
        _tecla(navegador, Keys.ARROW_UP)
    pytest.fail("La partida no terminó")


def _sin_errores(navegador):
    assert navegador.execute_script("return window.errores") == []


def test_la_red_juega_sola(navegador, direccion):
    _abrir(navegador, direccion)
    _esperar(navegador, lambda: navegador.find_element(By.ID, "selector-etapa").is_enabled())
    _pulsar(navegador, "#btn-portada-mirar")
    _esperar(navegador, lambda: _pasos(navegador) >= 5)
    _sin_errores(navegador)


def test_jugar_perder_y_repasar(navegador, direccion):
    _abrir(navegador, direccion)
    _esperar(navegador, lambda: navegador.find_element(By.ID, "selector-etapa").is_enabled())
    _pulsar(navegador, "#btn-portada-jugar")
    assert _pasos(navegador) == 0
    _tecla(navegador, Keys.ARROW_RIGHT)
    _esperar(navegador, lambda: _pasos(navegador) == 1)
    _perder(navegador)
    assert len(navegador.find_elements(By.CSS_SELECTOR, "#lista-clasificacion li")) == 5
    _pulsar(navegador, "#btn-fin-repasar")
    assert navegador.find_elements(By.CSS_SELECTOR, ".btn-momento")
    _sin_errores(navegador)


def test_duelo_avanza_a_la_vez(navegador, direccion):
    _abrir(navegador, direccion)
    _pulsar(navegador, '[data-modo="contra"]')
    for rival in ("novato", "aprendiz", "red", "maestro"):
        _esperar(navegador, lambda: navegador.find_element(By.ID, "selector-etapa").is_enabled())
        _pulsar(navegador, f'[data-rival="{rival}"]')
        _tecla(navegador, Keys.ARROW_LEFT)
        _esperar(navegador, lambda: _pasos(navegador) == 1)
        assert navegador.find_element(By.ID, "paso-red").text == "1", rival
    _sin_errores(navegador)


def test_sin_modelo_se_puede_jugar(navegador):
    servidor, url = _servir(ServidorSinModelo)
    try:
        _abrir(navegador, url)
        _esperar(navegador, lambda: navegador.find_element(By.ID, "aviso-error").is_displayed())
        _pulsar(navegador, '.btn-modo[data-modo="jugar"]')
        _tecla(navegador, Keys.ARROW_RIGHT)
        _esperar(navegador, lambda: _pasos(navegador) == 1)
        _perder(navegador)
        _sin_errores(navegador)
    finally:
        servidor.shutdown()


@pytest.mark.parametrize("modo", ["jugar", "ver", "contra"])
def test_nada_se_sale_en_pantalla_estrecha(navegador, direccion, modo):
    _abrir(navegador, direccion)
    navegador.set_window_size(500, 850)
    _pulsar(navegador, f'.btn-modo[data-modo="{modo}"]')
    ancho, contenido = navegador.execute_script(
        "return [document.documentElement.clientWidth, document.documentElement.scrollWidth]"
    )
    assert contenido <= ancho
