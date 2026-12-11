import { Component, type ReactNode } from "react";

/** A failed optional code chunk must not replace the lesson's reading surface. */
export class LessonCodeLoadBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
