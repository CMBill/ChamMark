// Generates fixtures/long.md (~1000 top-level blocks) and fixtures/large.md
// (> 520000 characters). Run with: node scripts/make-fixtures.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = join(root, 'fixtures');
mkdirSync(fixturesDir, { recursive: true });

export const END_MARKER = 'QUARTZ-END-42';
export const END_HEADING = '末尾标题';
const BLOCK_COUNT = 1000;

function paragraph(index) {
  const variants = [
    `第 ${index} 个段落：用于验证按块窗口化的长文档。这里有一行普通文字，偶尔包含 \`inline code\` 与 **强调** 内容。`,
    `第 ${index} 段：窗口化只挂载视口附近的块，远处的块用估算高度占位；滚动之后新块挂载，远离视口的块重新变回占位。`,
    `Block ${index}: the quick brown fox jumps over the lazy dog, while the preview keeps only nearby blocks mounted.`,
    `第 ${index} 段（多行）：这一段的文字比较长，用来测试自动换行与高度测量是否稳定。`.repeat(2),
  ];
  return variants[index % variants.length];
}

function longBlock(index) {
  if (index === BLOCK_COUNT) return `## ${END_HEADING}`;
  if (index === BLOCK_COUNT - 1) {
    return `这是长文档的最后一个段落，包含末尾标记词 ${END_MARKER}，用于验证页内查找能命中文末内容。`;
  }
  if (index % 50 === 0) return `## 第 ${index} 节：长文档测试标题`;
  if (index % 37 === 0) {
    return [
      '```ts',
      `export const block${index} = (value: number): number => value * 2 + ${index};`,
      '```',
    ].join('\n');
  }
  if (index % 23 === 0) {
    return `> 引用块 ${index}：这样可以在长文档里混入不同类型的顶层块。`;
  }
  if (index % 17 === 0) {
    return [`- 列表项 A（第 ${index} 块）`, '- 列表项 B', '- 列表项 C'].join('\n');
  }
  return paragraph(index);
}

const longBlocks = [];
for (let index = 1; index <= BLOCK_COUNT; index += 1) longBlocks.push(longBlock(index));
const long = `${longBlocks.join('\n\n')}\n`;
writeFileSync(join(fixturesDir, 'long.md'), long, 'utf8');

const LARGE_MIN = 520000;
const largeBlocks = [];
let largeLength = 0;
for (let index = 1; largeLength <= LARGE_MIN + 20000; index += 1) {
  const block = index % 100 === 0
    ? `## 大文件第 ${index} 段标题\n\n第 ${index} 段：${'这是大文件中的填充内容，用来超过五百 KB 的字符数阈值。'.repeat(4)}`
    : `第 ${index} 段：${'这是大文件中的填充内容，用来超过五百 KB 的字符数阈值，并检查大文件提示与窗口化渲染。'.repeat(3)}`;
  // Headings and paragraphs separated by a blank line count as separate blocks.
  largeBlocks.push(block);
  largeLength += block.length + 2;
}
const large = `${largeBlocks.join('\n\n')}\n`;
writeFileSync(join(fixturesDir, 'large.md'), large, 'utf8');

if (long.length === 0 || large.length <= LARGE_MIN) {
  throw new Error('Fixture generation produced unexpected sizes');
}
console.log(`long.md: ${long.length} chars, ${longBlocks.length} blocks`);
console.log(`large.md: ${large.length} chars`);
