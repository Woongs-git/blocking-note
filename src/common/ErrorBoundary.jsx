import { Component } from "react";

// 안의 화면을 그리다 오류가 나면 하얗게 멈추는 대신 fallback을 보여 준다. React에서 이 일은 클래스로만 할 수 있다
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
