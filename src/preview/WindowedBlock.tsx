// Derived from OpenChamber (https://github.com/openchamber/openchamber)
// Copyright (c) 2025 Bohdan Triapitsyn — MIT License, see THIRD_PARTY_NOTICES.md.
import React from 'react';
import { Block, type BlockProps } from 'streamdown';
import {
  BLOCK_INDEX,
  BLOCK_KEY,
  BLOCK_PLACEHOLDER,
  blockKey,
  estimateHeight,
  MarkdownWindowContext,
} from './window';

const noSubscribe = () => () => {};

export const WindowedBlock = React.memo(function WindowedBlock(props: BlockProps) {
  const store = React.useContext(MarkdownWindowContext);
  const rendered = React.useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.isRendered(props.index) ?? true,
  );
  const key = blockKey(props.index, props.content);
  const attrs = { [BLOCK_INDEX]: props.index, [BLOCK_KEY]: key };
  if (rendered) {
    return (
      <div {...attrs}>
        <Block {...props} />
      </div>
    );
  }
  const size = store?.size(key);
  return (
    <div
      {...attrs}
      {...{ [BLOCK_PLACEHOLDER]: '' }}
      style={{
        height: size?.height ?? estimateHeight(props.content, store?.charsPerLine ?? 80),
        marginBlockStart: size?.start ?? 0,
        marginBlockEnd: size?.end ?? 0,
      }}
    />
  );
});
