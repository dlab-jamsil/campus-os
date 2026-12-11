import sys as _sys

# The in-browser runtime has no sys.exit; real PyQt programs end with sys.exit(app.exec()).
if not hasattr(_sys, 'exit'):
    def _exit(code=0):
        raise SystemExit(code)
    _sys.exit = _exit
if not hasattr(_sys, 'argv'):
    _sys.argv = ['main.py']
