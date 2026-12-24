import {
  createEditor,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $createParagraphNode,
  $createTextNode,
  FORMAT_TEXT_COMMAND,
  UNDO_COMMAND,
  REDO_COMMAND,
} from 'lexical';
import {
  registerRichText,
  HeadingNode,
  QuoteNode,
  $createHeadingNode,
  $createQuoteNode,
} from '@lexical/rich-text';
import {
  ListNode,
  ListItemNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  registerList,
} from '@lexical/list';
import { LinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link';
import { CodeNode, CodeHighlightNode, $createCodeNode } from '@lexical/code';
import { TableNode, TableCellNode, TableRowNode } from '@lexical/table';
import { registerHistory, createEmptyHistoryState } from '@lexical/history';
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  TRANSFORMERS,
} from '@lexical/markdown';
import { $generateHtmlFromNodes } from '@lexical/html';
import { $setBlocksType } from '@lexical/selection';
import DOMPurify from 'dompurify';
import * as Diff from 'diff';

export function sanitizeHtml(html) {
  return DOMPurify.sanitize(String(html || ''), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
}

export function diffTextWords(original, revised) {
  return Diff.diffWords(String(original || ''), String(revised || ''));
}

export function mountLexicalEditor(containerEl, { initialMarkdown = '', onChange } = {}) {
  const editor = createEditor({
    namespace: 'ThenitishkrNewsroom',
    nodes: [
      HeadingNode,
      QuoteNode,
      ListNode,
      ListItemNode,
      LinkNode,
      CodeNode,
      CodeHighlightNode,
      TableNode,
      TableCellNode,
      TableRowNode,
    ],
    theme: {
      paragraph: 'lex-p',
      heading: { h1: 'lex-h1', h2: 'lex-h2', h3: 'lex-h3', h4: 'lex-h4', h5: 'lex-h5', h6: 'lex-h6' },
      quote: 'lex-quote',
      list: { ul: 'lex-ul', ol: 'lex-ol', listitem: 'lex-li' },
      code: 'lex-code',
      text: {
        bold: 'lex-bold',
        italic: 'lex-italic',
        underline: 'lex-underline',
        strikethrough: 'lex-strike',
        code: 'lex-inline-code',
      },
    },
    onError(err) {
      console.error('Lexical error:', err);
    },
  });

  editor.setRootElement(containerEl);
  registerRichText(editor);
  registerList(editor);
  registerHistory(editor, createEmptyHistoryState(), 300);

  if (initialMarkdown) {
    editor.update(() => {
      $convertFromMarkdownString(initialMarkdown, TRANSFORMERS);
    });
  }

  let suppress = false;
  editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
    if (suppress || (dirtyElements.size === 0 && dirtyLeaves.size === 0)) return;
    editorState.read(() => {
      const md = $convertToMarkdownString(TRANSFORMERS);
      if (onChange) onChange(md);
    });
  });

  return {
    editor,
    setMarkdown(md) {
      suppress = true;
      editor.update(() => {
        const root = $getRoot();
        root.clear();
        if (md && md.trim()) {
          $convertFromMarkdownString(md, TRANSFORMERS);
        } else {
          root.append($createParagraphNode());
        }
      });
      suppress = false;
    },
    getMarkdown() {
      let md = '';
      editor.getEditorState().read(() => {
        md = $convertToMarkdownString(TRANSFORMERS);
      });
      return md;
    },
    getSanitizedHtml() {
      let html = '';
      editor.getEditorState().read(() => {
        html = sanitizeHtml($generateHtmlFromNodes(editor, null));
      });
      return html;
    },
    getJson() {
      return editor.getEditorState().toJSON();
    },
    getPlainText() {
      let text = '';
      editor.getEditorState().read(() => {
        text = $getRoot().getTextContent();
      });
      return text;
    },
    format(cmd, value) {
      if (cmd === 'undo') return editor.dispatchCommand(UNDO_COMMAND, undefined);
      if (cmd === 'redo') return editor.dispatchCommand(REDO_COMMAND, undefined);
      if (['bold', 'italic', 'underline', 'strikethrough', 'highlight', 'code'].includes(cmd)) {
        return editor.dispatchCommand(FORMAT_TEXT_COMMAND, cmd);
      }
      if (cmd === 'ul') return editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined);
      if (cmd === 'ol') return editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined);
      if (cmd === 'link') return editor.dispatchCommand(TOGGLE_LINK_COMMAND, value || null);
      if (/^h[1-6]$/.test(cmd)) {
        editor.update(() => {
          const sel = $getSelection();
          if ($isRangeSelection(sel)) $setBlocksType(sel, () => $createHeadingNode(cmd));
        });
      }
      if (cmd === 'quote') {
        editor.update(() => {
          const sel = $getSelection();
          if ($isRangeSelection(sel)) $setBlocksType(sel, () => $createQuoteNode());
        });
      }
      if (cmd === 'codeblock') {
        editor.update(() => {
          const sel = $getSelection();
          if ($isRangeSelection(sel)) $setBlocksType(sel, () => $createCodeNode());
        });
      }
      if (cmd === 'insertBlock' && value) {
        editor.update(() => {
          const root = $getRoot();
          const p = $createParagraphNode();
          p.append($createTextNode(String(value)));
          root.append(p);
        });
      }
    },
  };
}
