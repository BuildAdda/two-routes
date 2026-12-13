'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Keeps one broken block from taking down the page: the block is hidden and the error logged. */
export class BlockErrorBoundary extends Component<{ blockId: string; blockType: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[block] "${this.props.blockType}" (${this.props.blockId}) failed to render and was hidden`, error, info.componentStack);
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
