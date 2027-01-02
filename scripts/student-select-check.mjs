import ts from "typescript";

// 학생 상태, 학생의 수업 등 다른 대상을 고르는 select는 허용한다.
export function studentSelectLines(file, text) {
  if (!/<(?:select|SelectControl)\b/.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = [];
  function visit(node) {
    if (ts.isJsxElement(node) && ["select", "SelectControl"].includes(node.openingElement.tagName.getText(source))) {
      const binding = node.openingElement.attributes.properties
        .filter(attr => ts.isJsxAttribute(attr) && ["name", "value", "defaultValue"].includes(attr.name.getText(source)))
        .map(attr => attr.initializer?.getText(source)).join(" ");
      const options = node.children.map(child => child.getText(source)).join(" ");
      if (/\b\w*student(?:Id|Key|Number)?\b/i.test(binding)
          || /\b\w*students\s*\.|\bstudent\.(?:id|studentId)\b|\.studentId\b/i.test(options)
          || /전체 학생|학생 선택|응시 학생|메모할 학생|볼 학생|학생 필터/.test(node.getText(source))) {
        lines.push(source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return lines;
}
