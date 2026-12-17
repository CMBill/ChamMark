import { createCodePlugin, type ThemeInput } from '@streamdown/code';

export const codeThemes: [ThemeInput, ThemeInput] = ['github-light', 'github-dark'];

export const codeHighlighter = createCodePlugin({ themes: codeThemes });
