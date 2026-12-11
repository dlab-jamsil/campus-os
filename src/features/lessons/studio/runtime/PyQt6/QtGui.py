import _qtb


class QFont:
    class Weight:
        Thin = 100
        Light = 300
        Normal = 400
        Medium = 500
        DemiBold = 600
        Bold = 700
        Black = 900

    def __init__(self, family='', pointSize=-1, weight=-1, italic=False):
        self._family = family
        self._size = pointSize
        self._weight = weight
        self._italic = italic

    def setFamily(self, family):
        self._family = family

    def family(self):
        return self._family

    def setPointSize(self, size):
        self._size = size

    def pointSize(self):
        return self._size

    def setBold(self, bold):
        self._weight = 700 if bold else 400

    def bold(self):
        return self._weight >= 600

    def setWeight(self, weight):
        self._weight = weight

    def setItalic(self, italic):
        self._italic = italic

    def _css(self):
        css = {}
        if self._family:
            css['fontFamily'] = '"' + str(self._family) + '", sans-serif'
        if self._size and self._size > 0:
            css['fontSize'] = str(self._size) + 'pt'
        if self._weight and self._weight > 0:
            css['fontWeight'] = str(self._weight)
        if self._italic:
            css['fontStyle'] = 'italic'
        return css


class QPixmap:
    def __init__(self, path='', w=0, h=0):
        self._path = str(path)
        self._w = w
        self._h = h

    def scaled(self, w, h=None, *args, **kwargs):
        if h is None:
            h = w.height()
            w = w.width()
        return QPixmap(self._path, w, h)

    def isNull(self):
        return not self._path

    def width(self):
        return self._w

    def height(self):
        return self._h


class QColor:
    def __init__(self, *args):
        if len(args) == 1:
            self._css = str(args[0])
        elif len(args) >= 3:
            self._css = 'rgb(' + str(args[0]) + ',' + str(args[1]) + ',' + str(args[2]) + ')'
        else:
            self._css = 'black'

    def name(self):
        return self._css


class QIcon:
    def __init__(self, *args):
        pass
