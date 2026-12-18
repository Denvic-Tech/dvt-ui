import { describe, expect, it } from 'vitest';

import {
  nodeDocumentationViewerActions,
  nodeDocumentationViewerReducer,
} from '../slice';

describe('node-documentation-viewer slice', () => {
  it('retains the document while closing and clears it after exit', () => {
    const opened = nodeDocumentationViewerReducer(
      undefined,
      nodeDocumentationViewerActions.open({
        nodeName: 'expand_json',
        nodeTitle: 'Expand JSON',
      })
    );

    expect(opened.open).toBe(true);
    expect(opened.nodeName).toBe('expand_json');
    expect(opened.nodeTitle).toBe('Expand JSON');

    const closed = nodeDocumentationViewerReducer(
      opened,
      nodeDocumentationViewerActions.close()
    );

    expect(closed.open).toBe(false);
    expect(closed.nodeName).toBe('expand_json');
    expect(closed.nodeTitle).toBe('Expand JSON');

    const reset = nodeDocumentationViewerReducer(
      closed,
      nodeDocumentationViewerActions.reset()
    );
    expect(reset).toEqual({ open: false, nodeName: null, nodeTitle: null });
  });

  it('replaces the document when reopened before reset', () => {
    const reopened = nodeDocumentationViewerReducer(
      { open: false, nodeName: 'expand_json', nodeTitle: 'Expand JSON' },
      nodeDocumentationViewerActions.open({
        nodeName: 'filter',
        nodeTitle: 'Filter',
      })
    );
    expect(reopened).toEqual({
      open: true,
      nodeName: 'filter',
      nodeTitle: 'Filter',
    });
  });
});
