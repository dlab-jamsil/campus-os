import _qtb
from PyQt6.QtCore import _Signal, Qt, QSize
from PyQt6.QtGui import QFont, QPixmap


def _size_args(w, h):
    if h is None:
        return w.width(), w.height()
    return w, h


# ---------------------------------------------------------------- application

class QApplication:
    _inst = None

    def __init__(self, argv=None):
        QApplication._inst = self

    @staticmethod
    def instance():
        return QApplication._inst

    def exec(self):
        return _qtb.exec_wait()

    def quit(self):
        _qtb.quit()

    def setStyle(self, *args):
        pass

    def setFont(self, *args):
        pass

    def setStyleSheet(self, css):
        pass

    def processEvents(self, *args):
        pass


# ---------------------------------------------------------------- base widget

class QWidget:
    _kind = 'widget'

    def __init__(self, parent=None, *args, **kwargs):
        self._id = _qtb.create(self._kind)
        self._parent = parent if isinstance(parent, QWidget) else None
        self._layout = None
        self._title = ''
        self._name = ''
        if self._parent is not None:
            _qtb.append(self._parent._id, self._id, {})

    # windows
    def show(self):
        if self._parent is None:
            _qtb.window(self._id, self._title or 'python')
        else:
            _qtb.set(self._id, 'visible', True)

    def hide(self):
        _qtb.set(self._id, 'visible', False)

    def close(self):
        _qtb.close(self._id)
        return True

    def setVisible(self, visible):
        if visible:
            self.show()
        else:
            self.hide()

    def isVisible(self):
        return _qtb.get(self._id, 'visible')

    def setWindowTitle(self, title):
        self._title = str(title)
        _qtb.set(self._id, 'title', self._title)

    def windowTitle(self):
        return self._title

    # layout
    def setLayout(self, layout):
        self._layout = layout
        layout._owner = self
        _qtb.append(self._id, layout._id, {})

    def layout(self):
        return self._layout

    # size
    def resize(self, w, h=None):
        w, h = _size_args(w, h)
        _qtb.set(self._id, 'size', [w, h])

    def setGeometry(self, x, y, w, h):
        self.resize(w, h)

    def setFixedSize(self, w, h=None):
        w, h = _size_args(w, h)
        _qtb.set(self._id, 'fixed', [w, h])

    def setFixedWidth(self, w):
        _qtb.set(self._id, 'fixedWidth', w)

    def setFixedHeight(self, h):
        _qtb.set(self._id, 'fixedHeight', h)

    def setMinimumSize(self, w, h=None):
        w, h = _size_args(w, h)
        _qtb.set(self._id, 'minSize', [w, h])

    def setMinimumWidth(self, w):
        _qtb.set(self._id, 'minSize', [w, 0])

    def setMinimumHeight(self, h):
        _qtb.set(self._id, 'minSize', [0, h])

    def setMaximumWidth(self, w):
        _qtb.set(self._id, 'maxWidth', w)

    def width(self):
        return _qtb.get(self._id, 'width')

    def height(self):
        return _qtb.get(self._id, 'height')

    def size(self):
        return QSize(self.width(), self.height())

    def move(self, *args):
        pass

    # state and looks
    def setEnabled(self, enabled):
        _qtb.set(self._id, 'enabled', bool(enabled))

    def setDisabled(self, disabled):
        self.setEnabled(not disabled)

    def isEnabled(self):
        return _qtb.get(self._id, 'enabled')

    def setStyleSheet(self, css):
        _qtb.set(self._id, 'style', str(css))

    def setFont(self, font):
        _qtb.set(self._id, 'font', font._css())

    def setToolTip(self, text):
        _qtb.set(self._id, 'tooltip', str(text))

    def setObjectName(self, name):
        self._name = str(name)

    def objectName(self):
        return self._name

    def setFocus(self, *args):
        _qtb.set(self._id, 'focus', True)

    def update(self, *args):
        pass

    def repaint(self, *args):
        pass

    def adjustSize(self):
        pass

    def setSizePolicy(self, *args):
        pass

    def setContentsMargins(self, *args):
        pass

    def deleteLater(self):
        _qtb.remove(self._id)

    def parent(self):
        return self._parent


class QFrame(QWidget):
    pass


class QMainWindow(QWidget):
    _kind = 'mainwindow'

    def __init__(self, parent=None, *args, **kwargs):
        QWidget.__init__(self, parent)
        self._central = None
        self._status = None

    def setCentralWidget(self, widget):
        self._central = widget
        _qtb.set(self._id, 'central', widget._id)

    def centralWidget(self):
        return self._central

    def statusBar(self):
        if self._status is None:
            self._status = QStatusBar()
            _qtb.set(self._id, 'status', self._status._id)
        return self._status

    def setStatusBar(self, bar):
        self._status = bar
        _qtb.set(self._id, 'status', bar._id)


class QStatusBar(QWidget):
    _kind = 'status'

    def showMessage(self, text, timeout=0):
        _qtb.set(self._id, 'text', str(text))
        if timeout:
            _qtb.set(self._id, 'clearAfter', timeout)

    def clearMessage(self):
        _qtb.set(self._id, 'text', '')

    def currentMessage(self):
        return _qtb.get(self._id, 'text')


class QGroupBox(QWidget):
    _kind = 'group'

    def __init__(self, title='', parent=None):
        if isinstance(title, QWidget):
            parent = title
            title = ''
        QWidget.__init__(self, parent)
        self.setTitle(title)

    def setTitle(self, title):
        self._gtitle = str(title)
        _qtb.set(self._id, 'text', self._gtitle)

    def title(self):
        return self._gtitle


# ---------------------------------------------------------------- display

class QLabel(QWidget):
    _kind = 'label'

    def __init__(self, text='', parent=None):
        if isinstance(text, QWidget):
            parent = text
            text = ''
        QWidget.__init__(self, parent)
        self._text = ''
        self.setText(text)

    def setText(self, text):
        self._text = str(text)
        _qtb.set(self._id, 'text', self._text)

    def text(self):
        return self._text

    def setNum(self, n):
        self.setText(str(n))

    def clear(self):
        self.setText('')

    def setAlignment(self, align):
        _qtb.set(self._id, 'align', int(align))

    def setWordWrap(self, on):
        _qtb.set(self._id, 'wrap', bool(on))

    def setPixmap(self, pixmap):
        _qtb.set(self._id, 'pixmap', [pixmap._path, pixmap._w, pixmap._h])

    def setScaledContents(self, on):
        pass

    def setTextFormat(self, *args):
        pass


class QProgressBar(QWidget):
    _kind = 'progress'

    def __init__(self, parent=None):
        QWidget.__init__(self, parent)
        self._min = 0
        self._max = 100
        self._value = 0
        self.valueChanged = _Signal()
        self._draw()

    def _draw(self):
        _qtb.set(self._id, 'progress', [self._min, self._max, self._value])

    def setValue(self, v):
        if v != self._value:
            self._value = v
            self._draw()
            self.valueChanged.emit(v)

    def value(self):
        return self._value

    def setRange(self, lo, hi):
        self._min = lo
        self._max = hi
        self._draw()

    def setMinimum(self, lo):
        self.setRange(lo, self._max)

    def setMaximum(self, hi):
        self.setRange(self._min, hi)

    def reset(self):
        self.setValue(self._min)


# ---------------------------------------------------------------- buttons

class QAbstractButton(QWidget):
    def __init__(self, text='', parent=None):
        if isinstance(text, QWidget):
            parent = text
            text = ''
        QWidget.__init__(self, parent)
        self.clicked = _Signal()
        self.pressed = _Signal()
        self.released = _Signal()
        self.toggled = _Signal()
        self._text = ''
        self._checkable = False
        self._checked = False
        self.setText(text)

    def setText(self, text):
        self._text = str(text)
        _qtb.set(self._id, 'text', self._text)

    def text(self):
        return self._text

    def setCheckable(self, on):
        self._checkable = bool(on)

    def isCheckable(self):
        return self._checkable

    def isChecked(self):
        return self._checked

    def setChecked(self, on):
        on = bool(on)
        if on != self._checked:
            self._checked = on
            _qtb.set(self._id, 'checked', on)
            self._changed(on)

    def _changed(self, on):
        self.toggled.emit(on)

    def setIcon(self, *args):
        pass

    def click(self):
        self._on_click()

    def _on_click(self):
        if self._checkable:
            self.setChecked(not self._checked)
        self.pressed.emit()
        self.released.emit()
        self.clicked.emit(self._checked)


class QPushButton(QAbstractButton):
    _kind = 'button'

    def __init__(self, text='', parent=None):
        QAbstractButton.__init__(self, text, parent)
        _qtb.on(self._id, 'click', self._on_click)

    def setCheckable(self, on):
        QAbstractButton.setCheckable(self, on)
        _qtb.set(self._id, 'checkable', bool(on))


class QCheckBox(QAbstractButton):
    _kind = 'checkbox'

    def __init__(self, text='', parent=None):
        QAbstractButton.__init__(self, text, parent)
        self._checkable = True
        self.stateChanged = _Signal()
        self.checkStateChanged = _Signal()
        _qtb.on(self._id, 'toggle', self._from_ui)

    def _from_ui(self, on):
        self._checked = bool(on)
        self._changed(self._checked)
        self.clicked.emit(self._checked)

    def _changed(self, on):
        self.toggled.emit(on)
        self.stateChanged.emit(2 if on else 0)
        self.checkStateChanged.emit(2 if on else 0)

    def checkState(self):
        return 2 if self._checked else 0

    def setCheckState(self, state):
        self.setChecked(int(state) == 2)


class QRadioButton(QAbstractButton):
    _kind = 'radio'

    def __init__(self, text='', parent=None):
        QAbstractButton.__init__(self, text, parent)
        self._checkable = True
        _qtb.on(self._id, 'toggle', self._from_ui)

    def _from_ui(self, on):
        on = bool(on)
        if on == self._checked:
            return
        self._checked = on
        self.toggled.emit(on)
        if on:
            self.clicked.emit(True)


# ---------------------------------------------------------------- text input

class QLineEdit(QWidget):
    _kind = 'lineedit'

    class EchoMode:
        Normal = 0
        NoEcho = 1
        Password = 2
        PasswordEchoOnEdit = 3

    def __init__(self, text='', parent=None):
        if isinstance(text, QWidget):
            parent = text
            text = ''
        QWidget.__init__(self, parent)
        self.textChanged = _Signal()
        self.textEdited = _Signal()
        self.returnPressed = _Signal()
        self.editingFinished = _Signal()
        self._text = ''
        _qtb.on(self._id, 'text', self._from_ui)
        _qtb.on(self._id, 'return', self._on_return)
        _qtb.on(self._id, 'finish', self.editingFinished.emit)
        if text:
            self.setText(text)

    def _from_ui(self, text):
        self._text = str(text)
        self.textEdited.emit(self._text)
        self.textChanged.emit(self._text)

    def _on_return(self):
        self.returnPressed.emit()
        self.editingFinished.emit()

    def text(self):
        return self._text

    def setText(self, text):
        text = str(text)
        _qtb.set(self._id, 'value', text)
        if text != self._text:
            self._text = text
            self.textChanged.emit(text)

    def clear(self):
        self.setText('')

    def setPlaceholderText(self, text):
        _qtb.set(self._id, 'placeholder', str(text))

    def setReadOnly(self, on):
        _qtb.set(self._id, 'readonly', bool(on))

    def setEchoMode(self, mode):
        _qtb.set(self._id, 'password', int(mode) == 2)

    def setMaxLength(self, n):
        _qtb.set(self._id, 'maxlength', n)

    def setAlignment(self, align):
        _qtb.set(self._id, 'align', int(align))

    def selectAll(self):
        _qtb.set(self._id, 'select', True)


class QTextEdit(QWidget):
    _kind = 'textedit'

    def __init__(self, text='', parent=None):
        if isinstance(text, QWidget):
            parent = text
            text = ''
        QWidget.__init__(self, parent)
        self.textChanged = _Signal()
        self._text = ''
        _qtb.on(self._id, 'text', self._from_ui)
        if text:
            self.setPlainText(text)

    def _from_ui(self, text):
        self._text = str(text)
        self.textChanged.emit()

    def toPlainText(self):
        return self._text

    def setPlainText(self, text):
        self._text = str(text)
        _qtb.set(self._id, 'value', self._text)
        self.textChanged.emit()

    def setText(self, text):
        self.setPlainText(text)

    def setHtml(self, text):
        self.setPlainText(text)

    def toHtml(self):
        return self._text

    def append(self, text):
        if self._text:
            self.setPlainText(self._text + '\n' + str(text))
        else:
            self.setPlainText(str(text))

    def insertPlainText(self, text):
        self.setPlainText(self._text + str(text))

    def clear(self):
        self.setPlainText('')

    def setReadOnly(self, on):
        _qtb.set(self._id, 'readonly', bool(on))

    def setPlaceholderText(self, text):
        _qtb.set(self._id, 'placeholder', str(text))


class QPlainTextEdit(QTextEdit):
    def appendPlainText(self, text):
        self.append(text)


# ---------------------------------------------------------------- choices and numbers

class QComboBox(QWidget):
    _kind = 'combo'

    def __init__(self, parent=None):
        QWidget.__init__(self, parent)
        self.currentIndexChanged = _Signal()
        self.currentTextChanged = _Signal()
        self.activated = _Signal()
        self._items = []
        self._data = []
        self._index = -1
        _qtb.on(self._id, 'index', self._from_ui)

    def _sync(self):
        _qtb.set(self._id, 'items', list(self._items))
        _qtb.set(self._id, 'index', self._index)

    def _set_index(self, i, from_ui=False):
        if i != self._index:
            self._index = i
            if not from_ui:
                _qtb.set(self._id, 'index', i)
            self.currentIndexChanged.emit(i)
            self.currentTextChanged.emit(self.currentText())

    def _from_ui(self, i):
        self._set_index(int(i), True)
        self.activated.emit(int(i))

    def addItem(self, text, data=None):
        self._items.append(str(text))
        self._data.append(data)
        self._sync()
        if self._index < 0:
            self._set_index(0)

    def addItems(self, texts):
        for t in texts:
            self.addItem(t)

    def insertItem(self, i, text, data=None):
        self._items.insert(i, str(text))
        self._data.insert(i, data)
        self._sync()

    def removeItem(self, i):
        if 0 <= i < len(self._items):
            self._items.pop(i)
            self._data.pop(i)
            if self._index >= len(self._items):
                self._index = len(self._items) - 1
            self._sync()

    def clear(self):
        self._items = []
        self._data = []
        self._index = -1
        self._sync()

    def count(self):
        return len(self._items)

    def itemText(self, i):
        return self._items[i]

    def itemData(self, i):
        return self._data[i]

    def currentIndex(self):
        return self._index

    def currentText(self):
        if 0 <= self._index < len(self._items):
            return self._items[self._index]
        return ''

    def currentData(self):
        if 0 <= self._index < len(self._items):
            return self._data[self._index]
        return None

    def setCurrentIndex(self, i):
        self._set_index(i)

    def setCurrentText(self, text):
        if text in self._items:
            self._set_index(self._items.index(text))

    def findText(self, text):
        return self._items.index(text) if text in self._items else -1


class QSpinBox(QWidget):
    _kind = 'spin'
    _float = False

    def __init__(self, parent=None):
        QWidget.__init__(self, parent)
        self.valueChanged = _Signal()
        self.textChanged = _Signal()
        self._min = 0
        self._max = 99.99 if self._float else 99
        self._value = 0
        self._step = 1
        self._prefix = ''
        self._suffix = ''
        self._sync()
        _qtb.on(self._id, 'value', self._from_ui)

    def _cast(self, v):
        v = float(v) if self._float else int(round(float(v)))
        return max(self._min, min(self._max, v))

    def _sync(self):
        _qtb.set(self._id, 'range', [self._min, self._max, self._step])
        _qtb.set(self._id, 'value', self._value)

    def _from_ui(self, v):
        try:
            v = self._cast(v)
        except Exception:
            return
        if v != self._value:
            self._value = v
            self.valueChanged.emit(v)
            self.textChanged.emit(str(v))

    def value(self):
        return self._value

    def setValue(self, v):
        v = self._cast(v)
        _qtb.set(self._id, 'value', v)
        if v != self._value:
            self._value = v
            self.valueChanged.emit(v)
            self.textChanged.emit(str(v))

    def setRange(self, lo, hi):
        self._min = lo
        self._max = hi
        self._value = self._cast(self._value)
        self._sync()

    def setMinimum(self, lo):
        self.setRange(lo, self._max)

    def setMaximum(self, hi):
        self.setRange(self._min, hi)

    def minimum(self):
        return self._min

    def maximum(self):
        return self._max

    def setSingleStep(self, step):
        self._step = step
        self._sync()

    def setPrefix(self, p):
        self._prefix = str(p)

    def setSuffix(self, s):
        self._suffix = str(s)
        _qtb.set(self._id, 'suffix', self._suffix)

    def setDecimals(self, n):
        self._step = 10 ** (-n)
        self._sync()


class QDoubleSpinBox(QSpinBox):
    _kind = 'dspin'
    _float = True


class QSlider(QWidget):
    _kind = 'slider'

    def __init__(self, orientation=None, parent=None):
        if isinstance(orientation, QWidget):
            parent = orientation
            orientation = None
        QWidget.__init__(self, parent)
        self.valueChanged = _Signal()
        self.sliderMoved = _Signal()
        self._min = 0
        self._max = 99
        self._value = 0
        _qtb.set(self._id, 'range', [0, 99, 1])
        _qtb.set(self._id, 'value', 0)
        if orientation is not None:
            self.setOrientation(orientation)
        _qtb.on(self._id, 'value', self._from_ui)

    def _from_ui(self, v):
        v = int(round(float(v)))
        if v != self._value:
            self._value = v
            self.sliderMoved.emit(v)
            self.valueChanged.emit(v)

    def setOrientation(self, o):
        _qtb.set(self._id, 'vertical', int(o) == 2)

    def value(self):
        return self._value

    def setValue(self, v):
        v = max(self._min, min(self._max, int(v)))
        _qtb.set(self._id, 'value', v)
        if v != self._value:
            self._value = v
            self.valueChanged.emit(v)

    def setRange(self, lo, hi):
        self._min = lo
        self._max = hi
        _qtb.set(self._id, 'range', [lo, hi, 1])

    def setMinimum(self, lo):
        self.setRange(lo, self._max)

    def setMaximum(self, hi):
        self.setRange(self._min, hi)

    def setSingleStep(self, *args):
        pass

    def setTickPosition(self, *args):
        pass

    def setTickInterval(self, *args):
        pass


# ---------------------------------------------------------------- list

class QListWidgetItem:
    def __init__(self, text=''):
        self._text = str(text)
        self._list = None

    def text(self):
        return self._text

    def setText(self, text):
        self._text = str(text)
        if self._list is not None:
            self._list._sync()


class QListWidget(QWidget):
    _kind = 'list'

    def __init__(self, parent=None):
        QWidget.__init__(self, parent)
        self.itemClicked = _Signal()
        self.itemDoubleClicked = _Signal()
        self.currentRowChanged = _Signal()
        self.currentItemChanged = _Signal()
        self.currentTextChanged = _Signal()
        self.itemSelectionChanged = _Signal()
        self._items = []
        self._row = -1
        _qtb.on(self._id, 'row', self._from_ui)
        _qtb.on(self._id, 'dbl', self._dbl)

    def _sync(self):
        _qtb.set(self._id, 'items', [it._text for it in self._items])
        _qtb.set(self._id, 'index', self._row)

    def _from_ui(self, i):
        i = int(i)
        self.setCurrentRow(i)
        if 0 <= i < len(self._items):
            self.itemClicked.emit(self._items[i])

    def _dbl(self, i):
        i = int(i)
        if 0 <= i < len(self._items):
            self.itemDoubleClicked.emit(self._items[i])

    def addItem(self, item):
        if not isinstance(item, QListWidgetItem):
            item = QListWidgetItem(item)
        item._list = self
        self._items.append(item)
        self._sync()

    def addItems(self, texts):
        for t in texts:
            self.addItem(t)

    def insertItem(self, row, item):
        if not isinstance(item, QListWidgetItem):
            item = QListWidgetItem(item)
        item._list = self
        self._items.insert(row, item)
        self._sync()

    def item(self, row):
        if 0 <= row < len(self._items):
            return self._items[row]
        return None

    def takeItem(self, row):
        if 0 <= row < len(self._items):
            it = self._items.pop(row)
            it._list = None
            if self._row >= len(self._items):
                self._row = len(self._items) - 1
            self._sync()
            return it
        return None

    def clear(self):
        self._items = []
        self._row = -1
        self._sync()

    def count(self):
        return len(self._items)

    def currentRow(self):
        return self._row

    def setCurrentRow(self, row):
        if row != self._row:
            self._row = row
            _qtb.set(self._id, 'index', row)
            self.currentRowChanged.emit(row)
            it = self.currentItem()
            self.currentItemChanged.emit(it, None)
            self.currentTextChanged.emit(it.text() if it else '')
            self.itemSelectionChanged.emit()

    def currentItem(self):
        return self.item(self._row)

    def selectedItems(self):
        it = self.currentItem()
        return [it] if it else []

    def row(self, item):
        return self._items.index(item) if item in self._items else -1


# ---------------------------------------------------------------- layouts

class QLayout:
    _kind = 'vbox'

    def __init__(self, parent=None):
        self._id = _qtb.create(self._kind)
        self._owner = None
        if isinstance(parent, QWidget):
            parent.setLayout(self)

    def addWidget(self, widget, stretch=0, alignment=0):
        _qtb.append(self._id, widget._id, {'stretch': stretch, 'align': int(alignment)})

    def addLayout(self, layout, stretch=0):
        _qtb.append(self._id, layout._id, {'stretch': stretch})

    def addStretch(self, stretch=1):
        s = _qtb.create('stretch')
        _qtb.append(self._id, s, {'stretch': stretch or 1})

    def addSpacing(self, size):
        s = _qtb.create('spacer')
        _qtb.set(s, 'fixed', [size, size])
        _qtb.append(self._id, s, {})

    def setSpacing(self, px):
        _qtb.set(self._id, 'spacing', px)

    def setContentsMargins(self, left, top=None, right=None, bottom=None):
        if top is None:
            top = right = bottom = left
        _qtb.set(self._id, 'margins', [left, top, right, bottom])

    def setAlignment(self, *args):
        pass

    def removeWidget(self, widget):
        _qtb.remove(widget._id)


class QBoxLayout(QLayout):
    pass


class QVBoxLayout(QBoxLayout):
    _kind = 'vbox'


class QHBoxLayout(QBoxLayout):
    _kind = 'hbox'


class QGridLayout(QLayout):
    _kind = 'grid'

    def addWidget(self, widget, row=0, col=0, rowSpan=1, colSpan=1, alignment=0):
        _qtb.append(self._id, widget._id, {'row': row, 'col': col, 'rs': rowSpan, 'cs': colSpan, 'align': int(alignment)})

    def addLayout(self, layout, row=0, col=0, rowSpan=1, colSpan=1):
        _qtb.append(self._id, layout._id, {'row': row, 'col': col, 'rs': rowSpan, 'cs': colSpan})


class QFormLayout(QLayout):
    _kind = 'form'

    def addRow(self, label, field=None):
        if field is None:
            _qtb.append(self._id, label._id, {'span': True})
            return
        if not isinstance(label, (QWidget, QLayout)):
            label = QLabel(str(label))
        _qtb.append(self._id, label._id, {})
        _qtb.append(self._id, field._id, {})


# ---------------------------------------------------------------- dialogs

class QMessageBox(QWidget):
    _kind = 'widget'

    class StandardButton:
        NoButton = 0
        Ok = 1024
        Save = 2048
        Open = 8192
        Yes = 16384
        No = 65536
        Abort = 262144
        Retry = 524288
        Ignore = 1048576
        Close = 2097152
        Cancel = 4194304

    class Icon:
        NoIcon = 0
        Information = 1
        Warning = 2
        Critical = 3
        Question = 4

    _NAMES = [('Ok', 1024), ('Save', 2048), ('Open', 8192), ('Yes', 16384), ('No', 65536), ('Abort', 262144),
              ('Retry', 524288), ('Ignore', 1048576), ('Close', 2097152), ('Cancel', 4194304)]

    @staticmethod
    def _ask(kind, title, text, buttons):
        names = [n for (n, v) in QMessageBox._NAMES if int(buttons) & v]
        if not names:
            names = ['Ok']
        picked = _qtb.dialog(kind, str(title), str(text), names)
        for (n, v) in QMessageBox._NAMES:
            if n == picked:
                return v
        return 0

    @staticmethod
    def information(parent, title, text, buttons=1024, defaultButton=0):
        return QMessageBox._ask('information', title, text, buttons)

    @staticmethod
    def warning(parent, title, text, buttons=1024, defaultButton=0):
        return QMessageBox._ask('warning', title, text, buttons)

    @staticmethod
    def critical(parent, title, text, buttons=1024, defaultButton=0):
        return QMessageBox._ask('critical', title, text, buttons)

    @staticmethod
    def question(parent, title, text, buttons=16384 | 65536, defaultButton=0):
        return QMessageBox._ask('question', title, text, buttons)

    @staticmethod
    def about(parent, title, text):
        QMessageBox._ask('information', title, text, 1024)

    def __init__(self, parent=None):
        QWidget.__init__(self, None)
        self._mtitle = ''
        self._mtext = ''
        self._micon = 'information'
        self._mbuttons = 1024

    def setWindowTitle(self, title):
        self._mtitle = str(title)

    def setText(self, text):
        self._mtext = str(text)

    def setInformativeText(self, text):
        self._mtext = self._mtext + '\n' + str(text)

    def setIcon(self, icon):
        self._micon = {1: 'information', 2: 'warning', 3: 'critical', 4: 'question'}.get(int(icon), 'information')

    def setStandardButtons(self, buttons):
        self._mbuttons = int(buttons)

    def exec(self):
        return QMessageBox._ask(self._micon, self._mtitle, self._mtext, self._mbuttons)

    def show(self):
        self.exec()


class QInputDialog:
    @staticmethod
    def getText(parent, title, label, echo=0, text='', *args, **kwargs):
        r = _qtb.dialog('text', str(title), str(label), [str(text), int(echo) == 2])
        return (str(r[0]), bool(r[1]))

    @staticmethod
    def getInt(parent, title, label, value=0, minValue=-2147483647, maxValue=2147483647, step=1, *args, **kwargs):
        r = _qtb.dialog('int', str(title), str(label), [value, minValue, maxValue, step])
        try:
            v = int(r[0])
        except Exception:
            v = value
        return (max(minValue, min(maxValue, v)), bool(r[1]))

    @staticmethod
    def getDouble(parent, title, label, value=0.0, minValue=-2147483647.0, maxValue=2147483647.0, decimals=1, *args, **kwargs):
        r = _qtb.dialog('double', str(title), str(label), [value, minValue, maxValue, 10 ** (-decimals)])
        try:
            v = float(r[0])
        except Exception:
            v = value
        return (max(minValue, min(maxValue, v)), bool(r[1]))

    @staticmethod
    def getItem(parent, title, label, items, current=0, editable=True, *args, **kwargs):
        items = [str(i) for i in items]
        r = _qtb.dialog('item', str(title), str(label), [items, current])
        return (str(r[0]), bool(r[1]))
