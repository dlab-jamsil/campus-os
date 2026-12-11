import _qtb


class _Signal:
    """A bound signal: connect / disconnect / emit, like a PyQt signal on an instance."""

    def __init__(self):
        self._slots = []

    def connect(self, slot):
        self._slots.append(slot)

    def disconnect(self, slot=None):
        if slot is None:
            self._slots = []
        elif slot in self._slots:
            self._slots.remove(slot)

    def emit(self, *args):
        for slot in list(self._slots):
            n = _qtb.arity(slot)
            if n < len(args):
                slot(*args[:n])
            else:
                slot(*args)


class pyqtSignal:
    """Declared on a class (my_signal = pyqtSignal(int)); each instance gets its own signal."""

    def __init__(self, *types, **kwargs):
        self._key = '_qtsig_' + str(id(self))

    def __get__(self, obj, objtype=None):
        if obj is None:
            return self
        sig = obj.__dict__.get(self._key)
        if sig is None:
            sig = _Signal()
            obj.__dict__[self._key] = sig
        return sig


def pyqtSlot(*types, **kwargs):
    def deco(fn):
        return fn
    return deco


class Qt:
    class AlignmentFlag:
        AlignLeft = 1
        AlignRight = 2
        AlignHCenter = 4
        AlignJustify = 8
        AlignTop = 32
        AlignBottom = 64
        AlignVCenter = 128
        AlignCenter = 132

    class Orientation:
        Horizontal = 1
        Vertical = 2

    class CheckState:
        Unchecked = 0
        PartiallyChecked = 1
        Checked = 2

    class TextFormat:
        PlainText = 0
        RichText = 1
        AutoText = 2


class QSize:
    def __init__(self, w=0, h=0):
        self._w = w
        self._h = h

    def width(self):
        return self._w

    def height(self):
        return self._h


class QTimer:
    def __init__(self, parent=None):
        self.timeout = _Signal()
        self._tid = _qtb.timer_new()
        self._interval = 0
        self._single = False
        self._active = False

    def start(self, msec=None):
        if msec is not None:
            self._interval = msec
        self._active = True
        _qtb.timer_start(self._tid, self._interval, self._fire)

    def _fire(self):
        if self._single:
            self.stop()
        self.timeout.emit()

    def stop(self):
        self._active = False
        _qtb.timer_stop(self._tid)

    def setInterval(self, msec):
        self._interval = msec
        if self._active:
            self.start()

    def interval(self):
        return self._interval

    def isActive(self):
        return self._active

    def setSingleShot(self, single):
        self._single = bool(single)

    def isSingleShot(self):
        return self._single

    @staticmethod
    def singleShot(msec, slot):
        t = QTimer()
        t.setSingleShot(True)
        t.timeout.connect(slot)
        t.start(msec)
        return None
